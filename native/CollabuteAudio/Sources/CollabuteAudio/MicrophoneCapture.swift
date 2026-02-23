import Foundation
import AudioToolbox
import CoreAudio
import QuartzCore

final class MicrophoneCapture {
    private var audioUnit: AudioUnit?
    private var isCapturing = false

    private let sampleRate: Int
    private let onChunk: (Data, AudioChunk) -> Void
    private let enableEchoCancellation: Bool
    private let enableNoiseSuppression: Bool
    private let enableAutoGainControl: Bool

    private var chunkBuffer = Data()
    private var chunkStartTime: Double = 0
    private var samplesInChunk = 0
    private let samplesPerChunk: Int

    init(
        sampleRate: Int,
        chunkDurationMs: Int,
        enableEchoCancellation: Bool,
        enableNoiseSuppression: Bool,
        enableAutoGainControl: Bool,
        onChunk: @escaping (Data, AudioChunk) -> Void
    ) {
        self.sampleRate = sampleRate
        self.samplesPerChunk = (sampleRate * chunkDurationMs) / 1000
        self.enableEchoCancellation = enableEchoCancellation
        self.enableNoiseSuppression = enableNoiseSuppression
        self.enableAutoGainControl = enableAutoGainControl
        self.onChunk = onChunk
    }

    func start(deviceId: String? = nil) throws {
        guard !isCapturing else { throw CaptureError.captureAlreadyRunning }

        Logger.info("MicrophoneCapture.start() using VoiceProcessingIO, deviceId: \(deviceId ?? "default")")

        var componentDescription = AudioComponentDescription(
            componentType: kAudioUnitType_Output,
            componentSubType: kAudioUnitSubType_VoiceProcessingIO,
            componentManufacturer: kAudioUnitManufacturer_Apple,
            componentFlags: 0,
            componentFlagsMask: 0
        )

        guard let component = AudioComponentFindNext(nil, &componentDescription) else {
            Logger.error("VoiceProcessingIO component not found")
            throw CaptureError.noMicrophoneAccess
        }

        var instance: AudioComponentInstance?
        var status = AudioComponentInstanceNew(component, &instance)
        guard status == noErr, let unit = instance else {
            Logger.error("AudioComponentInstanceNew failed: \(status)")
            throw CaptureError.noMicrophoneAccess
        }

        audioUnit = unit

        var one: UInt32 = 1
        status = AudioUnitSetProperty(
            unit,
            kAudioOutputUnitProperty_EnableIO,
            kAudioUnitScope_Input,
            1,
            &one,
            UInt32(MemoryLayout<UInt32>.size)
        )
        guard status == noErr else {
            destroyAudioUnit()
            Logger.error("Enable input IO failed: \(status)")
            throw CaptureError.noMicrophoneAccess
        }

        // Keep output bus enabled so VoiceProcessingIO can use render reference for AEC.
        status = AudioUnitSetProperty(
            unit,
            kAudioOutputUnitProperty_EnableIO,
            kAudioUnitScope_Output,
            0,
            &one,
            UInt32(MemoryLayout<UInt32>.size)
        )
        guard status == noErr else {
            destroyAudioUnit()
            Logger.error("Enable output IO failed: \(status)")
            throw CaptureError.noMicrophoneAccess
        }

        if let deviceId = deviceId {
            setInputDevice(deviceId: deviceId, unit: unit)
        }

        var streamFormat = AudioStreamBasicDescription(
            mSampleRate: Double(sampleRate),
            mFormatID: kAudioFormatLinearPCM,
            mFormatFlags: kAudioFormatFlagsNativeFloatPacked,
            mBytesPerPacket: 4,
            mFramesPerPacket: 1,
            mBytesPerFrame: 4,
            mChannelsPerFrame: 1,
            mBitsPerChannel: 32,
            mReserved: 0
        )

        status = AudioUnitSetProperty(
            unit,
            kAudioUnitProperty_StreamFormat,
            kAudioUnitScope_Output,
            1,
            &streamFormat,
            UInt32(MemoryLayout<AudioStreamBasicDescription>.size)
        )
        guard status == noErr else {
            destroyAudioUnit()
            Logger.error("Set stream format failed: \(status)")
            throw CaptureError.noMicrophoneAccess
        }

        var callbackStruct = AURenderCallbackStruct(
            inputProc: MicrophoneCapture.microphoneInputCallback,
            inputProcRefCon: UnsafeMutableRawPointer(Unmanaged.passUnretained(self).toOpaque())
        )

        status = AudioUnitSetProperty(
            unit,
            kAudioOutputUnitProperty_SetInputCallback,
            kAudioUnitScope_Global,
            1,
            &callbackStruct,
            UInt32(MemoryLayout<AURenderCallbackStruct>.size)
        )
        guard status == noErr else {
            destroyAudioUnit()
            Logger.error("Set input callback failed: \(status)")
            throw CaptureError.noMicrophoneAccess
        }

        configureVoiceProcessing(unit: unit)

        status = AudioUnitInitialize(unit)
        guard status == noErr else {
            destroyAudioUnit()
            Logger.error("AudioUnitInitialize failed: \(status)")
            throw CaptureError.noMicrophoneAccess
        }

        status = AudioOutputUnitStart(unit)
        guard status == noErr else {
            destroyAudioUnit()
            Logger.error("AudioOutputUnitStart failed: \(status)")
            throw CaptureError.noMicrophoneAccess
        }

        isCapturing = true
        chunkStartTime = CACurrentMediaTime()
    }

