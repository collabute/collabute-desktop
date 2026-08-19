import Foundation
import AVFoundation

@available(macOS 13.0, *)
final class AudioCaptureManager {
    private var systemCapture: SystemAudioCapture?
    private var micCapture: MicrophoneCapture?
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
        
        if config.captureSystemAudio {
            Logger.info("Initializing system audio capture...")
            systemCapture = SystemAudioCapture(
                sampleRate: config.sampleRate,
                chunkDurationMs: config.chunkDurationMs,
                onChunk: { [weak self] data, chunk in
                    self?.outputChunk(data: data, chunk: chunk)
                }
            )
            do {
                try await systemCapture?.start()
                Logger.info("System audio capture started successfully")
                systemStarted = true
            } catch {
                let errorMsg = "System audio: \(error.localizedDescription)"
                Logger.error("System audio capture failed: \(error.localizedDescription)")
                errors.append(errorMsg)
            }
        }
        
        if config.captureMicrophone {
            Logger.info("Initializing microphone capture with deviceId: \(config.microphoneDeviceId ?? "default")")
            micCapture = MicrophoneCapture(
                sampleRate: config.sampleRate,
                chunkDurationMs: config.chunkDurationMs,
                onChunk: { [weak self] data, chunk in
                    self?.outputChunk(data: data, chunk: chunk)
                }
            )
            do {
                try micCapture?.start(deviceId: config.microphoneDeviceId)
                Logger.info("Microphone capture started successfully")
                micStarted = true
            } catch {
                let errorMsg = "Microphone: \(error.localizedDescription)"
                Logger.error("Microphone capture failed: \(error.localizedDescription)")
                errors.append(errorMsg)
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
        isCapturing = false

        sendStatus(status: "stopped", isCapturing: false)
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
            } else if wantsSystem && systemCapture == nil {
                Logger.info("updateConfig: restarting system audio capture")
                systemCapture = SystemAudioCapture(
                    sampleRate: config.sampleRate,
                    chunkDurationMs: config.chunkDurationMs,
                    onChunk: { [weak self] data, chunk in
                        self?.outputChunk(data: data, chunk: chunk)
                    }
                )
                do {
                    try await systemCapture?.start()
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
            } else if wantsMic && micCapture == nil {
                Logger.info("updateConfig: restarting microphone capture")
                micCapture = MicrophoneCapture(
                    sampleRate: config.sampleRate,
                    chunkDurationMs: config.chunkDurationMs,
                    onChunk: { [weak self] data, chunk in
                        self?.outputChunk(data: data, chunk: chunk)
                    }
                )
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
