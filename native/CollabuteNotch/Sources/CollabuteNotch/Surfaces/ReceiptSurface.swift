import SwiftUI

/// An order, as a receipt: the product is the hero, a perforation splits it
/// from the sums, and the total is set large. The user pays in their browser.
struct ReceiptSurface: View {
    let receipt: ReceiptData
    let accent: Color
    /// The side inset, so the tear can run edge to edge.
    let inset: CGFloat

    private static let tile: CGFloat = 104

    var body: some View {
        VStack(alignment: .leading, spacing: SurfaceSpace.section) {
            HStack(alignment: .top, spacing: 14) {
                product
                VStack(alignment: .leading, spacing: 3) {
                    Text(receipt.merchant)
                        .font(SurfaceType.eyebrow)
                        .foregroundStyle(Notch.dim)
                        .lineLimit(1)
                    Text(receipt.title)
                        .font(SurfaceType.title)
                        .foregroundStyle(SurfaceColor.ink)
                        .lineLimit(2)
                        .fixedSize(horizontal: false, vertical: true)
                    if let variant = receipt.variant, !variant.isEmpty {
                        Text(variant)
                            .font(SurfaceType.meta)
                            .foregroundStyle(Notch.dim)
                            .lineLimit(1)
                    }
                    Spacer(minLength: 6)
                    if let delivery = receipt.delivery, !delivery.isEmpty {
                        // Only the icon takes the product's colour: red words
                        // here would read as a delivery problem.
                        HStack(spacing: 6) {
                            Image(systemName: "shippingbox.fill")
                                .font(.system(size: 10))
                                .foregroundStyle(accent)
                            Text(delivery)
                                .font(.system(size: 12, weight: .medium))
                                .foregroundStyle(SurfaceColor.body)
                                .lineLimit(1)
                        }
                    }
                }
                .frame(height: Self.tile, alignment: .topLeading)
            }

            Perforation().frame(height: 2).padding(.horizontal, -inset)

            VStack(spacing: 6) {
                ForEach(receipt.lines ?? [], id: \.self) { line in
                    HStack {
                        Text(line.label).foregroundStyle(Notch.dim)
                        Spacer(minLength: 12)
                        Text(line.value).foregroundStyle(SurfaceColor.body).monospacedDigit()
                    }
                    .font(SurfaceType.row)
                }
                HStack(alignment: .lastTextBaseline) {
                    Text(receipt.total.label)
                        .font(SurfaceType.rowStrong)
                        .foregroundStyle(SurfaceColor.body)
                    if let stamp = receipt.stamp, !stamp.isEmpty {
                        Stamp(text: stamp, tint: accent).padding(.leading, 8)
                    }
                    Spacer(minLength: 12)
                    Text(receipt.total.value)
                        .font(SurfaceType.price)
                        .foregroundStyle(SurfaceColor.ink)
                        .monospacedDigit()
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                }
                .padding(.top, 2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Shop photos usually sit on white, so the tile keeps them whole rather
    /// than pretending they're cut out, with the product's colour behind it.
    @ViewBuilder
    private var product: some View {
        let shape = RoundedRectangle(cornerRadius: 16, style: .continuous)
        Group {
            if let path = receipt.imagePath, let image = SurfaceImages.image(path: path) {
                Image(nsImage: image)
                    .resizable()
                    .interpolation(.high)
                    .aspectRatio(contentMode: .fill)
            } else {
                ZStack {
                    SurfaceColor.fill
                    Image(systemName: "bag.fill").font(.system(size: 26)).foregroundStyle(Notch.faint)
                }
            }
        }
        .frame(width: Self.tile, height: Self.tile)
        .clipShape(shape)
    }
}

/// A line of dots, like the tear on a paper receipt.
struct Perforation: View {
    var body: some View {
        GeometryReader { geo in
            Path { path in
                path.move(to: CGPoint(x: 0, y: 1))
                path.addLine(to: CGPoint(x: geo.size.width, y: 1))
            }
            .stroke(Color.white.opacity(0.26), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [0.1, 6]))
        }
    }
}

/// An ink stamp, a little crooked, the way a person would leave it.
struct Stamp: View {
    let text: String
    let tint: Color

    var body: some View {
        Text(text)
            .font(.system(size: 10.5, weight: .bold, design: .rounded))
            .foregroundStyle(tint)
            .padding(.horizontal, 7)
            .frame(height: 19)
            .overlay(RoundedRectangle(cornerRadius: 5, style: .continuous).stroke(tint, lineWidth: 1.2))
            .rotationEffect(.degrees(-4))
    }
}
