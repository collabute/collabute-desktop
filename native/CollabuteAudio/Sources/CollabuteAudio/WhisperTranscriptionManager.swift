import Foundation
import AVFoundation
import CWhisperBridge

@available(macOS 13.0, *)
final class WhisperTranscriptionManager {
    private var audioEngine: AVAudioEngine?
    private var whisperContext: OpaquePointer?
    private var isTranscribing = false
    private var isModelLoaded = false
    private var stopRequested = false
    private var audioBuffer = [Float]()
    private var lastSentText = ""
    private var processTimer: DispatchSourceTimer?
    private let processQueue = DispatchQueue(label: "com.collabute.whisper.process", qos: .userInteractive)
    private let bufferQueue = DispatchQueue(label: "com.collabute.whisper.buffer", qos: .userInteractive)

    private static let targetSampleRate: Double = 16000.0
    private static let partialIntervalSeconds: Double = 2.5
    private static let minPartialAudioSeconds: Double = 3.0
    private static let maxBufferSeconds: Double = 30.0

    func warmup() {
        if whisperContext != nil {
            isModelLoaded = true
            return
        }

        guard let modelPath = findModelPath() else {
            Logger.error("Whisper warmup: model not found")
            sendStatus(status: "error", error: WhisperTranscriptionError.modelNotFound.localizedDescription, code: WhisperTranscriptionError.modelNotFound.code)
            return
        }

        if let metalPath = findMetalShaderPath() {
            let metalDir = URL(fileURLWithPath: metalPath).deletingLastPathComponent().path
            setenv("GGML_METAL_PATH_RESOURCES", metalDir, 1)
        }

        guard let ctx = whisper_bridge_init(modelPath) else {
            Logger.error("Whisper warmup: model init failed")
            sendStatus(status: "error", error: WhisperTranscriptionError.initFailed.localizedDescription, code: WhisperTranscriptionError.initFailed.code)
            return
        }

        whisperContext = OpaquePointer(ctx)
        isModelLoaded = true
        Logger.info("Whisper model loaded (model=\(modelPath))")
        sendStatus(status: "model-loaded")
    }

    func start(config: SpeechRecognitionConfig?) async throws {
        guard !isTranscribing else {
            throw WhisperTranscriptionError.alreadyRunning
        }

        try ensureMicrophonePermission()

        guard isModelLoaded, let ctx = whisperContext else {
            throw WhisperTranscriptionError.initFailed
        }

        let locale = config?.localeIdentifier ?? Locale.current.language.languageCode?.identifier ?? "en"

        let audioEngine = AVAudioEngine()
        let inputNode = audioEngine.inputNode
        let inputFormat = inputNode.outputFormat(forBus: 0)

        if inputFormat.sampleRate == 0 || inputFormat.channelCount == 0 {
            throw WhisperTranscriptionError.microphoneUnavailable
        }

        let targetFormat = AVAudioFormat(
            commonFormat: .pcmFormatFloat32,
            sampleRate: Self.targetSampleRate,
            channels: 1,
            interleaved: false
        )!

        guard let converter = AVAudioConverter(from: inputFormat, to: targetFormat) else {
            throw WhisperTranscriptionError.conversionFailed
        }

        stopRequested = false
        bufferQueue.sync { audioBuffer.removeAll() }
        lastSentText = ""
        self.audioEngine = audioEngine

        guard let localeCString = locale.cString(using: .ascii) else {
            throw WhisperTranscriptionError.conversionFailed
        }

        inputNode.installTap(onBus: 0, bufferSize: 1024, format: inputFormat) { [weak self] buffer, _ in
            self?.handleAudioBuffer(buffer, converter: converter, targetFormat: targetFormat)
        }

        audioEngine.prepare()
        try audioEngine.start()

        isTranscribing = true
        startPartialTimer(ctx: ctx, localeCString: localeCString)

        sendStatus(status: "listening")
        Logger.info("Whisper dictation started (locale=\(locale))")
    }

    func stop() {
        guard isTranscribing || stopRequested else {
            sendStatus(status: "stopped")
            return
        }

        stopRequested = true
        stopPartialTimer()

        bufferQueue.sync {
            guard let ctx = self.whisperContext else { return }
            let currentBuffer = self.audioBuffer
            let minimumSamples = Int(Self.targetSampleRate * 0.5)

            if currentBuffer.count >= minimumSamples {
                let maxSamples = Int(Self.targetSampleRate * Self.maxBufferSeconds)
                let finalSamples: [Float]
                if currentBuffer.count > maxSamples {
                    finalSamples = Array(currentBuffer.suffix(maxSamples))
                } else {
                    finalSamples = currentBuffer
                }

                _ = finalSamples.withUnsafeBufferPointer { ptr in
                    whisper_bridge_full_final(UnsafeMutableRawPointer(ctx), ptr.baseAddress, Int32(finalSamples.count))
                }

                var text = self.extractTranscript(ctx: ctx).trimmingCharacters(in: .whitespacesAndNewlines)
                if text.isEmpty {
                    text = self.lastSentText
                }
                if !text.isEmpty {
                    self.sendTranscript(text: text, isFinal: true)
                }
            } else if !self.lastSentText.isEmpty {
                self.sendTranscript(text: self.lastSentText, isFinal: true)
            }
        }

        finishTranscription()
        sendStatus(status: "stopped")
        Logger.info("Whisper dictation stopped")
    }

