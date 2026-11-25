import CoreGraphics

public struct FrameAnalysis: Equatable {
    /// Names highlighted as speaking; nil when a tile is lit but its name could not be read.
    public let speakers: [String]?
    public let confidence: Double
    /// Every name on screen; nil unless the caller asked for participants.
    public let participants: [String]?
    public let selfName: String?
}

/// Reads one frame of a meeting window: which tiles are lit as speaking and
/// whose names they carry. Names are cached by tile position and the look of
/// its label, so a steady layout is not OCR'd on every frame but a tile that
/// changes hands is read again. Speaking names are snapped to the last
/// roster read so OCR variants of one name don't split.
public final class FrameAnalyzer {
    static let borderThreshold = 0.55
    static let cornerThreshold = 0.15
    static let labelCacheLifetimeMs: Int64 = 10_000

    private let profile: HighlightProfile?
    private let selfNameHint: String?
    private let recognizer: TextRecognizing
    private var labelCache: [TileKey: (label: TileLabel?, readAt: Int64)] = [:]
    private var roster: [String] = []

    public init(app: MeetingApp, selfName: String?, recognizer: TextRecognizing) {
        profile = HighlightProfile.forApp(app)
        selfNameHint = selfName.flatMap(ParticipantName.sanitize)
        self.recognizer = recognizer
    }

    public func analyze(_ image: CGImage, at time: Int64, includeParticipants: Bool) -> FrameAnalysis? {
        guard let pixels = PixelImage(image) else { return nil }
        labelCache = labelCache.filter { time - $0.value.readAt < Self.labelCacheLifetimeMs }

        let tiles = TileSegmenter.tiles(in: pixels, background: TileSegmenter.backgroundColor(of: pixels))
        let lit = speakingTiles(tiles, in: pixels)

        var participants: [String]?
        var selfName: String?
        if includeParticipants {
            let labels = tiles.compactMap { label(for: $0, in: image, pixels: pixels, at: time) }
            roster = Array(Set(labels.map(\.name))).sorted()
            participants = roster
            selfName = labels.first(where: \.isSelf)?.name
                ?? selfNameHint.flatMap { hint in labels.first { ParticipantName.matches($0.name, hint) }?.name }
        }

        var speakers: [String] = []
        var confidence = 0.0
        for (tile, tileConfidence) in lit {
            guard let label = label(for: tile, in: image, pixels: pixels, at: time) else { continue }
            let name = ParticipantName.snap(label.name, to: roster)
            if !speakers.contains(name) { speakers.append(name) }
            confidence = max(confidence, tileConfidence)
        }

        return FrameAnalysis(
            speakers: !lit.isEmpty && speakers.isEmpty ? nil : speakers.sorted(),
            confidence: speakers.isEmpty ? 1 : confidence,
            participants: participants,
            selfName: selfName
        )
    }

    func speakingTiles(_ tiles: [CGRect], in pixels: PixelImage) -> [(CGRect, Double)] {
        guard let profile else { return [] }
        let lit = tiles.compactMap { tile -> (CGRect, Double)? in
            let border = profile.borderCoverage(of: tile, in: pixels)
            if border >= Self.borderThreshold { return (tile, min(1, 0.5 + border / 2)) }
            if profile.cornerIndicatorCoverage(of: tile, in: pixels) >= Self.cornerThreshold { return (tile, 0.6) }
            return nil
        }
        guard lit.isEmpty, profile.largeTileIsSpeaker,
              let largest = tiles.max(by: { $0.width * $0.height < $1.width * $1.height }),
              largest.width * largest.height >= 0.45 * Double(pixels.width * pixels.height)
        else { return lit }
        return [(largest, 0.5)]
    }

    private func label(for tile: CGRect, in image: CGImage, pixels: PixelImage, at time: Int64) -> TileLabel? {
        let key = TileKey(tile, signature: Self.textSignature(of: LabelPicker.labelRegion(of: tile), in: pixels))
        if let cached = labelCache[key] { return cached.label }
        let label = LabelPicker.pick(recognizer.recognize(image, in: LabelPicker.labelRegion(of: tile)), in: tile)
            ?? LabelPicker.pick(recognizer.recognize(image, in: tile), in: tile)
        labelCache[key] = (label, time)
        return label
    }

    /// Coarse map of where bright text sits in a region: 16 x 3 cells, each the
    /// share of near-white pixels in two bits. Video motion behind a label
    /// barely moves it; a different name does.
    static func textSignature(of region: CGRect, in pixels: PixelImage) -> [UInt8] {
        let columns = 16, rows = 3
        let cellWidth = max(1, Int(region.width) / columns)
        let cellHeight = max(1, Int(region.height) / rows)
        var signature: [UInt8] = []
        for row in 0..<rows {
            for column in 0..<columns {
                let originX = Int(region.minX) + column * cellWidth
                let originY = Int(region.minY) + row * cellHeight
                var samples = 0
                var bright = 0
                for y in stride(from: originY, to: min(originY + cellHeight, pixels.height), by: 2) {
                    for x in stride(from: originX, to: min(originX + cellWidth, pixels.width), by: 2) {
                        let color = pixels.color(x: x, y: y)
                        samples += 1
                        if color.r > 200 && color.g > 200 && color.b > 200 { bright += 1 }
                    }
                }
                signature.append(samples == 0 ? 0 : UInt8(min(3, bright * 8 / samples)))
            }
        }
        return signature
    }
}

private struct TileKey: Hashable {
    let x: Int, y: Int, width: Int, height: Int
    let signature: [UInt8]

    init(_ rect: CGRect, signature: [UInt8]) {
        x = Int(rect.minX) / 8
        y = Int(rect.minY) / 8
        width = Int(rect.width) / 8
        height = Int(rect.height) / 8
        self.signature = signature
    }
}
