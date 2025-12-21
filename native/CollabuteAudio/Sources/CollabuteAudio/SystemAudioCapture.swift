import Foundation
import ScreenCaptureKit
import AVFoundation
import CoreMedia

@available(macOS 13.0, *)
final class SystemAudioCapture: NSObject, SCStreamDelegate, SCStreamOutput {
    private var stream: SCStream?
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
        super.init()
    }
    
    func start() async throws {
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)
        
        guard let display = content.displays.first else {
            throw CaptureError.noDisplayFound
        }
        
        let filter = SCContentFilter(display: display, excludingWindows: [])
        let config = SCStreamConfiguration()
        
        config.capturesAudio = true
        config.sampleRate = sampleRate
        config.channelCount = 1
        config.excludesCurrentProcessAudio = true
        
        config.width = 2
        config.height = 2
        config.minimumFrameInterval = CMTime(value: 1, timescale: 1)
        config.showsCursor = false
        
        stream = SCStream(filter: filter, configuration: config, delegate: self)
        
        try stream?.addStreamOutput(self, type: .audio, sampleHandlerQueue: .global(qos: .userInteractive))
        
        try await stream?.startCapture()
        isCapturing = true
        chunkStartTime = CACurrentMediaTime()
    }
    
    func stop() async {
        guard isCapturing, let stream = stream else { return }
        
        do {
            try await stream.stopCapture()
        } catch {
            Logger.error("Failed to stop system audio capture: \(error)")
        }
        
        flushBuffer()
        
        isCapturing = false
        self.stream = nil
    }
    
    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .audio, isCapturing else { return }
        
        guard let blockBuffer = sampleBuffer.dataBuffer else { return }
        
        var length = 0
        var dataPointer: UnsafeMutablePointer<Int8>?
        
        let status = CMBlockBufferGetDataPointer(blockBuffer, atOffset: 0, lengthAtOffsetOut: nil, totalLengthOut: &length, dataPointerOut: &dataPointer)
        
        guard status == kCMBlockBufferNoErr, let dataPointer = dataPointer else { return }
        
        let data = Data(bytes: dataPointer, count: length)
        processAudioData(data)
    }
    
    private func processAudioData(_ data: Data) {
        chunkBuffer.append(data)
        
        let bytesPerSample = 4
        samplesInChunk = chunkBuffer.count / bytesPerSample
        
        if samplesInChunk >= samplesPerChunk {
            flushBuffer()
        }
    }
    
    private func flushBuffer() {
        guard !chunkBuffer.isEmpty else { return }
        
        let currentTime = CACurrentMediaTime()
        let duration = currentTime - chunkStartTime
        
        let chunk = AudioChunk(
            source: .system,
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
    
    func stream(_ stream: SCStream, didStopWithError error: Error) {
        Logger.error("System audio stream stopped with error: \(error)")
        isCapturing = false
    }
}

enum CaptureError: Error {
    case noDisplayFound
    case noMicrophoneAccess
    case captureAlreadyRunning
}
