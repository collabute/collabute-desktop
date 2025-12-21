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
        
        if config.captureSystemAudio {
            systemCapture = SystemAudioCapture(
                sampleRate: config.sampleRate,
                chunkDurationMs: config.chunkDurationMs,
                onChunk: { [weak self] data, chunk in
                    self?.outputChunk(data: data, chunk: chunk)
                }
            )
            try await systemCapture?.start()
        }
        
        if config.captureMicrophone {
            micCapture = MicrophoneCapture(
                sampleRate: config.sampleRate,
                chunkDurationMs: config.chunkDurationMs,
                onChunk: { [weak self] data, chunk in
                    self?.outputChunk(data: data, chunk: chunk)
                }
            )
            try micCapture?.start(deviceId: config.microphoneDeviceId)
        }
        
        sendStatus(status: "capturing", isCapturing: true)
    }
    
    func stop() async {
        await systemCapture?.stop()
        micCapture?.stop()
        
        systemCapture = nil
        micCapture = nil
        isCapturing = false
        
        sendStatus(status: "stopped", isCapturing: false)
    }
    
    private func outputChunk(data: Data, chunk: AudioChunk) {
        outputQueue.async {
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
