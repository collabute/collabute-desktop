import AppKit
import SwiftUI

/// Black notch silhouette: flat top that flares into the screen edge,
/// rounded bottom corners. Radii animate with the size.
struct NotchShape: Shape {
    var bottomRadius: CGFloat
    var topFlare: CGFloat
    /// A plain rounded card, for screens without a notch.
    var floating = false

    var animatableData: AnimatablePair<CGFloat, CGFloat> {
        get { AnimatablePair(bottomRadius, topFlare) }
        set {
            bottomRadius = newValue.first
            topFlare = newValue.second
        }
    }

    func path(in rect: CGRect) -> Path {
        if floating {
            return Path(
                roundedRect: rect,
                cornerRadius: min(bottomRadius, rect.height / 2),
                style: .continuous
            )
        }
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
            runningJobs: model.runningJobs,
            tray: model.showsTray,
            surface: model.showsSurface ? model.surface?.size : nil
        )
    }

    var body: some View {
        let l = layout
        let shape = NotchShape(bottomRadius: l.bottomRadius, topFlare: l.flare, floating: !l.attached)
        NotchContent(model: model, layout: l)
            .frame(width: l.width - 2 * l.flare, alignment: .top)
            .frame(minHeight: model.geometry.height + strip(l), alignment: .top)
            .padding(.horizontal, l.flare)
            .background(
                // Voice Glow rises from the bottom edge, under the text.
                NotchGlow(
                    mode: GlowMode.for(model.state.kind),
                    meter: model.meter,
                    cornerRadius: l.bottomRadius,
                    compact: !l.hasBody
                ) {
                    shape
                        .fill(Color.black)
                        .overlay(
                            // A floating card sits on app content; a hairline keeps
                            // its edge readable on dark windows.
                            shape.stroke(Color.white.opacity(l.attached ? 0 : 0.14), lineWidth: 1)
                        )
                        .overlay {
                            if model.showsSurface, let surface = model.surface,
                               let tint = SurfaceColor.contentTint(of: surface) {
                                SurfaceAmbient(tint: tint).clipShape(shape)
                            }
                        }
                }
                .clipShape(shape)
                .shadow(color: .black.opacity(l.hasBody ? 0.35 : 0), radius: 14, y: 6)
            )
            .clipShape(shape)
            .shadow(color: .black.opacity(l.attached ? 0 : 0.35), radius: 14, y: 6)
            .background(
                // Where the shape is on screen, so clicks outside it fall through.
                GeometryReader { geo in
                    Color.clear.preference(key: ShapeFrameKey.self, value: geo.frame(in: .global))
                }
            )
            .onPreferenceChange(ShapeFrameKey.self) { frame in
                MainActor.assumeIsolated { model.shapeFrame = frame }
            }
            .onPreferenceChange(ActionFramesKey.self) { frames in
                MainActor.assumeIsolated { model.actionFrames = frames }
            }
            .environmentObject(model)
            .padding(.top, l.attached ? 0 : NotchLayout.floatingGap)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .opacity(l.visible ? 1 : 0)
            .environment(\.colorScheme, .dark)
            .accessibilityElement(children: .contain)
            .accessibilityLabel(accessibilityText)
    }

    /// A hardware notch hides whatever is level with the camera, so the
    /// dictation pill reaches a little below it for the glow.
    private func strip(_ l: NotchLayout) -> CGFloat {
        let dictating = model.state.kind == .dictating || model.state.kind == .finishing
        return dictating && !l.hasBody && model.geometry.isHardware ? NotchGlow<EmptyView>.dictationStrip : 0
    }

    private var accessibilityText: String {
        let s = model.state
        if model.showsSurface, let surface = model.surface {
            return [surface.fallback.title, surface.fallback.detail].compactMap { $0 }.joined(separator: ". ")
        }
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
    // Siblings without a frame report .zero; never let one wipe the real frame.
    static func reduce(value: inout CGRect, nextValue: () -> CGRect) {
        let next = nextValue()
        if next != .zero { value = next }
    }
}

