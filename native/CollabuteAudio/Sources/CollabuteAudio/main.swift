import Foundation
import AVFoundation

@available(macOS 13.0, *)
final class AudioCaptureManager {
    private var systemCapture: SystemAudioCapture?
    private var micCapture: MicrophoneCapture?
    /// Hands system audio to the microphone's echo canceller, if there is one.
    private let referenceRouter = EchoReferenceRouter()
    /// Steps the echo canceller aside on headphones. Runs while it exists.
    private var outputRouteMonitor: OutputRouteMonitor?
    private var isCapturing = false
    private var config: CaptureConfig = .default
    
    private let outputQueue = DispatchQueue(label: "audio.output", qos: .userInteractive)
    
    func start(config: CaptureConfig) async throws {
        guard !isCapturing else {
            throw CaptureError.captureAlreadyRunning
        }
        
        self.config = config
        isCapturing = true
        
        var errors: [String] = []
        var systemStarted = false
        var micStarted = false
        
        Logger.info("Starting capture - system: \(config.captureSystemAudio), mic: \(config.captureMicrophone)")
        
        // Built before either capture starts, so the echo canceller can be
        // wired between them. Constructing a capture starts nothing.
        let mic = config.captureMicrophone ? makeMicrophoneCapture() : nil
        if config.captureSystemAudio, let mic, echoCancellationEnabled(config) {
            attachEchoCanceller(to: mic)
        }

        if config.captureSystemAudio {
            Logger.info("Initializing system audio capture...")
            systemCapture = makeSystemCapture()
            do {
                try await systemCapture?.start()
                Logger.info("System audio capture started successfully")
                systemStarted = true
            } catch {
                let errorMsg = "System audio: \(error.localizedDescription)"
                Logger.error("System audio capture failed: \(error.localizedDescription)")
                errors.append(errorMsg)
                // No reference to cancel against: the microphone stays exactly as before.
                if mic?.removeEchoCanceller() == true {
                    Logger.info("Echo cancellation off: no system audio to cancel against")
                }
                referenceRouter.target = nil
                stopOutputRouteMonitor()
            }
        }
        
        if let mic {
            Logger.info("Initializing microphone capture with deviceId: \(config.microphoneDeviceId ?? "default")")
            micCapture = mic
            do {
                try micCapture?.start(deviceId: config.microphoneDeviceId)
                Logger.info("Microphone capture started successfully")
                micStarted = true
            } catch {
                let errorMsg = "Microphone: \(error.localizedDescription)"
                Logger.error("Microphone capture failed: \(error.localizedDescription)")
                errors.append(errorMsg)
                stopOutputRouteMonitor()
            }
        }
        
        // Report status with any errors
        let captureActive = systemStarted || micStarted
        if errors.isEmpty {
            sendStatus(status: "capturing", isCapturing: captureActive)
        } else {
            sendStatus(status: "capturing", isCapturing: captureActive, error: errors.joined(separator: "; "))
        }
    }
    
    func stop() async {
        await systemCapture?.stop()
        micCapture?.stop()

        systemCapture = nil
        micCapture = nil
        referenceRouter.target = nil
        stopOutputRouteMonitor()
        isCapturing = false

        sendStatus(status: "stopped", isCapturing: false)
    }

    private func makeSystemCapture() -> SystemAudioCapture {
        let capture = SystemAudioCapture(
            sampleRate: config.sampleRate,
            chunkDurationMs: config.chunkDurationMs,
            onChunk: { [weak self] data, chunk in
                self?.outputChunk(data: data, chunk: chunk)
            }
        )
        let router = referenceRouter
        capture.referenceSink = { samples, count, hostTime in
            router.forward(samples, count: count, hostTime: hostTime)
        }
        capture.onStreamStopped = {
            router.target?.setReferenceEnabled(false)
        }
        return capture
    }

    private func makeMicrophoneCapture() -> MicrophoneCapture {
        MicrophoneCapture(
            sampleRate: config.sampleRate,
            chunkDurationMs: config.chunkDurationMs,
            onChunk: { [weak self] data, chunk in
                self?.outputChunk(data: data, chunk: chunk)
            }
        )
    }

