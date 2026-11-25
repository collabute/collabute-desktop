import CoreGraphics

/// Splits a meeting window into its video tiles by cutting along the
/// background-coloured gutters between them (recursive XY cut).
public enum TileSegmenter {
    static let backgroundTolerance = 10
    static let minimumTileWidth = 48
    static let minimumTileHeight = 36

    /// The gutter colour: the most common colour down the left and right edges.
    public static func backgroundColor(of image: PixelImage) -> RGB {
        var counts: [RGB: Int] = [:]
        let top = image.height / 5
        let bottom = image.height * 4 / 5
        let columns = [2, 4, 6, image.width - 3, image.width - 5, image.width - 7]
            .filter { $0 >= 0 && $0 < image.width }
        for x in columns {
            for y in stride(from: top, to: bottom, by: 2) {
                let color = image.color(x: x, y: y)
                let bucket = RGB(r: color.r & 0xF8, g: color.g & 0xF8, b: color.b & 0xF8)
                counts[bucket, default: 0] += 1
            }
        }
        guard let bucket = counts.max(by: { $0.value < $1.value })?.key else {
            return RGB(r: 0, g: 0, b: 0)
        }
        return RGB(r: bucket.r | 0x04, g: bucket.g | 0x04, b: bucket.b | 0x04)
    }

    public static func tiles(in image: PixelImage, background: RGB) -> [CGRect] {
        var found: [CGRect] = []
        cut(
            Region(minX: 0, minY: 0, maxX: image.width, maxY: image.height),
            image: image,
            background: background,
            depth: 0,
            into: &found
        )
        return found
            .filter { rect in
                let aspect = rect.width / rect.height
                return Int(rect.width) >= minimumTileWidth &&
                    Int(rect.height) >= minimumTileHeight &&
                    aspect >= 0.5 && aspect <= 3.2
            }
            .sorted { ($0.minY, $0.minX) < ($1.minY, $1.minX) }
    }

    private struct Region {
        var minX: Int
        var minY: Int
        var maxX: Int
        var maxY: Int
    }

    private static func cut(
        _ region: Region,
        image: PixelImage,
        background: RGB,
        depth: Int,
        into found: inout [CGRect]
    ) {
        guard region.maxX - region.minX >= minimumTileWidth / 2,
              region.maxY - region.minY >= minimumTileHeight / 2 else { return }

        let columns = (region.minX..<region.maxX).map { x in
            isGutter(image: image, background: background, fixed: x, from: region.minY, to: region.maxY, vertical: true)
        }
        let columnRuns = contentRuns(columns, offset: region.minX)
        guard !columnRuns.isEmpty else { return }

        let rows = (region.minY..<region.maxY).map { y in
            isGutter(image: image, background: background, fixed: y, from: columnRuns.first!.lowerBound, to: columnRuns.last!.upperBound, vertical: false)
        }
        let rowRuns = contentRuns(rows, offset: region.minY)
        guard !rowRuns.isEmpty else { return }

        if depth >= 8 || (columnRuns.count == 1 && rowRuns.count == 1) {
            found.append(CGRect(
                x: columnRuns[0].lowerBound,
                y: rowRuns[0].lowerBound,
                width: columnRuns[0].count,
                height: rowRuns[0].count
            ))
            return
        }

        if columnRuns.count > 1 {
            for run in columnRuns {
                cut(Region(minX: run.lowerBound, minY: region.minY, maxX: run.upperBound, maxY: region.maxY),
                    image: image, background: background, depth: depth + 1, into: &found)
            }
        } else {
            for run in rowRuns {
                cut(Region(minX: columnRuns[0].lowerBound, minY: run.lowerBound, maxX: columnRuns[0].upperBound, maxY: run.upperBound),
                    image: image, background: background, depth: depth + 1, into: &found)
            }
        }
    }

    /// A line is gutter when at most 2% of its pixels differ from the background.
    private static func isGutter(
        image: PixelImage,
        background: RGB,
        fixed: Int,
        from start: Int,
        to end: Int,
        vertical: Bool
    ) -> Bool {
        var samples = 0
        var content = 0
        for position in stride(from: start, to: end, by: 2) {
            let color = vertical ? image.color(x: fixed, y: position) : image.color(x: position, y: fixed)
            samples += 1
            if !color.isClose(to: background, tolerance: backgroundTolerance) {
                content += 1
            }
        }
        return samples == 0 || content * 50 <= samples
    }

    private static func contentRuns(_ gutters: [Bool], offset: Int) -> [Range<Int>] {
        var runs: [Range<Int>] = []
        var start: Int?
        for (index, gutter) in gutters.enumerated() {
            if !gutter, start == nil { start = index }
            if gutter, let runStart = start {
                runs.append((runStart + offset)..<(index + offset))
                start = nil
            }
        }
        if let runStart = start {
            runs.append((runStart + offset)..<(gutters.count + offset))
        }
        return runs.filter { $0.count >= 4 }
    }
}
