import Foundation
import AVFoundation
import CoreAudio

final class MicrophoneCapture {
    private var audioEngine: AVAudioEngine?
    private var isCapturing = false
    private let sampleRate: Int
    private let onChunk: (Data, AudioChunk) -> Void
    
    private var chunkBuffer = Data()
    private var chunkStartTime: Double = 0
    private var samplesInChunk = 0
    private let samplesPerChunk: Int
    
    init(sampleRate: Int, chunkDurationMs: Int, onChunk: @escaping (Data, AudioChunk) -> Void) {
        self.sampleRate = sampleRate
        self.samplesPerChunk = (sampleRate * chunkDurationMs) / 1000
        self.onChunk = onChunk
    }
    
    func start(deviceId: String? = nil) throws {
        guard !isCapturing else { throw CaptureError.captureAlreadyRunning }

        try ensureMicrophonePermission()
        
        Logger.info("MicrophoneCapture.start() called, deviceId: \(deviceId ?? "default")")
        
        audioEngine = AVAudioEngine()
        guard let audioEngine = audioEngine else {
            Logger.error("Failed to create AVAudioEngine")
            return
        }
        
        if let deviceId = deviceId {
            try setInputDevice(deviceId: deviceId)
        }
        
        let inputNode = audioEngine.inputNode
        let inputFormat = inputNode.outputFormat(forBus: 0)
        
        Logger.info("Microphone input format: \(inputFormat.sampleRate)Hz, \(inputFormat.channelCount) channels")
        
        // Check if format is valid
        if inputFormat.sampleRate == 0 || inputFormat.channelCount == 0 {
            Logger.error("Invalid microphone format - possibly no microphone permission")
            throw CaptureError.noMicrophoneAccess
        }
        
        let outputFormat = AVAudioFormat(
            commonFormat: .pcmFormatFloat32,
            sampleRate: Double(sampleRate),
            channels: 1,
            interleaved: false
        )!
        
        let converter = AVAudioConverter(from: inputFormat, to: outputFormat)
        
        inputNode.installTap(onBus: 0, bufferSize: 1024, format: inputFormat) { [weak self] buffer, time in
            self?.processBuffer(buffer, converter: converter, outputFormat: outputFormat)
        }
        
        audioEngine.prepare()
        try audioEngine.start()
        
        isCapturing = true
        chunkStartTime = CACurrentMediaTime()
    }
    
    func stop() {
        guard isCapturing, let audioEngine = audioEngine else { return }
        
        audioEngine.inputNode.removeTap(onBus: 0)
        audioEngine.stop()
        
        flushBuffer()
        
        isCapturing = false
        self.audioEngine = nil
    }
    
    private func setInputDevice(deviceId: String) throws {
        guard let deviceIdUInt = UInt32(deviceId) else { return }
        
        var deviceIdValue = AudioDeviceID(deviceIdUInt)
        let propertySize = UInt32(MemoryLayout<AudioDeviceID>.size)
        
        var propertyAddress = AudioObjectPropertyAddress(
            mSelector: kAudioHardwarePropertyDefaultInputDevice,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        
        AudioObjectSetPropertyData(
            AudioObjectID(kAudioObjectSystemObject),
            &propertyAddress,
            0,
            nil,
            propertySize,
            &deviceIdValue
        )
    }
    
    private var processBufferCallCount = 0
    
    private func processBuffer(_ buffer: AVAudioPCMBuffer, converter: AVAudioConverter?, outputFormat: AVAudioFormat) {
        processBufferCallCount += 1
        
        // Log first few calls
        if processBufferCallCount <= 3 {
            Logger.info("processBuffer called #\(processBufferCallCount), input frames: \(buffer.frameLength)")
        }
        
        guard let converter = converter else {
            appendBufferToChunk(buffer)
            return
        }
        
        let frameCapacity = AVAudioFrameCount(Double(buffer.frameLength) * outputFormat.sampleRate / buffer.format.sampleRate)
        guard let convertedBuffer = AVAudioPCMBuffer(pcmFormat: outputFormat, frameCapacity: frameCapacity) else {
            Logger.error("Failed to create converted buffer")
            return
        }
        
        var error: NSError?
        let inputBlock: AVAudioConverterInputBlock = { _, outStatus in
            outStatus.pointee = .haveData
            return buffer
        }
        
        converter.convert(to: convertedBuffer, error: &error, withInputFrom: inputBlock)
        
        if let error = error {
            Logger.error("Audio conversion error: \(error.localizedDescription)")
            return
        }
        
        if processBufferCallCount <= 3 {
            Logger.info("Converted buffer frames: \(convertedBuffer.frameLength)")
        }
        
        if convertedBuffer.frameLength > 0 {
            appendBufferToChunk(convertedBuffer)
        }
    }

    private func ensureMicrophonePermission() throws {
        let status = AVCaptureDevice.authorizationStatus(for: .audio)
        switch status {
        case .authorized:
            return
        case .notDetermined:
            Logger.info("Requesting microphone access for CollabuteAudio helper")
            let semaphore = DispatchSemaphore(value: 0)
            var granted = false
            AVCaptureDevice.requestAccess(for: .audio) { allowed in
                granted = allowed
                semaphore.signal()
            }
            _ = semaphore.wait(timeout: .now() + 10)
            if !granted {
                Logger.error("Microphone access denied for CollabuteAudio helper")
                throw CaptureError.noMicrophoneAccess
            }
        case .denied, .restricted:
            Logger.error("Microphone access denied/restricted for CollabuteAudio helper")
            throw CaptureError.noMicrophoneAccess
        @unknown default:
            Logger.error("Unknown microphone permission state for CollabuteAudio helper")
            throw CaptureError.noMicrophoneAccess
        }
    }
    
    private func appendBufferToChunk(_ buffer: AVAudioPCMBuffer) {
        guard let channelData = buffer.floatChannelData?[0] else { return }
        
        let data = Data(bytes: channelData, count: Int(buffer.frameLength) * MemoryLayout<Float>.size)
        chunkBuffer.append(data)
        samplesInChunk += Int(buffer.frameLength)
        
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
