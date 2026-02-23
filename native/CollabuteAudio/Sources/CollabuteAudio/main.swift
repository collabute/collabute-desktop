import Foundation
import AVFoundation

@available(macOS 13.0, *)
final class AudioCaptureManager {
    private var systemCapture: SystemAudioCapture?
    private var micCapture: MicrophoneCapture?
    private var processingPipeline: AudioProcessingPipeline?
    private var isCapturing = false
    private var config: CaptureConfig = .default
    
    private let outputQueue = DispatchQueue(label: "audio.output", qos: .userInteractive)
    
    func start(config: CaptureConfig) async throws {
        guard !isCapturing else {
            throw CaptureError.captureAlreadyRunning
        }
        
        self.config = config
        isCapturing = true
        processingPipeline = AudioProcessingPipeline(config: config)
        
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
                enableEchoCancellation: config.enableEchoCancellation,
                enableNoiseSuppression: config.enableNoiseSuppression,
                enableAutoGainControl: config.enableAutoGainControl,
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
        processingPipeline = nil
        isCapturing = false
        
        sendStatus(status: "stopped", isCapturing: false)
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
            
            var outputData = data
            var outputChunk = chunk

            if chunk.source == .system {
                processingPipeline?.ingestSystemAudio(data)
            } else if chunk.source == .microphone {
                if let pipeline = processingPipeline {
                    outputData = pipeline.processMicrophoneAudio(data)
                    outputChunk = AudioChunk(
                        source: chunk.source,
                        timestamp: chunk.timestamp,
                        duration: chunk.duration,
                        sampleRate: chunk.sampleRate,
                        channels: chunk.channels,
                        samples: outputData.count / MemoryLayout<Float>.size
                    )
                }
            }

            let header = ChunkHeader(type: "chunk", chunk: outputChunk, dataLength: outputData.count)
            
            guard let headerData = try? JSONEncoder().encode(header),
                  let headerString = String(data: headerData, encoding: .utf8) else { return }
            
            let headerLine = "HEADER:\(headerString)\n"
            let dataLine = "DATA:\(outputData.base64EncodedString())\n"
            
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
func handleCommand(_ line: String, manager: AudioCaptureManager) async {
    guard let data = line.data(using: .utf8),
          let command = try? JSONDecoder().decode(Command.self, from: data) else {
        Logger.error("Invalid command format")
        return
    }
    
    do {
        switch command.action {
        case "start":
            let config = command.config ?? .default
            try await manager.start(config: config)
            
        case "stop":
            await manager.stop()
            
        case "list-devices":
            manager.listDevices()
            
        case "ping":
            FileHandle.standardOutput.write("JSON:{\"type\":\"pong\"}\n".data(using: .utf8)!)
            
        default:
            Logger.error("Unknown command: \(command.action)")
        }
    } catch {
        Logger.error("Command failed: \(error.localizedDescription)")
    }
}

if #available(macOS 13.0, *) {
    let manager = AudioCaptureManager()
    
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
