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
        NotchLayout.make(
            for: model.state,
            geometry: model.geometry,
            runningJobs: model.runningJobs + model.unseenResults,
            tray: model.showsTray
        )
    }

    var body: some View {
        let l = layout
        let shape = NotchShape(bottomRadius: l.bottomRadius, topFlare: NotchLayout.topFlare)
        NotchContent(model: model, layout: l)
            .frame(width: l.width - 2 * NotchLayout.topFlare, alignment: .top)
            .frame(minHeight: model.geometry.height, alignment: .top)
            .padding(.horizontal, NotchLayout.topFlare)
            .background(
                shape
                    .fill(Color.black)
                    .overlay(
                        // Without a hardware notch the shape sits on app content; a
                        // hairline keeps its edge readable on dark windows.
                        shape.stroke(Color.white.opacity(model.geometry.isHardware ? 0 : 0.14), lineWidth: 1)
                    )
                    .shadow(color: .black.opacity(l.hasBody ? 0.35 : 0), radius: 14, y: 6)
            )
            .clipShape(shape)
            .background(
                // Where the shape is on screen, so clicks outside it fall through.
                GeometryReader { geo in
                    Color.clear.preference(key: ShapeFrameKey.self, value: geo.frame(in: .global))
                }
            )
            .onPreferenceChange(ShapeFrameKey.self) { frame in
                MainActor.assumeIsolated { model.shapeFrame = frame }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .opacity(l.visible ? 1 : 0)
            .environment(\.colorScheme, .dark)
            .accessibilityElement(children: .contain)
            .accessibilityLabel(accessibilityText)
    }

    private var accessibilityText: String {
        let s = model.state
        switch s.kind {
        case .idle: return "Collabute"
        case .dictating: return "Dictating"
        case .finishing: return "Finishing dictation"
        case .agentListening: return "Flow is listening"
        case .working: return s.status ?? "Working"
        case .speaking, .notice: return [s.title, s.detail].compactMap { $0 }.joined(separator: ". ")
        }
    }
}

private struct ShapeFrameKey: PreferenceKey {
    static let defaultValue: CGRect = .zero
    static func reduce(value: inout CGRect, nextValue: () -> CGRect) { value = nextValue() }
}

/// Type scale and colours shared by every state.
private enum Notch {
    static let primary = Font.system(size: 13, weight: .semibold)
    static let body = Font.system(size: 13, weight: .medium)
    static let secondary = Font.system(size: 11.5)
    static let caption = Font.system(size: 12, weight: .medium)
    static let dim = Color.white.opacity(0.55)
    static let agentViolet = Color(red: 0.61, green: 0.55, blue: 1)
    static let agentCyan = Color(red: 0.35, green: 0.82, blue: 1)
    /// Gap between the top row and the first line below it.
    static let bodyTop: CGFloat = 2
    static let bodyBottom: CGFloat = 14
}

/// Everything drawn inside the black shape for the current state.
struct NotchContent: View {
    @ObservedObject var model: NotchModel
    let layout: NotchLayout

    var body: some View {
        let s = model.state
        let g = model.geometry
        VStack(alignment: .leading, spacing: 0) {
            // Top row: only the ears are visible beside a hardware notch.
            HStack(spacing: 0) {
                leftEar(s)
                    .frame(width: earSlot, alignment: .leading)
                Spacer(minLength: g.width)
                rightEar(s)
                    .frame(width: earSlot, alignment: .trailing)
            }
            .padding(.horizontal, layout.inset - NotchLayout.topFlare)
            .frame(height: g.height)

            if layout.hasBody {
                lower(s)
                    .padding(.horizontal, layout.inset - NotchLayout.topFlare)
                    .padding(.top, Notch.bodyTop)
                    .padding(.bottom, Notch.bodyBottom)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .transition(.opacity)
            }
        }
        .foregroundStyle(.white)
        .id(s.kind)
        .transition(.opacity)
    }

    private var earSlot: CGFloat {
        max(0, layout.earWidth - layout.inset)
    }

