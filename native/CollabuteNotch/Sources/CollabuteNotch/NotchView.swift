import AppKit
import SwiftUI

/// Black notch silhouette: flat top that flares into the screen edge,
/// rounded bottom corners. Radii animate with the size.
struct NotchShape: Shape {
    var bottomRadius: CGFloat
    var topFlare: CGFloat

    var animatableData: AnimatablePair<CGFloat, CGFloat> {
        get { AnimatablePair(bottomRadius, topFlare) }
        set {
            bottomRadius = newValue.first
            topFlare = newValue.second
        }
    }

    func path(in rect: CGRect) -> Path {
        let f = min(topFlare, rect.width / 4)
        let r = min(bottomRadius, (rect.width - 2 * f) / 2, rect.height - f)
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.minY))
        p.addQuadCurve(
            to: CGPoint(x: rect.minX + f, y: rect.minY + f),
            control: CGPoint(x: rect.minX + f, y: rect.minY)
        )
        p.addLine(to: CGPoint(x: rect.minX + f, y: rect.maxY - r))
        p.addQuadCurve(
            to: CGPoint(x: rect.minX + f + r, y: rect.maxY),
            control: CGPoint(x: rect.minX + f, y: rect.maxY)
        )
        p.addLine(to: CGPoint(x: rect.maxX - f - r, y: rect.maxY))
        p.addQuadCurve(
            to: CGPoint(x: rect.maxX - f, y: rect.maxY - r),
            control: CGPoint(x: rect.maxX - f, y: rect.maxY)
        )
        p.addLine(to: CGPoint(x: rect.maxX - f, y: rect.minY + f))
        p.addQuadCurve(
            to: CGPoint(x: rect.maxX, y: rect.minY),
            control: CGPoint(x: rect.maxX - f, y: rect.minY)
        )
        p.closeSubpath()
        return p
    }
}

struct NotchRootView: View {
    @ObservedObject var model: NotchModel

    private var reduceMotion: Bool {
        NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    }

    private var layout: NotchLayout {
        NotchLayout.make(for: model.state, geometry: model.geometry, runningJobs: model.runningJobs)
    }

    private var shapeAnimation: Animation {
        reduceMotion ? .easeInOut(duration: 0.15) : .spring(response: 0.34, dampingFraction: 0.8)
    }

    var body: some View {
        let l = layout
        ZStack(alignment: .top) {
            NotchShape(bottomRadius: l.bottomRadius, topFlare: NotchLayout.topFlare)
                .fill(Color.black)
                .overlay(
                    // Without a hardware notch the shape sits on app content; a
                    // hairline keeps its edge readable on dark windows.
                    NotchShape(bottomRadius: l.bottomRadius, topFlare: NotchLayout.topFlare)
                        .stroke(Color.white.opacity(model.geometry.isHardware ? 0 : 0.14), lineWidth: 1)
                )
                .frame(width: l.width, height: l.height)
                .shadow(color: .black.opacity(l.height > model.geometry.height ? 0.35 : 0), radius: 14, y: 6)

            NotchContent(model: model, layout: l)
                .frame(width: l.width - 2 * NotchLayout.topFlare, height: l.height, alignment: .top)
                .clipped()
                .id(model.state.kind)
                .transition(.opacity.combined(with: .scale(scale: 0.96, anchor: .top)))
                .animation(reduceMotion ? nil : .easeOut(duration: 0.2).delay(0.06), value: model.state.kind)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .opacity(l.visible ? 1 : 0)
        .animation(shapeAnimation, value: l)
        .environment(\.colorScheme, .dark)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(accessibilityText)
    }

    private var accessibilityText: String {
        let s = model.state
        switch s.kind {
        case .idle: return "Collabute"
        case .dictating: return "Dictating"
        case .finishing: return "Finishing dictation"
        case .agentListening: return "Collabute is listening"
        case .working: return s.status ?? "Working"
        case .speaking, .notice: return [s.title, s.detail].compactMap { $0 }.joined(separator: ". ")
        }
    }
}

/// Everything drawn inside the black shape for the current state.
struct NotchContent: View {
    @ObservedObject var model: NotchModel
    let layout: NotchLayout

    var body: some View {
        let s = model.state
        let g = model.geometry
        VStack(spacing: 0) {
            // Top row: only the ears are visible beside a hardware notch.
            HStack(spacing: 0) {
                ear { leftEar(s) }.padding(.leading, 8)
                Spacer(minLength: g.width)
                ear { rightEar(s) }.padding(.trailing, 8)
            }
            .frame(height: g.height)

            lower(s)
                .padding(.horizontal, 18)
                .frame(maxWidth: .infinity, alignment: .leading)
            Spacer(minLength: 0)
        }
        .foregroundStyle(.white)
    }

    private func ear<C: View>(@ViewBuilder _ content: () -> C) -> some View {
        content()
            .frame(width: max(0, layout.earWidth - NotchLayout.topFlare - 8), height: model.geometry.height)
    }

    @ViewBuilder
    private func leftEar(_ s: NotchState) -> some View {
        switch s.kind {
        case .idle:
            if model.runningJobs > 0 { ProgressRing(progress: model.jobProgress).frame(width: 11, height: 11) }
        case .dictating:
            Waveform(levels: model.levels, style: .plain).frame(width: 34, height: 14)
        case .finishing:
            Waveform(levels: model.levels, style: .plain).frame(width: 34, height: 14).opacity(0.35)
        case .agentListening:
            Orb().frame(width: 16, height: 16)
        case .working:
            Orb().frame(width: 12, height: 12)
        case .speaking:
            Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundStyle(Color.green)
        case .notice:
            Image(systemName: noticeIcon(s.tone))
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(noticeColor(s.tone))
        }
    }