/// Type scale, colours and spacing shared by every state (8pt grid).
enum Notch {
    static let primary = Font.system(size: 13.5, weight: .semibold)
    static let body = Font.system(size: 13, weight: .medium)
    static let secondary = Font.system(size: 11.5)
    static let caption = Font.system(size: 12, weight: .medium)
    static let dim = Color.white.opacity(0.55)
    static let faint = Color.white.opacity(0.38)
    static let violet = Color(red: 0.61, green: 0.55, blue: 1)
    static let cyan = Color(red: 0.35, green: 0.82, blue: 1)
    static let pink = Color(red: 1, green: 0.61, blue: 0.82)
    static let green = Color(red: 0.3, green: 0.85, blue: 0.5)
    /// Gap between the top row and the first line below it.
    static let bodyTop: CGFloat = 4
    /// Room under the text for the glow to rise into.
    static var bodyBottom: CGFloat { hasGlow ? 26 : 16 }
    /// Voice Glow needs SwiftUI shaders (macOS 14); 13 keeps the bars.
    static var hasGlow: Bool {
        if #available(macOS 14.0, *) { return true }
        return false
    }
}

/// What fills the area below the top row. Each kind swaps in with a blur
/// crossfade while the shape springs to its new size.
private enum BodyKind: Hashable {
    case none, caption, listening, working, answer, tray, surface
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
            // A capsule without a notch has no sides to fill: the left ear
            // takes the row and centres. Only sizes change here, because a
            // branch in this row stopped the card's buttons from reporting
            // their frames on a hardware notch.
            HStack(spacing: 0) {
                leftEar(s)
                    .frame(width: capsule ? 2 * earSlot : earSlot, alignment: capsule ? .center : .leading)
                    .overlay(alignment: .leading) {
                        if model.showsSurface, let surface = model.surface {
                            SurfaceFlowMark(surface: surface)
                        }
                    }
                Spacer(minLength: g.width)
                rightEar(s)
                    .frame(width: capsule ? 0 : earSlot, alignment: .trailing)
            }
            .padding(.horizontal, layout.inset - layout.flare)
            .frame(height: g.height)

