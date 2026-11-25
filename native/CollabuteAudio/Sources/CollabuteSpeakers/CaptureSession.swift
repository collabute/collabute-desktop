import CoreMedia
import Foundation
import ImageIO
import ScreenCaptureKit
import SpeakerDetection
import UniformTypeIdentifiers
import VideoToolbox

/// One ScreenCaptureKit stream on one meeting window, about 3 frames a
/// second at most 1280 px wide. Frames are read in memory and dropped; only
/// --dump-frames writes them anywhere. Frame bookkeeping lives on `frameQueue`.
@available(macOS 13.0, *)
final class CaptureSession: NSObject, SCStreamOutput, SCStreamDelegate, @unchecked Sendable {
    static let maximumWidth: CGFloat = 1280
    static let participantScanMs: Int64 = 10_000

    let match: WindowMatch
    private(set) var size: CGSize
    private var stream: SCStream?
    private let analyzer: FrameAnalyzer
    private let dumpDirectory: URL?
    private let frameQueue = DispatchQueue(label: "speakers.frames", qos: .utility)
    private let analysisQueue = DispatchQueue(label: "speakers.analysis", qos: .utility)
    private let onAnalysis: (CaptureSession, FrameAnalysis, Int64) -> Void
    private let onStop: (CaptureSession, Error) -> Void
    private var busy = false
    private var lastParticipantScan: Int64 = 0
    private var lastDump: Int64 = 0

    init(
        window: SCWindow,
        match: WindowMatch,
        selfName: String?,
        dumpDirectory: URL?,
        onAnalysis: @escaping (CaptureSession, FrameAnalysis, Int64) -> Void,
        onStop: @escaping (CaptureSession, Error) -> Void
    ) throws {
        self.match = match
        self.size = window.frame.size
        self.analyzer = FrameAnalyzer(app: match.app, selfName: selfName, recognizer: VisionTextRecognizer())
        self.dumpDirectory = dumpDirectory
        self.onAnalysis = onAnalysis
        self.onStop = onStop
        super.init()

        let stream = SCStream(
            filter: SCContentFilter(desktopIndependentWindow: window),
            configuration: Self.configuration(for: window.frame.size),
            delegate: self
        )
        try stream.addStreamOutput(self, type: .screen, sampleHandlerQueue: frameQueue)
        self.stream = stream
    }

    func start() async throws {
        try await stream?.startCapture()
    }

    func stop() async {
        try? await stream?.stopCapture()
        stream = nil
    }

    func resize(to size: CGSize) {
        self.size = size
        stream?.updateConfiguration(Self.configuration(for: size)) { _ in }
    }

    static func configuration(for size: CGSize) -> SCStreamConfiguration {
        let scale = min(1, maximumWidth / max(size.width, 1))
        let configuration = SCStreamConfiguration()
        configuration.width = max(2, Int(size.width * scale) & ~1)
        configuration.height = max(2, Int(size.height * scale) & ~1)
        configuration.minimumFrameInterval = CMTime(value: 1, timescale: 3)
        configuration.pixelFormat = kCVPixelFormatType_32BGRA
        configuration.showsCursor = false
        configuration.queueDepth = 4
        return configuration
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .screen, !busy, sampleBuffer.isValid, isComplete(sampleBuffer),
              let pixelBuffer = sampleBuffer.imageBuffer else { return }
        var image: CGImage?
        VTCreateCGImageFromCVPixelBuffer(pixelBuffer, options: nil, imageOut: &image)
        guard let image else { return }

        let observedAt = CaptureClock.epochMilliseconds(hostSeconds: sampleBuffer.presentationTimeStamp.seconds)
        let includeParticipants = observedAt - lastParticipantScan >= Self.participantScanMs
        if includeParticipants { lastParticipantScan = observedAt }
        let dump = dumpDirectory != nil && observedAt - lastDump >= 1000
        if dump { lastDump = observedAt }

        busy = true
        analysisQueue.async { [self] in
            if dump, let dumpDirectory {
                writePNG(image, to: dumpDirectory.appendingPathComponent("\(match.app.rawValue)-\(observedAt).png"))
            }
            let analysis = analyzer.analyze(image, at: observedAt, includeParticipants: includeParticipants)
            frameQueue.async { self.busy = false }
            if let analysis {
                onAnalysis(self, analysis, observedAt)
            }
        }
    }

    func stream(_ stream: SCStream, didStopWithError error: Error) {
        onStop(self, error)
    }

    private func isComplete(_ sampleBuffer: CMSampleBuffer) -> Bool {
        guard let attachments = CMSampleBufferGetSampleAttachmentsArray(sampleBuffer, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]],
              let rawStatus = attachments.first?[.status] as? Int,
              let status = SCFrameStatus(rawValue: rawStatus) else { return false }
        return status == .complete
    }

    private func writePNG(_ image: CGImage, to url: URL) {
        guard let destination = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else { return }
        CGImageDestinationAddImage(destination, image, nil)
        CGImageDestinationFinalize(destination)
    }
}