    func stop() {
        guard isCapturing else { return }

        if let unit = audioUnit {
            AudioOutputUnitStop(unit)
            AudioUnitUninitialize(unit)
            AudioComponentInstanceDispose(unit)
        }

        flushBuffer()

        isCapturing = false
        audioUnit = nil
    }

    private func destroyAudioUnit() {
        if let unit = audioUnit {
            AudioUnitUninitialize(unit)
            AudioComponentInstanceDispose(unit)
        }
        audioUnit = nil
        isCapturing = false
    }

    private func configureVoiceProcessing(unit: AudioUnit) {
        // VoiceProcessingIO includes native AEC/NS; bypass only when all are off.
        var bypass: UInt32 = (enableEchoCancellation || enableNoiseSuppression || enableAutoGainControl) ? 0 : 1
        var status = AudioUnitSetProperty(
            unit,
            kAUVoiceIOProperty_BypassVoiceProcessing,
            kAudioUnitScope_Global,
            0,
            &bypass,
            UInt32(MemoryLayout<UInt32>.size)
        )
        if status != noErr {
            Logger.error("Failed to configure voice processing bypass: \(status)")
        }

        var agcEnabled: UInt32 = enableAutoGainControl ? 1 : 0
        status = AudioUnitSetProperty(
            unit,
            kAUVoiceIOProperty_VoiceProcessingEnableAGC,
            kAudioUnitScope_Global,
            0,
            &agcEnabled,
            UInt32(MemoryLayout<UInt32>.size)
        )
        if status != noErr {
            Logger.error("Failed to configure AGC: \(status)")
        }
    }

    private func setInputDevice(deviceId: String, unit: AudioUnit) {
        guard let deviceIdUInt = UInt32(deviceId) else { return }

        var audioDeviceId = AudioDeviceID(deviceIdUInt)
        let size = UInt32(MemoryLayout<AudioDeviceID>.size)
        let status = AudioUnitSetProperty(
            unit,
            kAudioOutputUnitProperty_CurrentDevice,
            kAudioUnitScope_Global,
            0,
            &audioDeviceId,
            size
        )
        if status != noErr {
            Logger.error("Failed to set selected input device on VoiceProcessingIO: \(status)")
        }
    }

    private static let microphoneInputCallback: AURenderCallback = {
        inRefCon,
        ioActionFlags,
        inTimeStamp,
        inBusNumber,
        inNumberFrames,
        ioData in
        let instance = Unmanaged<MicrophoneCapture>.fromOpaque(inRefCon).takeUnretainedValue()
        return instance.handleInput(
            ioActionFlags: ioActionFlags,
            inTimeStamp: inTimeStamp,
            inBusNumber: inBusNumber,
            inNumberFrames: inNumberFrames,
            ioData: ioData
        )
    }

