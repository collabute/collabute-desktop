import Foundation
import AVFoundation
import CoreAudio

final class MicrophoneCapture {
    private var audioEngine: AVAudioEngine?
    private var isCapturing = false
    private let sampleRate: Int
    private let onChunk: (Data, AudioChunk) -> Void
    private let formatConverter: PCMFormatConverter
    
    private var chunkBuffer = Data()
    private var chunkStartTime: Double = 0
    private var chunkFirstSampleHostTime: Double = 0
    private var samplesInChunk = 0
    private let samplesPerChunk: Int
    private var processBufferCallCount = 0
    /// Set before start(). When present, every converted buffer goes through
    /// it and chunks are built on its queue from what it delivers.
    private var echoCanceller: MicrophoneEchoCanceller?
    
    init(sampleRate: Int, chunkDurationMs: Int, onChunk: @escaping (Data, AudioChunk) -> Void) {
        self.sampleRate = sampleRate
        self.samplesPerChunk = (sampleRate * chunkDurationMs) / 1000
        self.onChunk = onChunk
        self.formatConverter = PCMFormatConverter(sampleRate: Double(sampleRate))
    }
    
    /// Builds this capture's echo canceller. Call before start(). Returns nil
    /// (and the microphone stays as it was) if AEC3 can't run at this rate.
    func makeEchoCanceller() -> MicrophoneEchoCanceller? {
        let canceller = MicrophoneEchoCanceller(sampleRate: sampleRate) { [weak self] samples, hostTime in
            guard let self, let base = samples.baseAddress else { return }
            self.appendSamplesToChunk(base, count: samples.count, hostTime: hostTime)
        }
        echoCanceller = canceller
        return canceller
    }

    /// Drops the echo canceller before start(), leaving the microphone as it
    /// was. Returns whether there was one.
    @discardableResult
    func removeEchoCanceller() -> Bool {
        defer { echoCanceller = nil }
        return echoCanceller != nil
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

        if inputFormat.sampleRate == 0 || inputFormat.channelCount == 0 {
            Logger.error("Invalid microphone format - possibly no microphone permission")
            throw CaptureError.noMicrophoneAccess
        }

        inputNode.installTap(onBus: 0, bufferSize: 4096, format: inputFormat) { [weak self] buffer, when in
            let hostTime = when.isHostTimeValid
                ? AVAudioTime.seconds(forHostTime: when.hostTime)
                : CACurrentMediaTime() - Double(buffer.frameLength) / buffer.format.sampleRate
            self?.processBuffer(buffer, hostTime: hostTime)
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
        
        if let echoCanceller {
            echoCanceller.drain { flushBuffer() }
        } else {
            flushBuffer()
        }
        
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
    
    private func processBuffer(_ buffer: AVAudioPCMBuffer, hostTime: Double) {
        processBufferCallCount += 1

        if processBufferCallCount <= 3 {
            Logger.info(
                "processBuffer called #\(processBufferCallCount), input frames: \(buffer.frameLength), " +
                "\(buffer.format.sampleRate)Hz, \(buffer.format.channelCount)ch"
            )
        }

        guard let convertedBuffer = formatConverter.convert(buffer) else {
            Logger.error("Microphone conversion failed")
            return
        }

        if processBufferCallCount <= 3 {
            Logger.info("Converted buffer frames: \(convertedBuffer.frameLength)")
        }

        if convertedBuffer.frameLength == 0 {
            if processBufferCallCount <= 5 || processBufferCallCount % 50 == 0 {
                Logger.error("Microphone conversion produced 0 frames")
            }
            return
        }

        if let echoCanceller {
            if let samples = convertedBuffer.floatChannelData?[0] {
                echoCanceller.submitMicrophone(
                    samples,
                    count: Int(convertedBuffer.frameLength),
                    hostTime: hostTime
                )
            }
        } else {
            appendBufferToChunk(convertedBuffer, hostTime: hostTime)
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
    
    private func appendBufferToChunk(_ buffer: AVAudioPCMBuffer, hostTime: Double) {
        guard let channelData = buffer.floatChannelData?[0] else { return }
        appendSamplesToChunk(channelData, count: Int(buffer.frameLength), hostTime: hostTime)
    }

    private func appendSamplesToChunk(_ channelData: UnsafePointer<Float>, count: Int, hostTime: Double) {
        if samplesInChunk == 0 {
            chunkFirstSampleHostTime = hostTime
        }
        
        let data = Data(bytes: channelData, count: count * MemoryLayout<Float>.size)
        chunkBuffer.append(data)
        samplesInChunk += count
        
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
            timestamp: CaptureClock.epochMilliseconds(hostSeconds: chunkFirstSampleHostTime),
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
