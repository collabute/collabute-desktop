import AppKit
import SwiftUI

/// Where each clickable part of the notch is, keyed by its action id.
///
/// SwiftUI buttons never fired here: the panel can't become key (it must
/// never take focus from the app you're typing in), so SwiftUI drops the
/// click. Instead, every clickable view reports its frame, and the hosting
/// view matches mouse-down and mouse-up against them itself.
struct ActionFramesKey: PreferenceKey {
    static let defaultValue: [String: CGRect] = [:]
    static func reduce(value: inout [String: CGRect], nextValue: () -> [String: CGRect]) {
        value.merge(nextValue()) { _, new in new }
    }
}

extension View {
    /// Makes this view a click target for `id` (sent as `{"type":"action","id":…}`).
    func notchClickTarget(_ id: String) -> some View {
        background(
            GeometryReader { geo in
                Color.clear.preference(key: ActionFramesKey.self, value: [id: geo.frame(in: .global)])
            }
        )
    }
}

/// The smallest target under `point` (a button inside a row beats the row).
func clickTarget(at point: CGPoint, in frames: [String: CGRect]) -> String? {
    frames
        .filter { $0.value.insetBy(dx: -3, dy: -3).contains(point) }
        .min { $0.value.width * $0.value.height < $1.value.width * $1.value.height }?
        .key
}

/// A pill button on a card: white when primary, translucent otherwise. It
/// lightens under the pointer and dims while pressed.
struct NotchPill<Label: View>: View {
    @EnvironmentObject private var model: NotchModel
    let id: String
    let primary: Bool
    @ViewBuilder let label: () -> Label

    var body: some View {
        let hovered = model.hoveredAction == id
        let pressed = model.pressedAction == id
        label()
            .foregroundStyle(primary ? Color.black : Color.white)
            .background(
                Capsule().fill(
                    primary
                        ? Color.white.opacity(hovered ? 0.88 : 1)
                        : Color.white.opacity(hovered ? 0.24 : 0.14)
                )
            )
            .opacity(pressed ? 0.7 : 1)
            .scaleEffect(pressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.12), value: hovered)
            .animation(.easeOut(duration: 0.08), value: pressed)
            .contentShape(Capsule())
            .notchClickTarget(id)
            .accessibilityAddTraits(.isButton)
    }
}