    @ViewBuilder
    private func leftEar(_ s: NotchState) -> some View {
        switch s.kind {
        case .idle:
            // With the tray open each row shows its own status.
            if model.showsTray {
                Text("Jobs").font(.system(size: 11, weight: .semibold)).foregroundStyle(Notch.dim)
            } else if model.needsYou {
                AttentionDot().frame(width: 9, height: 9)
            } else if model.runningJobs > 0 {
                ProgressRing(progress: model.jobProgress).frame(width: 11, height: 11)
            } else if model.unseenResults > 0 {
                ResultDot().frame(width: 8, height: 8)
            }
        case .dictating:
            Waveform(levels: model.levels, style: .plain).frame(width: 32, height: 13)
        case .finishing:
            Waveform(levels: model.levels, style: .plain).frame(width: 32, height: 13).opacity(0.3)
        case .agentListening, .working, .speaking:
            Orb(active: s.kind != .working).frame(width: 14, height: 14)
        case .notice:
            Image(systemName: noticeIcon(s.tone))
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(noticeColor(s.tone))
                .frame(width: 14, height: 14)
        }
    }

    @ViewBuilder
    private func rightEar(_ s: NotchState) -> some View {
        switch s.kind {
        case .idle:
            if model.runningJobs > 0 {
                Text("\(model.runningJobs)").font(.system(size: 10, weight: .medium)).foregroundStyle(Notch.dim)
            }
        case .dictating:
            Text("fn").font(.system(size: 10, weight: .semibold, design: .rounded)).foregroundStyle(Notch.dim)
        case .finishing:
            Spinner().frame(width: 11, height: 11)
        case .agentListening:
            Waveform(levels: model.levels, style: .agent).frame(width: 40, height: 13)
        case .speaking:
            HStack(spacing: 8) {
                Waveform(levels: model.levels, style: .agent).frame(width: 40, height: 13)
                if s.canStop { StopButton() }
            }
        case .working:
            HStack(spacing: 8) {
                Spinner().frame(width: 11, height: 11)
                if s.canStop { StopButton() }
            }
        case .notice:
            EmptyView()
        }
    }

    @ViewBuilder
    private func lower(_ s: NotchState) -> some View {
        switch s.kind {
        case .idle:
            if model.showsTray { JobTray(jobs: model.jobs) }
        case .dictating, .finishing:
            Text(cleanCaption(s.caption))
                .font(Notch.caption)
                .foregroundStyle(.white.opacity(s.kind == .finishing ? 0.5 : 0.88))
                .lineLimit(1)
                .truncationMode(.head)
                .frame(maxWidth: .infinity, alignment: .center)
        case .agentListening:
            let heard = !(s.transcript ?? "").isEmpty
            Text(heard ? s.transcript! : "Listening…")
                .font(Notch.body)
                .foregroundStyle(heard ? Color.white.opacity(0.92) : Notch.dim)
                .lineLimit(2)
                .truncationMode(.head)
                .fixedSize(horizontal: false, vertical: true)
        case .working:
            Shimmer(text: s.status ?? "Working…")
        case .speaking, .notice:
            VStack(alignment: .leading, spacing: 3) {
                if let title = s.title, !title.isEmpty {
                    Text(title).font(Notch.primary).lineLimit(2).fixedSize(horizontal: false, vertical: true)
                }
                if let detail = s.detail, !detail.isEmpty {
                    Text(detail)
                        .font(Notch.secondary)
                        .foregroundStyle(Notch.dim)
                        .lineLimit(2)
                        .fixedSize(horizontal: false, vertical: true)
                }
                let rowActions = (s.actions ?? []).filter { $0.id != StopButton.actionId }
                if !rowActions.isEmpty {
                    ActionRow(actions: rowActions).padding(.top, 9)
                }
            }
        }
    }

    /// Electron marks a shortened caption with "…"; the head truncation
    /// already shows that, and the two together cut words in half.
    private func cleanCaption(_ caption: String?) -> String {
        let text = caption ?? ""
        return text.hasPrefix("…") ? String(text.dropFirst()).trimmingCharacters(in: .whitespaces) : text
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
        case .success: return Color(red: 0.3, green: 0.85, blue: 0.5)
        case .error: return Color(red: 1, green: 0.42, blue: 0.42)
        default: return .white.opacity(0.7)
        }
    }
}

