import CoreGraphics
import CoreText
import Foundation
@testable import SpeakerDetection

/// Synthetic meeting windows drawn in code: tile grids in each app's colours
/// with name labels. They stand in for real screenshots until fixtures from
/// live calls exist, so they prove the geometry and OCR path, not the exact
/// look of today's Zoom, Teams, Meet or Slack.
struct SyntheticWindow {
    enum LabelStyle {
        case chip
        case bare
    }

    struct Style {
        let background: RGB
        let highlight: RGB
        let label: LabelStyle
        let cornerIndicator: Bool

        static let zoom = Style(background: RGB(r: 26, g: 26, b: 26), highlight: RGB(r: 35, g: 217, b: 89), label: .chip, cornerIndicator: false)
        static let teams = Style(background: RGB(r: 31, g: 31, b: 31), highlight: RGB(r: 127, g: 133, b: 245), label: .chip, cornerIndicator: false)
        static let meet = Style(background: RGB(r: 32, g: 33, b: 36), highlight: RGB(r: 138, g: 180, b: 248), label: .bare, cornerIndicator: true)
        static let slack = Style(background: RGB(r: 26, g: 29, b: 33), highlight: RGB(r: 46, g: 182, b: 125), label: .chip, cornerIndicator: false)
    }

    static let size = CGSize(width: 1280, height: 720)
    static let videoFills: [RGB] = [
        RGB(r: 150, g: 110, b: 80), RGB(r: 95, g: 95, b: 112), RGB(r: 170, g: 120, b: 60),
        RGB(r: 100, g: 118, b: 128), RGB(r: 130, g: 90, b: 90), RGB(r: 112, g: 112, b: 112),
    ]

    /// A gallery of names in rows of `columns`, with a toolbar under it.
    /// Returns the image and each tile's rect (top-left origin).
    static func gallery(
        _ names: [String],
        columns: Int,
        style: Style,
        speaking: Set<Int> = [],
        borders: Bool = true,
        indicators: Bool = false
    ) -> (image: CGImage, tiles: [CGRect]) {
        let rows = Int((Double(names.count) / Double(columns)).rounded(.up))
        let gutter: CGFloat = 8
        let area = CGRect(x: 16, y: 44, width: size.width - 32, height: size.height - 44 - 80)
        var tileWidth = (area.width - gutter * CGFloat(columns - 1)) / CGFloat(columns)
        var tileHeight = tileWidth * 9 / 16
        let maximumHeight = (area.height - gutter * CGFloat(rows - 1)) / CGFloat(rows)
        if tileHeight > maximumHeight {
            tileHeight = maximumHeight
            tileWidth = tileHeight * 16 / 9
        }
        let gridWidth = tileWidth * CGFloat(columns) + gutter * CGFloat(columns - 1)
        let gridHeight = tileHeight * CGFloat(rows) + gutter * CGFloat(rows - 1)
        let origin = CGPoint(x: area.midX - gridWidth / 2, y: area.midY - gridHeight / 2)

        let tiles = names.indices.map { index -> CGRect in
            CGRect(
                x: (origin.x + CGFloat(index % columns) * (tileWidth + gutter)).rounded(),
                y: (origin.y + CGFloat(index / columns) * (tileHeight + gutter)).rounded(),
                width: tileWidth.rounded(),
                height: tileHeight.rounded()
            )
        }
        let image = draw(style: style) { context in
            for (index, tile) in tiles.enumerated() {
                drawTile(tile, name: names[index], fill: videoFills[index % videoFills.count], style: style, in: context)
                if speaking.contains(index) {
                    if borders { drawBorder(tile, color: style.highlight, in: context) }
                    if indicators { drawIndicator(tile, color: style.highlight, in: context) }
                }
            }
        }
        return (image, tiles)
    }

    /// Zoom's speaker view: a strip of thumbnails over one large tile.
    static func speakerView(speaker: String, thumbnails: [String]) -> (image: CGImage, main: CGRect) {
        let thumbWidth: CGFloat = 160, thumbHeight: CGFloat = 90, gutter: CGFloat = 8
        let stripWidth = thumbWidth * CGFloat(thumbnails.count) + gutter * CGFloat(thumbnails.count - 1)
        let main = CGRect(x: 120, y: 44 + thumbHeight + 12, width: 1040, height: 720 - 44 - thumbHeight - 12 - 88)
        let image = draw(style: .zoom) { context in
            for (index, name) in thumbnails.enumerated() {
                let tile = CGRect(x: (size.width - stripWidth) / 2 + CGFloat(index) * (thumbWidth + gutter), y: 44, width: thumbWidth, height: thumbHeight)
                drawTile(tile, name: name, fill: videoFills[(index + 1) % videoFills.count], style: .zoom, in: context)
            }
            drawTile(main, name: speaker, fill: videoFills[0], style: .zoom, in: context)
        }
        return (image, main)
    }

