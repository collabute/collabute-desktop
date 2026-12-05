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
    private let sampleHandlerQueue = DispatchQueue(
        label: "com.collabute.audio.system-capture",
        qos: .userInteractive
    )
    private let formatConverter: PCMFormatConverter
    private var hasLoggedInputFormat = false
    private var consecutiveSilentBuffers = 0
    /// Receives every converted buffer with its host time, before chunking:
    /// the microphone echo canceller's reference. Set before start().
    var referenceSink: ((UnsafePointer<Float>, Int, Double) -> Void)?
    /// Called when ScreenCaptureKit stops the stream on its own (an error,
    /// permission revoked), so the echo canceller stops waiting for it.
    var onStreamStopped: (() -> Void)?
    
    private var chunkBuffer = Data()
    private var chunkStartTime: Double = 0
    private var chunkFirstSampleHostTime: Double = 0
    private var samplesInChunk = 0
    private let samplesPerChunk: Int
    
    init(sampleRate: Int, chunkDurationMs: Int, onChunk: @escaping (Data, AudioChunk) -> Void) {
        self.sampleRate = sampleRate
        self.samplesPerChunk = (sampleRate * chunkDurationMs) / 1000
        self.onChunk = onChunk
        self.formatConverter = PCMFormatConverter(sampleRate: Double(sampleRate))
        super.init()
    }
    
    func start() async throws {
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)
        
        guard let display = content.displays.first else {
            throw CaptureError.noDisplayFound
        }
        
        // Match Apple's ScreenCaptureKit sample: an empty application exclusion
        // captures audio from every application on the selected display.
        let filter = SCContentFilter(
            display: display,
            excludingApplications: [],
            exceptingWindows: []
        )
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
        
        try stream?.addStreamOutput(
            self,
            type: .audio,
            sampleHandlerQueue: sampleHandlerQueue
        )
        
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
        guard type == .audio, isCapturing, sampleBuffer.isValid else { return }
        let hostTime = sampleBuffer.presentationTimeStamp.seconds

        do {
            try sampleBuffer.withAudioBufferList { audioBufferList, _ in
                guard
                    let description = sampleBuffer.formatDescription?.audioStreamBasicDescription,
                    let inputFormat = AVAudioFormat(
                        standardFormatWithSampleRate: description.mSampleRate,
                        channels: description.mChannelsPerFrame
                    ),
                    let inputBuffer = AVAudioPCMBuffer(
                        pcmFormat: inputFormat,
                        bufferListNoCopy: audioBufferList.unsafePointer
                    )
                else {
                    Logger.error("Unable to read ScreenCaptureKit audio format")
                    return
                }

                if !hasLoggedInputFormat {
                    Logger.info(
                        "System audio input format: \(inputFormat.sampleRate)Hz, " +
                        "\(inputFormat.channelCount) channels, " +
                        "interleaved: \(inputFormat.isInterleaved)"
                    )
                    hasLoggedInputFormat = true
                }

                guard let convertedBuffer = formatConverter.convert(inputBuffer) else {
                    Logger.error("System audio conversion failed")
                    return
                }
                if let referenceSink,
                   convertedBuffer.frameLength > 0,
                   let samples = convertedBuffer.floatChannelData?[0] {
                    referenceSink(samples, Int(convertedBuffer.frameLength), hostTime)
                }
                appendBufferToChunk(convertedBuffer, hostTime: hostTime)
            }
        } catch {
            Logger.error("Unable to extract ScreenCaptureKit audio: \(error.localizedDescription)")
        }
    }

    private func appendBufferToChunk(_ buffer: AVAudioPCMBuffer, hostTime: Double) {
        guard
            buffer.frameLength > 0,
            let channelData = buffer.floatChannelData?[0]
        else {
            return
        }
        if samplesInChunk == 0 {
            chunkFirstSampleHostTime = hostTime
        }

        let frameCount = Int(buffer.frameLength)
        let data = Data(
            bytes: channelData,
            count: frameCount * MemoryLayout<Float>.size
        )
        trackSignal(in: channelData, frameCount: frameCount)
        chunkBuffer.append(data)
        samplesInChunk += frameCount

        if samplesInChunk >= samplesPerChunk {
            flushBuffer()
        }
    }

    private func trackSignal(in samples: UnsafePointer<Float>, frameCount: Int) {
        var peak: Float = 0
        for index in 0..<frameCount {
            peak = max(peak, abs(samples[index]))
        }

        if peak > 0.000_01 {
            consecutiveSilentBuffers = 0
            return
        }

        consecutiveSilentBuffers += 1
        if consecutiveSilentBuffers == 20 {
            Logger.error(
                "System audio has remained silent for 20 buffers; " +
                "verify that the source application is playing audio"
            )
        }
    }
    
    private func flushBuffer() {
        guard !chunkBuffer.isEmpty else { return }
        
        let currentTime = CACurrentMediaTime()
        let duration = currentTime - chunkStartTime
        
        let chunk = AudioChunk(
            source: .system,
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
    
    func stream(_ stream: SCStream, didStopWithError error: Error) {
        Logger.error("System audio stream stopped with error: \(error)")
        isCapturing = false
        onStreamStopped?()
    }
}

enum CaptureError: Error {
    case noDisplayFound
    case noMicrophoneAccess
    case captureAlreadyRunning
}