            // Old and new bodies overlap while they crossfade, so the shape
            // grows or shrinks once instead of stacking both.
            ZStack(alignment: .topLeading) {
                if bodyKind != .none {
                    lower(s)
                        .padding(.horizontal, layout.inset - layout.flare)
                        .padding(.top, bodyKind == .surface ? SurfaceSpace.top : Notch.bodyTop)
                        .padding(.bottom, bodyKind == .surface ? SurfaceSpace.bottom : Notch.bodyBottom)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .id(bodyKind)
                        .transition(.notchBody)
                }
            }
        }
        .foregroundStyle(.white)
    }

    private var bodyKind: BodyKind {
        guard layout.hasBody else { return .none }
        if model.showsSurface { return .surface }
        switch model.state.kind {
        case .idle: return model.showsTray ? .tray : .none
        case .dictating, .finishing: return .caption
        case .agentListening: return .listening
        case .working: return .working
        case .speaking, .notice: return .answer
        }
    }

    private var capsule: Bool { !layout.attached && !layout.hasBody }

    private var earSlot: CGFloat {
        max(0, layout.earWidth - layout.inset)
    }

    @ViewBuilder
    private func leftEar(_ s: NotchState) -> some View {
        switch s.kind {
        case .idle:
            // With the tray open each row shows its own status.
            if model.showsTray {
                Text("Jobs").font(.system(size: 12, weight: .semibold))
            } else if model.needsYou {
                AttentionDot().frame(width: 9, height: 9)
            } else if model.showsSurface, let surface = model.surface {
                SurfaceGlyph(surface: surface)
            } else if model.runningJobs > 0 {
                ProgressRing(progress: model.jobProgress).frame(width: 11, height: 11)
            }
        case .dictating:
            if Notch.hasGlow {
                MicDot()
            } else {
                Waveform(meter: model.meter, style: .plain).frame(width: 32, height: 13)
            }
        case .finishing:
            if Notch.hasGlow {
                MicDot().opacity(0.35)
            } else {
                Waveform(meter: model.meter, style: .plain).frame(width: 32, height: 13).opacity(0.3)
            }
        case .agentListening:
            Orb(mode: .listening, meter: model.meter).frame(width: 16, height: 16)
        case .working:
            Orb(mode: .working, meter: model.meter).frame(width: 16, height: 16)
        case .speaking:
            Orb(mode: .speaking, meter: model.meter).frame(width: 16, height: 16)
        case .notice:
            Image(systemName: noticeIcon(s.tone))
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(noticeColor(s.tone))
                .frame(width: 16, height: 16)
        }
    }

    @ViewBuilder
    private func rightEar(_ s: NotchState) -> some View {
        switch s.kind {
        case .idle:
            if model.showsSurface, let surface = model.surface {
                SurfaceCloseButton(surface: surface)
            } else if model.showsTray {
                if model.runningJobs > 0 {
                    Text("\(model.runningJobs) running").font(.system(size: 11)).foregroundStyle(Notch.faint)
                }
            } else if model.runningJobs > 0 {
                Text("\(model.runningJobs)").font(.system(size: 10, weight: .medium)).foregroundStyle(Notch.dim)
            }
        case .finishing:
            Spinner().frame(width: 11, height: 11)
        case .dictating, .agentListening, .notice:
            EmptyView()
        case .speaking, .working:
            if s.canStop {
                StopButton()
            } else if s.kind == .speaking, model.showsSurface, let surface = model.surface {
                SurfaceCloseButton(surface: surface)
            }
        }
    }

    @ViewBuilder
    private func lower(_ s: NotchState) -> some View {
        switch bodyKind {
        case .none:
            EmptyView()
        case .tray:
            JobTray(jobs: model.jobs)
        case .surface:
            if let surface = model.surface {
                SurfaceHost(
                    surface: surface,
                    changes: model.surfaceChanges,
                    state: s,
                    maxBodyHeight: min(
                        surface.size == .sheet ? SurfaceSpace.sheetBody : SurfaceSpace.cardBody,
                        model.availableHeight - 120
                    ),
                    scrolls: model.animates,
                    inset: layout.inset,
                    strings: model.strings
                )
                // A different surface starts at its own top, not at this one's scroll.
                .id(surface.id)
            }
        case .caption:
            Text(cleanCaption(s.caption))
                .font(Notch.caption)
                .foregroundStyle(.white.opacity(s.kind == .finishing ? 0.5 : 0.88))
                .lineLimit(1)
                .truncationMode(.head)
                .frame(maxWidth: .infinity, alignment: .center)
        case .listening:
            ListeningBody(transcript: s.transcript ?? "", placeholder: model.strings.listening)
        case .working:
            WorkingBody(request: model.request, done: model.doneSteps, current: s.status ?? model.strings.working)
        case .answer:
            AnswerBody(state: s)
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
        case .success: return Notch.green
        case .error: return Color(red: 1, green: 0.42, blue: 0.42)
        default: return .white.opacity(0.7)
        }
    }
}

// MARK: - Bodies

/// The live transcript, straight on the notch's black.
struct ListeningBody: View {
    let transcript: String
    /// Shown until something is heard, in the app's language.
    var placeholder: String = NotchStrings.english.listening

    var body: some View {
        let heard = !transcript.isEmpty
        VStack(alignment: .leading, spacing: 10) {
            Text(heard ? transcript : placeholder)
                .font(Notch.body)
                .foregroundStyle(heard ? Color.white.opacity(0.94) : Notch.faint)
                .lineLimit(3)
                .truncationMode(.head)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 2)
                .contentTransition(.opacity)
                .animation(NotchMotion.content, value: transcript)

            Footer(status: heard ? "Listening" : "Say what you need") {
                KeyHint(key: "⌘", label: "end")
            }
        }
    }
}