/// Background jobs, newest first: what each is doing, what it needs, how it
/// ended. A row opens the job; needs-you rows answer in place.
struct JobTray: View {
    let jobs: [JobItem]
    static let maxRows = 4

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            ForEach(Array(jobs.prefix(Self.maxRows))) { job in
                JobRow(job: job)
            }
            if jobs.count > Self.maxRows {
                Text("\(jobs.count - Self.maxRows) more in Collabute")
                    .font(.system(size: 11))
                    .foregroundStyle(.white.opacity(0.45))
                    .padding(.top, 4)
            }
        }
        .padding(.top, 2)
    }
}

struct JobRow: View {
    let job: JobItem

    var body: some View {
        HStack(alignment: .center, spacing: 10) {
            icon.frame(width: 14, height: 14)
            VStack(alignment: .leading, spacing: 1) {
                Text(job.title)
                    .font(.system(size: 12.5, weight: .semibold))
                    .lineLimit(1)
                if let detail = job.detail, !detail.isEmpty {
                    Text(detail)
                        .font(.system(size: 11))
                        .foregroundStyle(.white.opacity(job.status == .needsYou ? 0.8 : 0.5))
                        .lineLimit(1)
                }
            }
            Spacer(minLength: 8)
            trailing
        }
        .padding(.vertical, 6)
        .contentShape(Rectangle())
        .onTapGesture { Outbound.send(["type": "action", "id": "open:\(job.id)"]) }
    }

    @ViewBuilder
    private var icon: some View {
        switch job.status {
        case .queued, .running:
            ProgressRing(progress: CGFloat(job.progress ?? 0.25)).frame(width: 11, height: 11)
        case .needsYou:
            AttentionDot().frame(width: 9, height: 9)
        case .done:
            Image(systemName: "checkmark.circle.fill")
                .font(.system(size: 13))
                .foregroundStyle(Color(red: 0.3, green: 0.85, blue: 0.5))
        case .failed:
            Image(systemName: "exclamationmark.circle.fill")
                .font(.system(size: 13))
                .foregroundStyle(Color(red: 1, green: 0.42, blue: 0.42))
        case .cancelled:
            Image(systemName: "minus.circle.fill")
                .font(.system(size: 13))
                .foregroundStyle(.white.opacity(0.35))
        }
    }

    @ViewBuilder
    private var trailing: some View {
        switch job.status {
        case .needsYou:
            HStack(spacing: 6) {
                rowButton("Deny", id: "deny", primary: false)
                rowButton("Approve", id: "approve", primary: true)
            }
        case .queued, .running:
            Button {
                Outbound.send(["type": "action", "id": "cancel:\(job.id)"])
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 9, weight: .bold))
                    .frame(width: 20, height: 20)
            }
            .buttonStyle(NotchButtonStyle(primary: false))
            .accessibilityLabel("Stop \(job.title)")
        case .done, .failed, .cancelled:
            Image(systemName: "chevron.right")
                .font(.system(size: 10, weight: .semibold))
                .foregroundStyle(.white.opacity(0.35))
        }
    }

    private func rowButton(_ label: String, id: String, primary: Bool) -> some View {
        Button {
            Outbound.send(["type": "action", "id": "\(id):\(job.id)"])
        } label: {
            Text(label)
                .font(.system(size: 11.5, weight: .semibold))
                .padding(.horizontal, 10)
                .frame(height: 22)
        }
        .buttonStyle(NotchButtonStyle(primary: primary))
    }
}

/// A small round stop in the corner: cuts the agent off mid-task or mid-reply.
struct StopButton: View {
    static let actionId = "stop"

    var body: some View {
        Button {
            Outbound.send(["type": "action", "id": Self.actionId])
        } label: {
            Image(systemName: "stop.fill")
                .font(.system(size: 7, weight: .bold))
                .frame(width: 20, height: 20)
        }
        .buttonStyle(NotchButtonStyle(primary: false))
        .accessibilityLabel("Stop")
    }
}

