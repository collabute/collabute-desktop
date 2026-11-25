import CoreGraphics

/// RGBA8 copy of a frame, read by the tile and highlight finders.
public struct PixelImage {
    public let width: Int
    public let height: Int
    private let bytes: [UInt8]

    public init?(_ image: CGImage) {
        let width = image.width
        let height = image.height
        guard width > 0, height > 0 else { return nil }
        var bytes = [UInt8](repeating: 0, count: width * height * 4)
        let drawn = bytes.withUnsafeMutableBytes { buffer -> Bool in
            guard let context = CGContext(
                data: buffer.baseAddress,
                width: width,
                height: height,
                bitsPerComponent: 8,
                bytesPerRow: width * 4,
                space: CGColorSpace(name: CGColorSpace.sRGB)!,
                bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
            ) else { return false }
            context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
            return true
        }
        guard drawn else { return nil }
        self.width = width
        self.height = height
        self.bytes = bytes
    }

    /// Top-left origin, like the frames ScreenCaptureKit hands over.
    public func color(x: Int, y: Int) -> RGB {
        let index = (y * width + x) * 4
        return RGB(r: bytes[index], g: bytes[index + 1], b: bytes[index + 2])
    }
}

public struct RGB: Equatable, Hashable {
    public let r: UInt8
    public let g: UInt8
    public let b: UInt8

    public init(r: UInt8, g: UInt8, b: UInt8) {
        self.r = r
        self.g = g
        self.b = b
    }

    func isClose(to other: RGB, tolerance: Int) -> Bool {
        abs(Int(r) - Int(other.r)) <= tolerance &&
            abs(Int(g) - Int(other.g)) <= tolerance &&
            abs(Int(b) - Int(other.b)) <= tolerance
    }

    /// Hue in degrees, saturation and value in 0...1.
    var hsv: (hue: Double, saturation: Double, value: Double) {
        let red = Double(r) / 255
        let green = Double(g) / 255
        let blue = Double(b) / 255
        let maximum = max(red, green, blue)
        let minimum = min(red, green, blue)
        let delta = maximum - minimum
        guard delta > 0 else { return (0, 0, maximum) }
        var hue: Double
        if maximum == red {
            hue = 60 * ((green - blue) / delta).truncatingRemainder(dividingBy: 6)
        } else if maximum == green {
            hue = 60 * ((blue - red) / delta + 2)
        } else {
            hue = 60 * ((red - green) / delta + 4)
        }
        if hue < 0 { hue += 360 }
        return (hue, delta / maximum, maximum)
    }
}