/// What you asked, the steps done so far, and the one in progress.
struct WorkingBody: View {
    let request: String?
    let done: [String]
    let current: String

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let request, !request.isEmpty {
                Text(request)
                    .font(Notch.secondary)
                    .foregroundStyle(Notch.faint)
                    .lineLimit(1)
                    .truncationMode(.tail)
            }
            VStack(alignment: .leading, spacing: 7) {
                ForEach(done, id: \.self) { step in
                    HStack(spacing: 8) {
                        Image(systemName: "checkmark")
                            .font(.system(size: 9.5, weight: .bold))
                            .foregroundStyle(Notch.green)
                            .frame(width: 14)
                        Text(step)
                            .font(.system(size: 12.5))
                            .foregroundStyle(.white.opacity(0.62))
                            .lineLimit(1)
                    }
                    .transition(.notchRow)
                }
                HStack(spacing: 8) {
                    Spinner().frame(width: 11, height: 11).frame(width: 14)
                    Shimmer(text: current)
                        .id(current)
                        .transition(.notchRow)
                }
            }
            .animation(NotchMotion.content, value: done)
            .animation(NotchMotion.content, value: current)
            // The glow's sweeping beam shows progress where it can.
            if !Notch.hasGlow { SweepBar().frame(height: 2) }
        }
    }
}

/// A reply or notice: headline, a second line, and its buttons.
struct AnswerBody: View {
    let state: NotchState

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if let title = state.title, !title.isEmpty {
                Text(title)
                    .font(Notch.primary)
                    .lineLimit(2)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let detail = state.detail, !detail.isEmpty {
                Text(detail)
                    .font(Notch.secondary)
                    .foregroundStyle(Notch.dim)
                    .lineLimit(3)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let preview = state.preview, !preview.isEmpty {
                PreviewBox(text: preview).padding(.top, 4)
            }
            let rowActions = (state.actions ?? []).filter { $0.id != StopButton.actionId }
            if !rowActions.isEmpty {
                ActionRow(actions: rowActions).padding(.top, 10)
            }
        }
        .animation(NotchMotion.content, value: state)
    }
}

/// What a held action would type, paste or run: all of it, as plain text,
/// scrolling past a few lines.
struct PreviewBox: View {
    let text: String

    static let maxHeight: CGFloat = 132
    private static let lineHeight: CGFloat = 14
    /// Monospaced 11 pt characters across the card's text width.
    private static let charsPerLine = 54

    /// The box's height: the text's own, up to `maxHeight`.
    static func height(for text: String) -> CGFloat {
        let lines = text.split(separator: "\n", omittingEmptySubsequences: false)
            .reduce(0) { $0 + max(1, Int(ceil(Double($1.count) / Double(charsPerLine)))) }
        return min(maxHeight, CGFloat(lines) * lineHeight + 12)
    }

    var body: some View {
        ScrollView(.vertical) {
            Text(verbatim: text)
                .font(.system(size: 11, design: .monospaced))
                .foregroundStyle(Notch.dim)
                .frame(maxWidth: .infinity, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 8)
                .padding(.vertical, 6)
        }
        .frame(height: Self.height(for: text))
        .background(RoundedRectangle(cornerRadius: 8).fill(Color.white.opacity(0.06)))
    }
}

/// Status on the left, key hints on the right, under a body.
struct Footer<Hints: View>: View {
    let status: String
    @ViewBuilder let hints: () -> Hints

    var body: some View {
        HStack(spacing: 8) {
            Text(status)
                .font(.system(size: 11))
                .foregroundStyle(Notch.faint)
                .contentTransition(.opacity)
            Spacer(minLength: 8)
            hints()
        }
        .padding(.horizontal, 2)
    }
}

/// A key cap and what it does: ⌘ end.
struct KeyHint: View {
    let key: String
    let label: String

    var body: some View {
        HStack(spacing: 5) {
            Text(key)
                .font(.system(size: 10, weight: .semibold, design: .rounded))
                .foregroundStyle(.white.opacity(0.75))
                .padding(.horizontal, 5)
                .frame(minWidth: 18, minHeight: 16)
                .background(RoundedRectangle(cornerRadius: 4, style: .continuous).fill(Color.white.opacity(0.12)))
            Text(label).font(.system(size: 11)).foregroundStyle(Notch.faint)
        }
    }
}