    private func handleAudioBuffer(_ buffer: AVAudioPCMBuffer, converter: AVAudioConverter, targetFormat: AVAudioFormat) {
        guard !stopRequested else { return }

        let convertedBuffer = convertBuffer(buffer, converter: converter, targetFormat: targetFormat)
        guard let convertedBuffer else { return }

        guard let channelData = convertedBuffer.floatChannelData?[0] else { return }
        let frameLength = Int(convertedBuffer.frameLength)
        guard frameLength > 0 else { return }

        let samples = Array(UnsafeBufferPointer(start: channelData, count: frameLength))
        bufferQueue.sync {
            self.audioBuffer.append(contentsOf: samples)
        }

        sendLevel(channelData: channelData, frameLength: frameLength)
    }

    private func startPartialTimer(ctx: OpaquePointer, localeCString: [CChar]) {
        let timer = DispatchSource.makeTimerSource(queue: processQueue)
        timer.schedule(deadline: .now() + Self.partialIntervalSeconds, repeating: Self.partialIntervalSeconds)
        timer.setEventHandler { [weak self] in
            guard let self, !self.stopRequested else { return }
            self.processPartialTranscription(ctx: ctx, localeCString: localeCString)
        }
        timer.resume()
        self.processTimer = timer
    }

    private func stopPartialTimer() {
        processTimer?.cancel()
        processTimer = nil
    }

    private func processPartialTranscription(ctx: OpaquePointer, localeCString: [CChar]) {
        guard isTranscribing, !stopRequested else { return }

        let currentBuffer = bufferQueue.sync { audioBuffer }

        let minimumSamples = Int(Self.targetSampleRate * Self.minPartialAudioSeconds)
        guard currentBuffer.count >= minimumSamples else { return }

        let maxSamples = Int(Self.targetSampleRate * Self.maxBufferSeconds)
        let samples: [Float]
        if currentBuffer.count > maxSamples {
            samples = Array(currentBuffer.suffix(maxSamples))
        } else {
            samples = currentBuffer
        }

        _ = samples.withUnsafeBufferPointer { ptr in
            whisper_bridge_full_streaming(UnsafeMutableRawPointer(ctx), ptr.baseAddress, Int32(samples.count), localeCString)
        }

        let text = extractTranscript(ctx: ctx).trimmingCharacters(in: .whitespacesAndNewlines)
        if !text.isEmpty && text != lastSentText {
            lastSentText = text
            sendTranscript(text: text, isFinal: false)
        }
    }

    private func extractTranscript(ctx: OpaquePointer) -> String {
        let segmentCount = Int(whisper_bridge_n_segments(UnsafeMutableRawPointer(ctx)))
        guard segmentCount > 0 else { return "" }

        var result = ""
        for i in 0..<segmentCount {
            let noSpeechProb = whisper_bridge_segment_no_speech_prob(UnsafeMutableRawPointer(ctx), Int32(i))
            if noSpeechProb > 0.6 {
                continue
            }
            if let text = whisper_bridge_segment_text(UnsafeMutableRawPointer(ctx), Int32(i)) {
                let segment = String(cString: text).trimmingCharacters(in: .whitespacesAndNewlines)
                if !segment.isEmpty {
                    if !result.isEmpty { result += " " }
                    result += segment
                }
            }
        }
        return result
    }

    private func finishTranscription() {
        if let audioEngine {
            audioEngine.inputNode.removeTap(onBus: 0)
            audioEngine.stop()
        }
        self.audioEngine = nil

        bufferQueue.sync {
            audioBuffer.removeAll()
        }
        isTranscribing = false
        stopRequested = false
        lastSentText = ""
    }

    private func convertBuffer(_ buffer: AVAudioPCMBuffer, converter: AVAudioConverter, targetFormat: AVAudioFormat) -> AVAudioPCMBuffer? {
        let frameCapacity = AVAudioFrameCount(
            Double(buffer.frameLength) * targetFormat.sampleRate / buffer.format.sampleRate
        )
        guard frameCapacity > 0,
              let convertedBuffer = AVAudioPCMBuffer(pcmFormat: targetFormat, frameCapacity: max(frameCapacity, 1))
        else { return nil }

        var error: NSError?
        var didProvideInput = false
        let inputBlock: AVAudioConverterInputBlock = { _, outStatus in
            if didProvideInput {
                outStatus.pointee = .noDataNow
                return nil
            }
            didProvideInput = true
            outStatus.pointee = .haveData
            return buffer
        }

        converter.convert(to: convertedBuffer, error: &error, withInputFrom: inputBlock)

        if let error {
            Logger.error("Audio conversion error: \(error.localizedDescription)")
            return nil
        }

        guard convertedBuffer.frameLength > 0 else { return nil }
        return convertedBuffer
    }