    @ViewBuilder
    private func rightEar(_ s: NotchState) -> some View {
        switch s.kind {
        case .idle:
            if model.runningJobs > 0 {
                Text("\(model.runningJobs)").font(.system(size: 10, weight: .medium)).foregroundStyle(.white.opacity(0.6))
            }
        case .dictating:
            Text("fn").font(.system(size: 10, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.5))
        case .finishing:
            ProgressView().controlSize(.mini).tint(.white)
        case .agentListening:
            Waveform(levels: model.levels, style: .agent).frame(width: 44, height: 14)
        case .speaking:
            Waveform(levels: model.levels, style: .plain).frame(width: 36, height: 12)
        case .working, .notice:
            EmptyView()
        }
    }

    @ViewBuilder
    private func lower(_ s: NotchState) -> some View {
        switch s.kind {
        case .idle:
            EmptyView()
        case .dictating, .finishing:
            if let caption = s.caption, !caption.isEmpty {
                Text(caption)
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(.white.opacity(s.kind == .finishing ? 0.5 : 0.85))
                    .lineLimit(1)
                    .truncationMode(.head)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.top, 5)
            }
        case .agentListening:
            Text(s.transcript?.isEmpty == false ? s.transcript! : "Listening…")
                .font(.system(size: 13, weight: .medium))
                .foregroundStyle(.white.opacity(s.transcript?.isEmpty == false ? 0.92 : 0.45))
                .lineLimit(2)
                .truncationMode(.head)
                .padding(.top, 8)
        case .working:
            Shimmer(text: s.status ?? "Working…").padding(.top, 6)
        case .speaking, .notice:
            VStack(alignment: .leading, spacing: 3) {
                if let title = s.title {
                    Text(title).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                }
                if let detail = s.detail, !detail.isEmpty {
                    Text(detail).font(.system(size: 11)).foregroundStyle(.white.opacity(0.6)).lineLimit(2)
                }
            }
            .padding(.top, 7)
        }
    }

    private func noticeIcon(_ tone: NotchState.Tone?) -> String {
        switch tone {
        case .success: return "checkmark.circle.fill"
        case .error: return "exclamationmark.circle.fill"
        default: return "info.circle.fill"
        }
    }

    private func noticeColor(_ tone: NotchState.Tone?) -> Color {
        switch tone {
        case .success: return .green
        case .error: return Color(red: 1, green: 0.42, blue: 0.42)
        default: return .white.opacity(0.7)
        }
    }
}

struct Waveform: View {
    enum Style { case plain, agent }
    let levels: [CGFloat]
    let style: Style

    var body: some View {
        GeometryReader { geo in
            let count = levels.count
            let gap: CGFloat = 2
            let bar = max(1.5, (geo.size.width - gap * CGFloat(count - 1)) / CGFloat(count))
            HStack(alignment: .center, spacing: gap) {
                ForEach(0..<count, id: \.self) { i in
                    Capsule()
                        .fill(fill)
                        .frame(width: bar, height: max(2, geo.size.height * levels[i]))
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
            .animation(.linear(duration: 0.05), value: levels)
        }
    }

    private var fill: AnyShapeStyle {
        switch style {
        case .plain: return AnyShapeStyle(Color.white)
        case .agent:
            return AnyShapeStyle(LinearGradient(
                colors: [Color(red: 0.61, green: 0.55, blue: 1), Color(red: 0.35, green: 0.82, blue: 1)],
                startPoint: .top, endPoint: .bottom
            ))
        }
    }
}

/// The agent's colour orb: slowly rotating conic gradient with a soft glow.
struct Orb: View {
    var body: some View {
        TimelineView(.animation) { context in
            let angle = context.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 2.4) / 2.4 * 360
            Circle()
                .fill(AngularGradient(
                    colors: [
                        Color(red: 0.61, green: 0.55, blue: 1),
                        Color(red: 0.35, green: 0.82, blue: 1),
                        Color(red: 1, green: 0.61, blue: 0.82),
                        Color(red: 0.61, green: 0.55, blue: 1),
                    ],
                    center: .center
                ))
                .rotationEffect(.degrees(angle))
                .shadow(color: Color(red: 0.55, green: 0.48, blue: 1).opacity(0.8), radius: 5)
        }
    }
}

struct ProgressRing: View {
    let progress: CGFloat

    var body: some View {
        ZStack {
            Circle().stroke(Color.white.opacity(0.18), lineWidth: 2)
            Circle()
                .trim(from: 0, to: max(0.04, progress))
                .stroke(Color(red: 0.35, green: 0.82, blue: 1), style: StrokeStyle(lineWidth: 2, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
    }
}

/// A status line with a light sweeping across it.
struct Shimmer: View {
    let text: String

    var body: some View {
        TimelineView(.animation) { context in
            let t = context.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1.6) / 1.6
            Text(text)
                .font(.system(size: 12, weight: .medium))
                .lineLimit(1)
                .foregroundStyle(.white.opacity(0.45))
                .overlay(
                    LinearGradient(
                        stops: [
                            .init(color: .clear, location: max(0, t - 0.25)),
                            .init(color: .white, location: t),
                            .init(color: .clear, location: min(1, t + 0.25)),
                        ],
                        startPoint: .leading, endPoint: .trailing
                    )
                    .mask(Text(text).font(.system(size: 12, weight: .medium)).lineLimit(1))
                )
        }
    }
}