/// An indeterminate progress line: a soft light sliding along it.
struct SweepBar: View {
    var body: some View {
        GeometryReader { geo in
            TimelineView(.animation) { context in
                let t = context.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1.8) / 1.8
                let eased = 0.5 - 0.5 * cos(t * .pi)
                let segment = geo.size.width * 0.35
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.white.opacity(0.07))
                    Capsule()
                        .fill(LinearGradient(colors: [Notch.violet.opacity(0), Notch.violet, Notch.cyan, Notch.cyan.opacity(0)], startPoint: .leading, endPoint: .trailing))
                        .frame(width: segment)
                        .offset(x: -segment + (geo.size.width + segment) * eased)
                }
                .clipShape(Capsule())
            }
        }
    }
}

// MARK: - Transitions

/// Blur, fade and a slight lift: how content enters and leaves the notch.
private struct BlurFade: ViewModifier {
    let blur: CGFloat
    let opacity: Double
    let scale: CGFloat
    let offset: CGFloat

    func body(content: Content) -> some View {
        content
            .blur(radius: blur)
            .opacity(opacity)
            .scaleEffect(scale, anchor: .top)
            .offset(y: offset)
    }
}

extension AnyTransition {
    /// A body swapping in while the shape springs: it arrives a beat after
    /// the shape starts moving, and leaves quickly.
    static var notchBody: AnyTransition {
        guard !NotchMotion.reduceMotion else { return .opacity }
        return .asymmetric(
            insertion: .modifier(
                active: BlurFade(blur: 8, opacity: 0, scale: 0.97, offset: -4),
                identity: BlurFade(blur: 0, opacity: 1, scale: 1, offset: 0)
            ).animation(.spring(response: 0.36, dampingFraction: 0.9).delay(0.06)),
            removal: .modifier(
                active: BlurFade(blur: 6, opacity: 0, scale: 0.98, offset: 0),
                identity: BlurFade(blur: 0, opacity: 1, scale: 1, offset: 0)
            ).animation(.easeOut(duration: 0.14))
        )
    }

    /// A row arriving in a list: slides down a little and sharpens.
    static var notchRow: AnyTransition {
        guard !NotchMotion.reduceMotion else { return .opacity }
        return .asymmetric(
            insertion: .modifier(
                active: BlurFade(blur: 4, opacity: 0, scale: 1, offset: -6),
                identity: BlurFade(blur: 0, opacity: 1, scale: 1, offset: 0)
            ),
            removal: .opacity
        )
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
                    .transition(.notchRow)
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
        .notchClickTarget("open:\(job.id)")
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
            HStack(spacing: 6) {
                if job.watchable == true {
                    rowButton("Watch", id: "watch", primary: false)
                        .accessibilityLabel("Watch \(job.title)")
                }
                NotchPill(id: "cancel:\(job.id)", primary: false) {
                    Image(systemName: "xmark")
                        .font(.system(size: 9, weight: .bold))
                        .frame(width: 20, height: 20)
                }
                .accessibilityLabel("Stop \(job.title)")
            }
        case .done, .failed, .cancelled:
            Image(systemName: "chevron.right")
                .font(.system(size: 10, weight: .semibold))
                .foregroundStyle(.white.opacity(0.35))
        }
    }

    private func rowButton(_ label: String, id: String, primary: Bool) -> some View {
        NotchPill(id: "\(id):\(job.id)", primary: primary) {
            Text(label)
                .font(.system(size: 11.5, weight: .semibold))
                .padding(.horizontal, 10)
                .frame(height: 22)
        }
    }
}

/// A small round stop in the corner: cuts the agent off mid-task or mid-reply.
struct StopButton: View {
    static let actionId = "stop"

    var body: some View {
        NotchPill(id: Self.actionId, primary: false) {
            Image(systemName: "stop.fill")
                .font(.system(size: 7, weight: .bold))
                .frame(width: 20, height: 20)
        }
        .accessibilityLabel("Stop")
    }
}

/// A green dot: a background job finished and its result hasn't been seen.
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
                NotchPill(id: action.id, primary: action.style == .primary) {
                    Text(action.label)
                        .font(.system(size: 12, weight: .semibold))
                        // One line: a wrapped second line would be clipped.
                        // A link's host is at the end, so a link label that
                        // still doesn't fit loses its start, never its host.
                        .lineLimit(1)
                        .truncationMode(Self.isLink(action) ? .head : .tail)
                        .padding(.horizontal, 14)
                        .frame(height: 26)
                }
            }
        }
    }

    private var ordered: [NotchAction] {
        actions.filter { $0.style != .primary } + actions.filter { $0.style == .primary }
    }

    /// Electron wraps a link button's host in a left-to-right isolate (U+2066).
    static func isLink(_ action: NotchAction) -> Bool {
        action.label.unicodeScalars.contains("\u{2066}")
    }
}

