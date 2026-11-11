import AppKit
import SwiftUI

/// The surface type scale. Templates pick from this list and nothing else.
enum SurfaceType {
    static let eyebrow = Font.system(size: 11.5, weight: .medium)
    static let title = Font.system(size: 16, weight: .semibold)
    /// New York: an email reads like a letter, not a form.
    static let letter = Font.system(size: 14.5, design: .serif)
    static let row = Font.system(size: 12.5)
    static let rowStrong = Font.system(size: 12.5, weight: .medium)
    static let meta = Font.system(size: 11.5)
    static let price = Font.system(size: 30, weight: .regular, design: .serif)
    static let hero = Font.system(size: 52, weight: .regular, design: .serif)
    static let heroCents = Font.system(size: 26, weight: .regular, design: .serif)
}

/// Spacing, on the notch's 8pt grid.
enum SurfaceSpace {
    /// Between the parts of a template.
    static let section: CGFloat = 14
    /// Between lines that belong together.
    static let tight: CGFloat = 4
    /// Under the top row, before the template starts.
    static let top: CGFloat = 6
    static let bottom: CGFloat = 16
    /// The most a surface's body may take before it scrolls.
    static let sheetBody: CGFloat = 520
    static let cardBody: CGFloat = 340
}

/// The surface colours, all derived from the notch's own palette.
@MainActor
enum SurfaceColor {
    static let ink = Color.white.opacity(0.94)
    static let body = Color.white.opacity(0.8)
    static let hairline = Color.white.opacity(0.1)
    static let fill = Color.white.opacity(0.08)
    static let positive = Color(red: 0.36, green: 0.9, blue: 0.62)
    static let negative = Color(red: 1, green: 0.48, blue: 0.45)
    static let warning = Color(red: 1, green: 0.72, blue: 0.25)

    /// What the surface tints itself with.
    static func accent(of surface: FlowSurface) -> Color {
        switch surface.accent {
        case .positive: return positive
        case .negative: return negative
        case .auto, .brand:
            if case .receipt(let receipt) = surface.content,
               let path = receipt.imagePath,
               let colour = SurfaceImages.accent(path: path) {
                return colour
            }
            return Notch.cyan
        }
    }

    /// The colour the surface's own content brings, if it brings one. Only
    /// this may tint the notch: a glow with no source is decoration.
    static func contentTint(of surface: FlowSurface) -> Color? {
        guard case .receipt(let receipt) = surface.content, let path = receipt.imagePath else { return nil }
        return SurfaceImages.accent(path: path)
    }

    /// A steady tint for someone's initial, from their address.
    static func person(_ seed: String) -> Color {
        let palette = [Notch.violet, Notch.cyan, Notch.pink, positive, warning]
        let sum = seed.unicodeScalars.reduce(0) { ($0 &* 31 &+ Int($1.value)) & 0xFFFF }
        return palette[sum % palette.count]
    }
}

/// Images for surfaces, from local files only.
@MainActor
enum SurfaceImages {
    /// Results are kept, misses too, so a redraw never touches the disk.
    /// Paths are content-addressed by Electron, so a path never changes image.
    private static var images: [String: NSImage?] = [:]
    private static var accents: [String: Color?] = [:]
    private static let limit = 32

    static func image(path: String) -> NSImage? {
        if let cached = images[path] { return cached }
        if images.count >= limit { images.removeAll() }
        let image = NSImage(contentsOfFile: path)
        images[path] = image
        return image
    }

    /// The image's own colour, so a red bottle tints its receipt red.
    static func accent(path: String) -> Color? {
        if let cached = accents[path] { return cached }
        if accents.count >= limit { accents.removeAll() }
        let colour = image(path: path).flatMap(dominantColour).map { Color(red: $0.0, green: $0.1, blue: $0.2) }
        accents[path] = colour
        return colour
    }

