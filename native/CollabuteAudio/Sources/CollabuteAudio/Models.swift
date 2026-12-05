import Foundation

enum AudioSource: String, Codable {
    case system
    case microphone
}

struct AudioChunk: Codable {
    let source: AudioSource
    /// Epoch milliseconds when the chunk's first sample was captured.
    let timestamp: Double
    let duration: Double
    let sampleRate: Int
    let channels: Int
    let samples: Int
}

struct Command: Codable {
    let action: String
    let config: CaptureConfig?
    let update: UpdateConfigRequest?
    let speech: SpeechRecognitionConfig?
}

struct UpdateConfigRequest: Codable {
    let captureSystemAudio: Bool?
    let captureMicrophone: Bool?
}

struct CaptureConfig: Codable {
    let sampleRate: Int
    let chunkDurationMs: Int
    let captureSystemAudio: Bool
    let captureMicrophone: Bool
    let microphoneDeviceId: String?
    /// Cancel the system audio's echo from the microphone. Absent means on.
    var echoCancellation: Bool? = nil
    
    static let `default` = CaptureConfig(
        sampleRate: 16000,
        chunkDurationMs: 500,
        captureSystemAudio: true,
        captureMicrophone: true,
        microphoneDeviceId: nil
    )
}

struct AudioDevice: Codable {
    let id: String
    let name: String
    let isInput: Bool
}

struct DeviceListResponse: Codable {
    let devices: [AudioDevice]
}

struct StatusResponse: Codable {
    let status: String
    let isCapturing: Bool
    let error: String?
}

struct ChunkHeader: Codable {
    let type: String
    let chunk: AudioChunk
    let dataLength: Int
}

struct SpeechRecognitionConfig: Codable {
    let localeIdentifier: String?
}

struct SpeechStatusResponse: Codable {
    let type: String
    let status: String
    let error: String?
    let code: String?
}

struct SpeechTranscriptResponse: Codable {
    let type: String
    let text: String
    let isFinal: Bool
}

struct SpeechLevelResponse: Codable {
    let type: String
    let value: Double
}
