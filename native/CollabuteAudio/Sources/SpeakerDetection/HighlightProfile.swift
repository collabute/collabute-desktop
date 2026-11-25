import CoreGraphics

/// The colour an app paints around the tile of whoever is speaking.
public struct HighlightProfile {
    let hues: ClosedRange<Double>
    let minimumSaturation: Double
    let minimumValue: Double
    /// Meet also lights a round audio indicator in the tile's top-right corner.
    let hasCornerIndicator: Bool
    /// Zoom's speaker view shows whoever talks in one large tile without a border.
    let largeTileIsSpeaker: Bool

    public static func forApp(_ app: MeetingApp) -> HighlightProfile? {
        switch app {
        case .zoom:
            return HighlightProfile(hues: 95...155, minimumSaturation: 0.5, minimumValue: 0.5, hasCornerIndicator: false, largeTileIsSpeaker: true)
        case .webex:
            return HighlightProfile(hues: 95...160, minimumSaturation: 0.5, minimumValue: 0.45, hasCornerIndicator: false, largeTileIsSpeaker: false)
        case .slack:
            return HighlightProfile(hues: 135...172, minimumSaturation: 0.45, minimumValue: 0.45, hasCornerIndicator: false, largeTileIsSpeaker: false)
        case .teams:
            return HighlightProfile(hues: 225...258, minimumSaturation: 0.3, minimumValue: 0.5, hasCornerIndicator: false, largeTileIsSpeaker: false)
        case .meet:
            return HighlightProfile(hues: 205...230, minimumSaturation: 0.35, minimumValue: 0.6, hasCornerIndicator: true, largeTileIsSpeaker: false)
        case .other:
            return nil
        }
    }

    func matches(_ color: RGB) -> Bool {
        let hsv = color.hsv
        return hues.contains(hsv.hue) && hsv.saturation >= minimumSaturation && hsv.value >= minimumValue
    }

    /// Share of the tile's outline painted in the highlight colour, 0...1.
    /// A point on the outline counts when any pixel across the border band
    /// (just inside the tile edge to just outside it) has the colour.
    public func borderCoverage(of tile: CGRect, in image: PixelImage) -> Double {
        let minX = Int(tile.minX), maxX = Int(tile.maxX) - 1
        let minY = Int(tile.minY), maxY = Int(tile.maxY) - 1
        let band = max(3, min(8, Int(min(tile.width, tile.height) * 0.04)))
        var points = 0
        var lit = 0

        func check(_ coordinates: [(Int, Int)]) {
            points += 1
            if coordinates.contains(where: { x, y in
                x >= 0 && y >= 0 && x < image.width && y < image.height && matches(image.color(x: x, y: y))
            }) {
                lit += 1
            }
        }

        for x in stride(from: minX, through: maxX, by: 2) {
            check((-3..<band).map { (x, minY + $0) })
            check((-3..<band).map { (x, maxY - $0) })
        }
        for y in stride(from: minY, through: maxY, by: 2) {
            check((-3..<band).map { (minX + $0, y) })
            check((-3..<band).map { (maxX - $0, y) })
        }
        return points == 0 ? 0 : Double(lit) / Double(points)
    }

    /// Share of the tile's top-right corner square filled with the highlight
    /// colour. The indicator keeps its size (about 26 px in a <= 1280 px frame)
    /// whatever the tile size, so the square does too.
    public func cornerIndicatorCoverage(of tile: CGRect, in image: PixelImage) -> Double {
        guard hasCornerIndicator else { return 0 }
        let side = min(48, Int(min(tile.width, tile.height) * 0.3))
        guard side >= 6 else { return 0 }
        let originX = Int(tile.maxX) - side - 2
        let originY = Int(tile.minY) + 2
        var samples = 0
        var lit = 0
        for y in stride(from: originY, to: originY + side, by: 2) {
            for x in stride(from: originX, to: originX + side, by: 2) where x >= 0 && y >= 0 && x < image.width && y < image.height {
                samples += 1
                if matches(image.color(x: x, y: y)) { lit += 1 }
            }
        }
        return samples == 0 ? 0 : Double(lit) / Double(samples)
    }
}