    private func handleInput(
        ioActionFlags: UnsafeMutablePointer<AudioUnitRenderActionFlags>,
        inTimeStamp: UnsafePointer<AudioTimeStamp>,
        inBusNumber: UInt32,
        inNumberFrames: UInt32,
        ioData: UnsafeMutablePointer<AudioBufferList>?
    ) -> OSStatus {
        guard isCapturing, let unit = audioUnit else { return noErr }

        let byteCount = Int(inNumberFrames) * MemoryLayout<Float>.size
        let rawBuffer = UnsafeMutableRawPointer.allocate(
            byteCount: byteCount,
            alignment: MemoryLayout<Float>.alignment
        )
        defer { rawBuffer.deallocate() }

        let audioBuffer = AudioBuffer(
            mNumberChannels: 1,
            mDataByteSize: UInt32(byteCount),
            mData: rawBuffer
        )
        var bufferList = AudioBufferList(
            mNumberBuffers: 1,
            mBuffers: audioBuffer
        )

        let status = AudioUnitRender(
            unit,
            ioActionFlags,
            inTimeStamp,
            1,
            inNumberFrames,
            &bufferList
        )
        guard status == noErr else { return status }

        let data = Data(bytes: rawBuffer, count: byteCount)
        appendRawDataToChunk(data, samples: Int(inNumberFrames))
        return noErr
    }

    private func appendRawDataToChunk(_ data: Data, samples: Int) {
        chunkBuffer.append(data)
        samplesInChunk += samples

        if samplesInChunk >= samplesPerChunk {
            flushBuffer()
        }
    }

    private func flushBuffer() {
        guard !chunkBuffer.isEmpty else { return }

        let currentTime = CACurrentMediaTime()
        let duration = currentTime - chunkStartTime

        let chunk = AudioChunk(
            source: .microphone,
            timestamp: chunkStartTime,
            duration: duration,
            sampleRate: sampleRate,
            channels: 1,
            samples: samplesInChunk
        )

        onChunk(chunkBuffer, chunk)

        chunkBuffer = Data()
        samplesInChunk = 0
        chunkStartTime = currentTime
    }

    static func listDevices() -> [AudioDevice] {
        var devices: [AudioDevice] = []

        var propertyAddress = AudioObjectPropertyAddress(
            mSelector: kAudioHardwarePropertyDevices,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )

        var propertySize: UInt32 = 0
        AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &propertyAddress, 0, nil, &propertySize)

        let deviceCount = Int(propertySize) / MemoryLayout<AudioDeviceID>.size
        var deviceIds = [AudioDeviceID](repeating: 0, count: deviceCount)

        AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &propertyAddress, 0, nil, &propertySize, &deviceIds)

        for deviceId in deviceIds {
            if let device = getDeviceInfo(deviceId: deviceId), device.isInput {
                devices.append(device)
            }
        }

        return devices
    }

    private static func getDeviceInfo(deviceId: AudioDeviceID) -> AudioDevice? {
        var name: CFString = "" as CFString
        var propertySize = UInt32(MemoryLayout<CFString>.size)

        var propertyAddress = AudioObjectPropertyAddress(
            mSelector: kAudioDevicePropertyDeviceNameCFString,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )

        AudioObjectGetPropertyData(deviceId, &propertyAddress, 0, nil, &propertySize, &name)

        var inputChannels: UInt32 = 0
        propertyAddress.mSelector = kAudioDevicePropertyStreamConfiguration
        propertyAddress.mScope = kAudioDevicePropertyScopeInput

        var bufferListSize: UInt32 = 0
        AudioObjectGetPropertyDataSize(deviceId, &propertyAddress, 0, nil, &bufferListSize)

        if bufferListSize > 0 {
            let bufferList = UnsafeMutablePointer<AudioBufferList>.allocate(capacity: 1)
            defer { bufferList.deallocate() }

            AudioObjectGetPropertyData(deviceId, &propertyAddress, 0, nil, &bufferListSize, bufferList)

            let buffers = UnsafeMutableAudioBufferListPointer(bufferList)
            for buffer in buffers {
                inputChannels += buffer.mNumberChannels
            }
        }

        let isInput = inputChannels > 0

        return AudioDevice(
            id: String(deviceId),
            name: name as String,
            isInput: isInput
        )
    }
}