    private func sendLevel(channelData: UnsafePointer<Float>, frameLength: Int) {
        guard isTranscribing else { return }
        var sum: Float = 0
        for i in 0..<frameLength {
            let value = channelData[i]
            sum += value * value
        }
        let rms = sqrt(sum / Float(frameLength))
        let level = min(1.0, Double(rms) * 3.0)
        let response = SpeechLevelResponse(type: "speech-level", value: level)
        sendJson(response)
    }

    private func findModelPath() -> String? {
        let executableDir = URL(fileURLWithPath: Bundle.main.executablePath ?? "")
            .deletingLastPathComponent()
            .path

        let searchPaths: [String] = [
            Bundle.main.resourcePath.map { $0 + "/models/ggml-base.en.bin" },
            Bundle.main.resourcePath.map { $0 + "/ggml-base.en.bin" },
            Bundle.main.bundlePath + "/Contents/Resources/models/ggml-base.en.bin",
            executableDir + "/../models/ggml-base.en.bin",
            executableDir + "/models/ggml-base.en.bin",
            ProcessInfo.processInfo.environment["WHISPER_MODEL_PATH"],
        ].compactMap { $0 }

        for path in searchPaths {
            if FileManager.default.fileExists(atPath: path) {
                Logger.info("Whisper model found at: \(path)")
                return path
            }
        }

        Logger.error("Whisper model not found, searched: \(searchPaths)")
        return nil
    }

    private func findMetalShaderPath() -> String? {
        let executableDir = URL(fileURLWithPath: Bundle.main.executablePath ?? "")
            .deletingLastPathComponent()
            .path

        let searchPaths: [String] = [
            Bundle.main.resourcePath.map { $0 + "/models/ggml-metal.metal" },
            Bundle.main.resourcePath.map { $0 + "/ggml-metal.metal" },
            Bundle.main.bundlePath + "/Contents/Resources/models/ggml-metal.metal",
            executableDir + "/../models/ggml-metal.metal",
            executableDir + "/models/ggml-metal.metal",
            ProcessInfo.processInfo.environment["WHISPER_METAL_PATH"],
        ].compactMap { $0 }

        for path in searchPaths {
            if FileManager.default.fileExists(atPath: path) {
                Logger.info("Whisper Metal shader found at: \(path)")
                return path
            }
        }

        Logger.info("Whisper Metal shader not found (GPU inference unavailable)")
        return nil
    }

    private func ensureMicrophonePermission() throws {
        let status = AVCaptureDevice.authorizationStatus(for: .audio)
        switch status {
        case .authorized: return
        case .notDetermined:
            let semaphore = DispatchSemaphore(value: 0)
            var granted = false
            AVCaptureDevice.requestAccess(for: .audio) { allowed in
                granted = allowed
                semaphore.signal()
            }
            _ = semaphore.wait(timeout: .now() + 10)
            if !granted { throw WhisperTranscriptionError.microphonePermissionDenied }
        case .denied, .restricted:
            throw WhisperTranscriptionError.microphonePermissionDenied
        @unknown default:
            throw WhisperTranscriptionError.microphonePermissionDenied
        }
    }

    private func sendTranscript(text: String, isFinal: Bool) {
        let response = SpeechTranscriptResponse(type: "speech-transcript", text: text, isFinal: isFinal)
        sendJson(response)
    }

    private func sendStatus(status: String, error: String? = nil, code: String? = nil) {
        let response = SpeechStatusResponse(type: "speech-status", status: status, error: error, code: code)
        sendJson(response)
    }

    private func sendJson<T: Encodable>(_ value: T) {
        guard let data = try? JSONEncoder().encode(value),
              let json = String(data: data, encoding: .utf8) else { return }
        FileHandle.standardOutput.write("JSON:\(json)\n".data(using: .utf8)!)
    }
}

enum WhisperTranscriptionError: LocalizedError {
    case alreadyRunning
    case modelNotFound
    case initFailed
    case microphoneUnavailable
    case microphonePermissionDenied
    case conversionFailed

    var errorDescription: String? {
        switch self {
        case .alreadyRunning: return "Dictation is already active."
        case .modelNotFound: return "Speech recognition model not found. Please restart the app."
        case .initFailed: return "Failed to initialize speech recognition."
        case .microphoneUnavailable: return "Microphone is not available."
        case .microphonePermissionDenied: return "Microphone permission is required for dictation."
        case .conversionFailed: return "Audio format conversion failed."
        }
    }

    var code: String {
        switch self {
        case .alreadyRunning: return "ALREADY_RUNNING"
        case .modelNotFound: return "MODEL_NOT_FOUND"
        case .initFailed: return "INIT_FAILED"
        case .microphoneUnavailable: return "MICROPHONE_UNAVAILABLE"
        case .microphonePermissionDenied: return "MICROPHONE_PERMISSION_DENIED"
        case .conversionFailed: return "CONVERSION_FAILED"
        }
    }
}