    /// Gives `mic` an echo canceller fed by the system audio. Call before the
    /// microphone starts.
    private func attachEchoCanceller(to mic: MicrophoneCapture) {
        guard let canceller = mic.makeEchoCanceller() else {
            Logger.info("Echo cancellation unavailable at \(config.sampleRate) Hz; microphone unchanged")
            return
        }
        referenceRouter.target = canceller
        Logger.info("Echo cancellation on: system audio is the reference for the microphone")
        startOutputRouteMonitor()
    }

    private func startOutputRouteMonitor() {
        guard outputRouteMonitor == nil else { return }
        let router = referenceRouter
        let monitor = OutputRouteMonitor { echoPossible, description in
            Logger.info(
                echoPossible
                    ? "Output \(description) can reach the microphone: echo cancellation active"
                    : "Output \(description) is headphones: microphone passes through unchanged"
            )
            router.setEchoPossible(echoPossible)
        }
        outputRouteMonitor = monitor
        monitor.start()
    }

    private func stopOutputRouteMonitor() {
        outputRouteMonitor?.stop()
        outputRouteMonitor = nil
    }

    private func echoCancellationEnabled(_ config: CaptureConfig) -> Bool {
        if ProcessInfo.processInfo.environment["COLLABUTE_ECHO_CANCELLATION"] == "0" {
            Logger.info("Echo cancellation off (COLLABUTE_ECHO_CANCELLATION=0)")
            return false
        }
        return config.echoCancellation ?? true
    }

    /// Toggle individual capture sources while a capture is running.
    /// Only supports turning sources off today — used by meeting-room mode
    /// to stop system-audio capture mid-meeting without disturbing the mic.
    func updateConfig(_ request: UpdateConfigRequest) async {
        guard isCapturing else {
            Logger.info("updateConfig received while not capturing; ignoring")
            return
        }

        if let wantsSystem = request.captureSystemAudio {
            if !wantsSystem && systemCapture != nil {
                Logger.info("updateConfig: stopping system audio capture")
                await systemCapture?.stop()
                systemCapture = nil
                referenceRouter.target?.setReferenceEnabled(false)
            } else if wantsSystem && systemCapture == nil {
                Logger.info("updateConfig: restarting system audio capture")
                systemCapture = makeSystemCapture()
                do {
                    try await systemCapture?.start()
                    referenceRouter.target?.setReferenceEnabled(true)
                } catch {
                    Logger.error("updateConfig: failed to start system audio: \(error.localizedDescription)")
                    systemCapture = nil
                }
            }
        }

        if let wantsMic = request.captureMicrophone {
            if !wantsMic && micCapture != nil {
                Logger.info("updateConfig: stopping microphone capture")
                micCapture?.stop()
                micCapture = nil
                referenceRouter.target = nil
                stopOutputRouteMonitor()
            } else if wantsMic && micCapture == nil {
                Logger.info("updateConfig: restarting microphone capture")
                let mic = makeMicrophoneCapture()
                if systemCapture != nil, echoCancellationEnabled(config) {
                    attachEchoCanceller(to: mic)
                }
                micCapture = mic
                do {
                    try micCapture?.start(deviceId: config.microphoneDeviceId)
                } catch {
                    Logger.error("updateConfig: failed to start microphone: \(error.localizedDescription)")
                    micCapture = nil
                }
            }
        }

        let stillCapturing = systemCapture != nil || micCapture != nil
        isCapturing = stillCapturing
        sendStatus(status: stillCapturing ? "capturing" : "stopped", isCapturing: stillCapturing)
    }
    
    private var chunkCount: [String: Int] = ["system": 0, "microphone": 0]
    
