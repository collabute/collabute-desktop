import CoreGraphics
import Vision

public struct RecognizedText: Equatable {
    public let text: String
    /// Pixel rect in the full frame, top-left origin.
    public let box: CGRect

    public init(text: String, box: CGRect) {
        self.text = text
        self.box = box
    }
}

public protocol TextRecognizing {
    func recognize(_ image: CGImage, in region: CGRect) -> [RecognizedText]
}

/// Vision OCR limited to one region of the frame.
public struct VisionTextRecognizer: TextRecognizing {
    public init() {}

    public func recognize(_ image: CGImage, in region: CGRect) -> [RecognizedText] {
        let bounds = region.integral.intersection(CGRect(x: 0, y: 0, width: image.width, height: image.height))
        guard bounds.width >= 8, bounds.height >= 8, let crop = image.cropping(to: bounds) else { return [] }

        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false
        do {
            try VNImageRequestHandler(cgImage: crop, options: [:]).perform([request])
        } catch {
            return []
        }
        return (request.results ?? []).compactMap { observation in
            guard let candidate = observation.topCandidates(1).first, candidate.confidence >= 0.3 else { return nil }
            let normalized = observation.boundingBox
            let box = CGRect(
                x: bounds.minX + normalized.minX * bounds.width,
                y: bounds.minY + (1 - normalized.maxY) * bounds.height,
                width: normalized.width * bounds.width,
                height: normalized.height * bounds.height
            )
            return RecognizedText(text: candidate.string, box: box)
        }
    }
}