    /// The most common strong colour, skipping white backgrounds, greys and
    /// black. Nil for a colourless image. Lifted so it stays readable on black.
    static func dominantColour(of image: NSImage) -> (Double, Double, Double)? {
        let side = 32
        guard let rep = NSBitmapImageRep(
            bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
            colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
        ) else { return nil }
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        image.draw(in: NSRect(x: 0, y: 0, width: side, height: side))
        NSGraphicsContext.restoreGraphicsState()

        var buckets = [Int: (weight: Double, r: Double, g: Double, b: Double)]()
        for y in 0..<side {
            for x in 0..<side {
                guard let c = rep.colorAt(x: x, y: y)?.usingColorSpace(.deviceRGB), c.alphaComponent > 0.5 else { continue }
                let saturation = c.saturationComponent
                let brightness = c.brightnessComponent
                guard saturation > 0.28, brightness > 0.2 else { continue }
                let key = Int(c.hueComponent * 12)
                var bucket = buckets[key] ?? (0, 0, 0, 0)
                let weight = saturation * brightness
                bucket.weight += weight
                bucket.r += c.redComponent * weight
                bucket.g += c.greenComponent * weight
                bucket.b += c.blueComponent * weight
                buckets[key] = bucket
            }
        }
        guard let best = buckets.values.max(by: { $0.weight < $1.weight }), best.weight > 0.5 else { return nil }
        let colour = NSColor(
            deviceRed: best.r / best.weight, green: best.g / best.weight, blue: best.b / best.weight, alpha: 1
        )
        let lifted = NSColor(
            deviceHue: colour.hueComponent,
            saturation: min(colour.saturationComponent, 0.78),
            brightness: max(colour.brightnessComponent, 0.92),
            alpha: 1
        )
        // Spelled out: older Swift (the release runners) won't convert a
        // tuple of CGFloat to a tuple of Double.
        return (Double(lifted.redComponent), Double(lifted.greenComponent), Double(lifted.blueComponent))
    }
}

/// Its child at its natural height, up to `maxHeight`. Unlike
/// `.frame(maxHeight:)`, it never grows past what the child needs.
struct CappedHeight: Layout {
    var maxHeight: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        guard let child = subviews.first else { return .zero }
        // Offered exactly the cap, so a ViewThatFits inside can choose by it.
        let size = child.sizeThatFits(ProposedViewSize(width: proposal.width, height: maxHeight))
        return CGSize(width: proposal.width ?? size.width, height: min(size.height, maxHeight))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(
            at: bounds.origin,
            proposal: ProposedViewSize(width: bounds.width, height: maxHeight)
        )
    }
}

/// Lays chips out in rows, wrapping when a row is full.
struct FlowRows: Layout {
    var spacing: CGFloat = 6

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? .infinity
        let rows = arrange(subviews, width: width)
        let height = rows.last.map { $0.y + $0.height } ?? 0
        let used = rows.map(\.width).max() ?? 0
        return CGSize(width: width.isFinite ? width : used, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for row in arrange(subviews, width: bounds.width) {
            var x = bounds.minX
            for index in row.items {
                let size = fitted(subviews[index], width: bounds.width)
                subviews[index].place(
                    at: CGPoint(x: x, y: bounds.minY + row.y),
                    proposal: ProposedViewSize(width: size.width, height: size.height)
                )
                x += size.width + spacing
            }
        }
    }

    private struct Row {
        var items: [Int] = []
        var y: CGFloat
        var width: CGFloat = 0
        var height: CGFloat = 0
    }

    /// A chip at its natural width, or wrapped to the row when it's too wide.
    private func fitted(_ subview: LayoutSubview, width: CGFloat) -> CGSize {
        let natural = subview.sizeThatFits(.unspecified)
        guard natural.width > width else { return natural }
        return subview.sizeThatFits(ProposedViewSize(width: width, height: nil))
    }

    private func arrange(_ subviews: Subviews, width: CGFloat) -> [Row] {
        var rows: [Row] = []
        var row = Row(y: 0)
        for index in subviews.indices {
            let size = fitted(subviews[index], width: width)
            let next = row.width + (row.items.isEmpty ? 0 : spacing) + size.width
            if next > width, !row.items.isEmpty {
                let y = row.y + row.height + spacing
                rows.append(row)
                row = Row(y: y)
            }
            row.width += (row.items.isEmpty ? 0 : spacing) + size.width
            row.height = max(row.height, size.height)
            row.items.append(index)
        }
        if !row.items.isEmpty { rows.append(row) }
        return rows
    }
}