    private func outputChunk(data: Data, chunk: AudioChunk) {
        outputQueue.async { [self] in
            let sourceKey = chunk.source == .system ? "system" : "microphone"
            chunkCount[sourceKey, default: 0] += 1
            
            // Log first chunk from each source
            if chunkCount[sourceKey] == 1 {
                Logger.info("First \(sourceKey) chunk: \(data.count) bytes, \(chunk.samples) samples")
            }
            
            let header = ChunkHeader(type: "chunk", chunk: chunk, dataLength: data.count)
            
            guard let headerData = try? JSONEncoder().encode(header),
                  let headerString = String(data: headerData, encoding: .utf8) else { return }
            
            let headerLine = "HEADER:\(headerString)\n"
            let dataLine = "DATA:\(data.base64EncodedString())\n"
            
            FileHandle.standardOutput.write(headerLine.data(using: .utf8)!)
            FileHandle.standardOutput.write(dataLine.data(using: .utf8)!)
        }
    }
    
    private func sendStatus(status: String, isCapturing: Bool, error: String? = nil) {
        let response = StatusResponse(status: status, isCapturing: isCapturing, error: error)
        sendJson(response)
    }
    
    private func sendJson<T: Encodable>(_ value: T) {
        guard let data = try? JSONEncoder().encode(value),
              let json = String(data: data, encoding: .utf8) else { return }
        FileHandle.standardOutput.write("JSON:\(json)\n".data(using: .utf8)!)
    }
    
    func listDevices() {
        let devices = MicrophoneCapture.listDevices()
        let response = DeviceListResponse(devices: devices)
        sendJson(response)
    }
}

@available(macOS 13.0, *)
final class NativeManager {
    private let audioCaptureManager = AudioCaptureManager()

    func handleCommand(_ line: String) async {
        guard let data = line.data(using: .utf8),
              let command = try? JSONDecoder().decode(Command.self, from: data) else {
            Logger.error("Invalid command format")
            return
        }

        do {
            switch command.action {
            case "start":
                let config = command.config ?? .default
                try await audioCaptureManager.start(config: config)

            case "stop":
                await audioCaptureManager.stop()

            case "update-config":
                if let request = command.update {
                    await audioCaptureManager.updateConfig(request)
                } else {
                    Logger.error("update-config missing 'update' payload")
                }

            case "list-devices":
                audioCaptureManager.listDevices()

            case "speech-warmup":
                sendJson(SpeechStatusResponse(
                    type: "speech-status",
                    status: "model-loaded",
                    error: nil,
                    code: nil
                ))

            case "speech-start":
                Logger.error("Local Whisper dictation was removed")
                sendJson(SpeechStatusResponse(
                    type: "speech-status",
                    status: "error",
                    error: "Local Whisper dictation was removed",
                    code: "UNSUPPORTED"
                ))

            case "speech-stop":
                sendJson(SpeechStatusResponse(
                    type: "speech-status",
                    status: "stopped",
                    error: nil,
                    code: nil
                ))

            case "ping":
                FileHandle.standardOutput.write("JSON:{\"type\":\"pong\"}\n".data(using: .utf8)!)

            default:
                Logger.error("Unknown command: \(command.action)")
            }
        } catch {
            Logger.error("Command failed: \(error.localizedDescription)")
        }
    }

    private func sendJson<T: Encodable>(_ value: T) {
        guard let data = try? JSONEncoder().encode(value),
              let json = String(data: data, encoding: .utf8) else { return }
        FileHandle.standardOutput.write("JSON:\(json)\n".data(using: .utf8)!)
    }
}

@available(macOS 13.0, *)
func handleCommand(_ line: String, manager: NativeManager) async {
    await manager.handleCommand(line)
}

if #available(macOS 13.0, *) {
    let manager = NativeManager()
    
    Logger.info("CollabuteAudio started")
    
    let semaphore = DispatchSemaphore(value: 0)
    
    DispatchQueue.global(qos: .userInteractive).async {
        while let line = readLine() {
            let lineCopy = line
            Task {
                await handleCommand(lineCopy, manager: manager)
            }
        }
        semaphore.signal()
    }
    
    dispatchMain()
} else {
    fputs("macOS 13.0 or later required\n", stderr)
    exit(1)
}
