import SwiftUI

/// A money report: one huge number, how it moved, the shape of the period,
/// and where it came from.
struct LedgerSurface: View {
    let ledger: LedgerData
    let accent: Color
    /// Set when the surface says whether this change is good news.
    let meaning: Color?

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 2) {
                Text(ledger.title)
                    .font(SurfaceType.eyebrow)
                    .foregroundStyle(Notch.dim)
                    .lineLimit(1)
                HStack(alignment: .firstTextBaseline, spacing: 12) {
                    HeroAmount(text: ledger.total)
                    Spacer(minLength: 0)
                    if let delta = ledger.delta { DeltaMark(delta: delta, meaning: meaning) }
                }
            }
            if let series = ledger.series, series.count > 1 {
                SeriesBars(series: series, accent: accent)
            }
            if let parts = ledger.breakdown, !parts.isEmpty {
                VStack(spacing: 10) {
                    ForEach(parts, id: \.self) { BreakdownRow(part: $0, accent: accent) }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// A large amount, with the cents set smaller so the eye lands on the whole.
struct HeroAmount: View {
    let text: String

    /// "$12,480.52" splits into "$12,480" and ".52".
    static func split(_ text: String) -> (whole: String, cents: String) {
        guard text.count > 3 else { return (text, "") }
        let tail = text.suffix(3)
        let separator = tail.first
        guard separator == "." || separator == ",", tail.dropFirst().allSatisfy(\.isNumber) else { return (text, "") }
        return (String(text.dropLast(3)), String(tail))
    }

    var body: some View {
        let parts = Self.split(text)
        HStack(alignment: .firstTextBaseline, spacing: 1) {
            Text(parts.whole).font(SurfaceType.hero).foregroundStyle(SurfaceColor.ink)
            if !parts.cents.isEmpty {
                Text(parts.cents).font(SurfaceType.heroCents).foregroundStyle(Notch.dim)
            }
        }
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.5)
        .environment(\.layoutDirection, .leftToRight)
    }
}

struct DeltaMark: View {
    let delta: LedgerData.Delta
    /// Down isn't always bad: less ad spend is good news.
    let meaning: Color?

    private var tint: Color {
        if let meaning { return meaning }
        switch delta.direction {
        case .up: return SurfaceColor.positive
        case .down: return SurfaceColor.negative
        case .flat: return Notch.dim
        }
    }

    private var symbol: String {
        switch delta.direction {
        case .up: return "arrow.up.right"
        case .down: return "arrow.down.right"
        case .flat: return "arrow.right"
        }
    }

    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: symbol).font(.system(size: 9.5, weight: .bold))
            Text(delta.label).font(.system(size: 12, weight: .medium)).monospacedDigit().lineLimit(1)
        }
        .foregroundStyle(tint)
    }
}

/// The period at a glance. The best day stands out; the rest stay quiet.
/// Drawn by hand rather than with Swift Charts: the bars need to grow in on
/// their own beat, and Charts doesn't appear in `--snapshot` renders.
struct SeriesBars: View {
    let series: [LedgerData.Point]
    let accent: Color

    private static let height: CGFloat = 86
    /// A long month packs tight; a short week gets room to breathe.
    private var gap: CGFloat { series.count > 14 ? 3 : 10 }
    /// A label this close to the ends would touch theirs.
    private static let labelClearance: CGFloat = 56

    private var peak: Int? {
        series.indices.max { series[$0].value < series[$1].value }
    }

    var body: some View {
        let top = max(series.map(\.value).max() ?? 1, 0.01)
        VStack(spacing: 8) {
            HStack(alignment: .bottom, spacing: gap) {
                ForEach(series.indices, id: \.self) { index in
                    RoundedRectangle(cornerRadius: 2, style: .continuous)
                        .fill(index == peak ? accent : accent.opacity(0.3))
                        .frame(height: max(3, Self.height * CGFloat(series[index].value / top)))
                }
            }
            .frame(height: Self.height, alignment: .bottom)
            GeometryReader { geo in
                ZStack(alignment: .topLeading) {
                    Text(series.first?.label ?? "").frame(maxWidth: .infinity, alignment: .leading)
                    Text(series.last?.label ?? "").frame(maxWidth: .infinity, alignment: .trailing)
                    if let peak, let x = peakCentre(peak, width: geo.size.width) {
                        Text(series[peak].label)
                            .foregroundStyle(accent)
                            .fixedSize()
                            .position(x: x, y: 6)
                    }
                }
            }
            .frame(height: 13)
            .font(.system(size: 10.5))
            .foregroundStyle(Notch.faint)
            .monospacedDigit()
        }
    }

    /// Under the peak's own bar, unless that would run into the end labels.
    private func peakCentre(_ index: Int, width: CGFloat) -> CGFloat? {
        let slot = width / CGFloat(series.count)
        let x = slot * (CGFloat(index) + 0.5)
        return x > Self.labelClearance && x < width - Self.labelClearance ? x : nil
    }
}

struct BreakdownRow: View {
    let part: LedgerData.Part
    let accent: Color

    var body: some View {
        VStack(spacing: 5) {
            HStack {
                Text(part.label).foregroundStyle(SurfaceColor.body).lineLimit(1)
                Spacer(minLength: 12)
                Text(part.value).foregroundStyle(SurfaceColor.ink).monospacedDigit()
            }
            .font(SurfaceType.rowStrong)
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(SurfaceColor.hairline)
                    Capsule()
                        .fill(accent.opacity(0.75))
                        .frame(width: max(3, geo.size.width * min(1, max(0, part.share))))
                }
            }
            .frame(height: 3)
        }
    }
}