    private static func draw(style: Style, _ body: (CGContext) -> Void) -> CGImage {
        let context = CGContext(
            data: nil,
            width: Int(size.width),
            height: Int(size.height),
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: CGColorSpace(name: CGColorSpace.sRGB)!,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        )!
        context.translateBy(x: 0, y: size.height)
        context.scaleBy(x: 1, y: -1)
        context.setFillColor(color(style.background))
        context.fill(CGRect(origin: .zero, size: size))
        context.setFillColor(CGColor(srgbRed: 0.85, green: 0.85, blue: 0.86, alpha: 1))
        context.fill(CGRect(x: 0, y: 0, width: size.width, height: 28))
        context.setFillColor(CGColor(srgbRed: 0.08, green: 0.08, blue: 0.09, alpha: 1))
        context.fill(CGRect(x: 0, y: size.height - 64, width: size.width, height: 64))
        drawText("Mute   Stop Video   Participants   Share   Record   End", at: CGPoint(x: 380, y: size.height - 26), size: 14, in: context)
        body(context)
        return context.makeImage()!
    }

    private static func drawTile(_ tile: CGRect, name: String, fill: RGB, style: Style, in context: CGContext) {
        context.setFillColor(color(fill))
        context.fill(tile)
        context.setFillColor(CGColor(srgbRed: 0.86, green: 0.7, blue: 0.58, alpha: 1))
        let head = min(tile.width, tile.height) * 0.4
        context.fillEllipse(in: CGRect(x: tile.midX - head / 2, y: tile.midY - head * 0.7, width: head, height: head))

        let fontSize = max(11, min(15, tile.height / 14))
        let line = textLine(name, size: fontSize)
        let textWidth = CTLineGetTypographicBounds(line, nil, nil, nil)
        let baseline = CGPoint(x: tile.minX + 14, y: tile.maxY - 12)
        if style.label == .chip {
            context.setFillColor(CGColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.65))
            context.fill(CGRect(x: tile.minX + 8, y: baseline.y - fontSize - 4, width: textWidth + 12, height: fontSize + 10))
        }
        drawText(name, at: baseline, size: fontSize, in: context)
    }

    private static func drawBorder(_ tile: CGRect, color highlight: RGB, in context: CGContext) {
        context.setStrokeColor(color(highlight))
        context.setLineWidth(4)
        context.stroke(tile.insetBy(dx: 2, dy: 2))
    }

    private static func drawIndicator(_ tile: CGRect, color highlight: RGB, in context: CGContext) {
        context.setFillColor(color(highlight))
        context.fillEllipse(in: CGRect(x: tile.maxX - 36, y: tile.minY + 10, width: 26, height: 26))
    }

    private static func drawText(_ text: String, at baseline: CGPoint, size: CGFloat, in context: CGContext) {
        context.saveGState()
        context.textMatrix = CGAffineTransform(scaleX: 1, y: -1)
        context.textPosition = baseline
        CTLineDraw(textLine(text, size: size), context)
        context.restoreGState()
    }

    private static func textLine(_ text: String, size: CGFloat) -> CTLine {
        let font = CTFontCreateWithName("Helvetica Neue" as CFString, size, nil)
        let attributes: [NSAttributedString.Key: Any] = [
            NSAttributedString.Key(kCTFontAttributeName as String): font,
            NSAttributedString.Key(kCTForegroundColorAttributeName as String): CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1),
        ]
        return CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: attributes))
    }

    private static func color(_ rgb: RGB) -> CGColor {
        CGColor(srgbRed: CGFloat(rgb.r) / 255, green: CGFloat(rgb.g) / 255, blue: CGFloat(rgb.b) / 255, alpha: 1)
    }
}

/// Counts OCR calls and can be told to read nothing.
final class CountingRecognizer: TextRecognizing {
    private let inner: TextRecognizing
    private(set) var calls = 0

    init(_ inner: TextRecognizing) {
        self.inner = inner
    }

    func recognize(_ image: CGImage, in region: CGRect) -> [RecognizedText] {
        calls += 1
        return inner.recognize(image, in: region)
    }
}

struct BlindRecognizer: TextRecognizing {
    func recognize(_ image: CGImage, in region: CGRect) -> [RecognizedText] { [] }
}

/// Reads the same text at the bottom-left of every region it is asked about.
final class ScriptedRecognizer: TextRecognizing {
    var text: String

    init(text: String) {
        self.text = text
    }

    func recognize(_ image: CGImage, in region: CGRect) -> [RecognizedText] {
        [RecognizedText(text: text, box: CGRect(x: region.minX + 4, y: region.maxY - 20, width: 80, height: 14))]
    }
}