/// A small mic while dictating; the glow below shows the voice.
struct MicDot: View {
    var body: some View {
        Image(systemName: "mic.fill")
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(.white.opacity(0.85))
            .frame(width: 16, height: 16)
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
    @ObservedObject var meter: LevelMeter
    let style: Style

    var body: some View {
        GeometryReader { geo in
            // As many of the latest levels as fit; squeezing all of them in
            // made the bars overflow the frame.
            let bar: CGFloat = 2
            let gap: CGFloat = 1.6
            let fit = max(1, Int((geo.size.width + gap) / (bar + gap)))
            let shown = Array(meter.levels.suffix(fit))
            HStack(alignment: .center, spacing: gap) {
                ForEach(shown.indices, id: \.self) { i in
                    Capsule()
                        .fill(fill)
                        .frame(width: bar, height: max(2, geo.size.height * shown[i]))
                }
            }
            .frame(width: geo.size.width, height: geo.size.height, alignment: .leading)
            .animation(.linear(duration: 0.05), value: meter.levels)
        }
    }

    private var fill: AnyShapeStyle {
        switch style {
        case .plain: return AnyShapeStyle(Color.white)
        case .agent:
            return AnyShapeStyle(LinearGradient(colors: [Notch.violet, Notch.cyan], startPoint: .top, endPoint: .bottom))
        }
    }
}

/// Flow's orb. Cool and clear while it listens to you, warm violet while it
/// speaks; it swells with whoever's voice is coming through, and spins
/// faster while it works.
struct Orb: View {
    enum Mode { case listening, speaking, working }
    let mode: Mode
    @ObservedObject var meter: LevelMeter

    var body: some View {
        let level = mode == .working ? 0 : meter.current
        Spin(mode: mode)
            .scaleEffect(1 + level * 0.3)
            .shadow(color: glow.opacity(0.5 + 0.4 * level), radius: 4 + 7 * level)
            .animation(.spring(response: 0.18, dampingFraction: 0.7), value: level)
    }

    private var glow: Color { mode == .listening ? Notch.cyan : Notch.violet }

    /// The turning gradient, redrawn every frame; kept apart so the level
    /// springs above stay smooth.
    private struct Spin: View {
        let mode: Mode

        var body: some View {
            TimelineView(.animation) { context in
                let period = mode == .working ? 1.1 : 2.8
                let angle = context.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: period) / period * 360
                ZStack {
                    Circle()
                        .fill(AngularGradient(colors: palette, center: .center))
                        .rotationEffect(.degrees(angle))
                    // A soft highlight keeps it reading as a sphere.
                    Circle()
                        .fill(RadialGradient(colors: [.white.opacity(0.55), .clear], center: UnitPoint(x: 0.32, y: 0.28), startRadius: 0, endRadius: 7))
                        .blendMode(.plusLighter)
                }
                .opacity(mode == .working ? 0.85 : 1)
            }
        }

        private var palette: [Color] {
            switch mode {
            case .listening:
                return [Notch.cyan, Color(red: 0.85, green: 0.95, blue: 1), Color(red: 0.45, green: 0.58, blue: 1), Notch.cyan]
            case .speaking, .working:
                return [Notch.violet, Notch.pink, Notch.cyan, Notch.violet]
            }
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
                .font(.system(size: 12.5, weight: .medium))
                .lineLimit(1)
                .foregroundStyle(.white.opacity(0.55))
                .overlay(
                    LinearGradient(
                        stops: [
                            .init(color: .clear, location: max(0, t - 0.25)),
                            .init(color: .white, location: t),
                            .init(color: .clear, location: min(1, t + 0.25)),
                        ],
                        startPoint: .leading, endPoint: .trailing
                    )
                    .mask(Text(text).font(.system(size: 12.5, weight: .medium)).lineLimit(1))
                )
        }
    }
}