/// A green dot: a background job finished and its result hasn't been seen.
struct ResultDot: View {
    var body: some View {
        Circle()
            .fill(Color(red: 0.3, green: 0.85, blue: 0.5))
            .shadow(color: Color(red: 0.3, green: 0.85, blue: 0.5).opacity(0.6), radius: 3)
    }
}

/// An amber dot that breathes: something is waiting on the user.
struct AttentionDot: View {
    var body: some View {
        TimelineView(.animation) { context in
            let t = context.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1.6) / 1.6
            let pulse = 0.5 + 0.5 * sin(t * 2 * .pi)
            Circle()
                .fill(Color(red: 1, green: 0.72, blue: 0.25))
                .shadow(color: Color(red: 1, green: 0.72, blue: 0.25).opacity(0.4 + 0.4 * pulse), radius: 2 + 3 * pulse)
        }
    }
}

/// Buttons on a card, primary last (on the right), as on macOS.
struct ActionRow: View {
    let actions: [NotchAction]

    var body: some View {
        HStack(spacing: 8) {
            Spacer(minLength: 0)
            ForEach(ordered) { action in
                Button {
                    Outbound.send(["type": "action", "id": action.id])
                } label: {
                    Text(action.label)
                        .font(.system(size: 12, weight: .semibold))
                        .padding(.horizontal, 14)
                        .frame(height: 26)
                }
                .buttonStyle(NotchButtonStyle(primary: action.style == .primary))
            }
        }
    }

    private var ordered: [NotchAction] {
        actions.filter { $0.style != .primary } + actions.filter { $0.style == .primary }
    }
}

struct NotchButtonStyle: ButtonStyle {
    let primary: Bool

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(primary ? Color.black : Color.white)
            .background(
                Capsule().fill(primary ? Color.white : Color.white.opacity(0.14))
            )
            .opacity(configuration.isPressed ? 0.7 : 1)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .contentShape(Capsule())
    }
}

/// A thin arc turning, for "working" and "finishing".
struct Spinner: View {
    var body: some View {
        TimelineView(.animation) { context in
            let t = context.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 0.9) / 0.9
            Circle()
                .trim(from: 0, to: 0.7)
                .stroke(Color.white.opacity(0.75), style: StrokeStyle(lineWidth: 1.6, lineCap: .round))
                .rotationEffect(.degrees(t * 360))
        }
    }
}

struct Waveform: View {
    enum Style { case plain, agent }
    let levels: [CGFloat]
    let style: Style

    var body: some View {
        GeometryReader { geo in
            // As many of the latest levels as fit; squeezing all of them in
            // made the bars overflow the frame.
            let bar: CGFloat = 2
            let gap: CGFloat = 1.6
            let fit = max(1, Int((geo.size.width + gap) / (bar + gap)))
            let shown = Array(levels.suffix(fit))
            HStack(alignment: .center, spacing: gap) {
                ForEach(shown.indices, id: \.self) { i in
                    Capsule()
                        .fill(fill)
                        .frame(width: bar, height: max(2, geo.size.height * shown[i]))
                }
            }
            .frame(width: geo.size.width, height: geo.size.height, alignment: .leading)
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
/// It turns faster while the agent works.
struct Orb: View {
    var active = true

    var body: some View {
        TimelineView(.animation) { context in
            let period = active ? 2.4 : 1.2
            let angle = context.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: period) / period * 360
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
                .font(.system(size: 13, weight: .medium))
                .lineLimit(1)
                .foregroundStyle(.white.opacity(0.5))
                .overlay(
                    LinearGradient(
                        stops: [
                            .init(color: .clear, location: max(0, t - 0.25)),
                            .init(color: .white, location: t),
                            .init(color: .clear, location: min(1, t + 0.25)),
                        ],
                        startPoint: .leading, endPoint: .trailing
                    )
                    .mask(Text(text).font(.system(size: 13, weight: .medium)).lineLimit(1))
                )
        }
    }
}
