import CoreGraphics

/// Width and corner shape of the notch for one state. Pure, so it can be
/// unit tested. Height follows the content drawn inside.
///
/// Content never sits in the middle of the top row on a hardware notch: the
/// camera housing covers it. The top row only uses the two "ears" either side;
/// anything longer goes in the rows below.
struct NotchLayout: Equatable {
    var width: CGFloat
    /// Rows below the top row: a caption, transcript, status or card.
    var hasBody: Bool
    var bottomRadius: CGFloat
    /// Width of each ear beside the hardware notch.
    var earWidth: CGFloat
    /// Horizontal inset shared by the ear icons and the text below them,
    /// so everything sits on one left edge.
    var inset: CGFloat
    var visible: Bool

    /// Concave flare where the shape meets the top edge of the screen.
    static let topFlare: CGFloat = 6
    /// Every agent state uses one width, so only the height moves between them.
    static let cardWidth: CGFloat = 400
    static let cardRadius: CGFloat = 20

    static func make(
        for state: NotchState,
        geometry g: NotchGeometry,
        runningJobs: Int,
        tray: Bool = false
    ) -> NotchLayout {
        func shape(width: CGFloat, hasBody: Bool, inset: CGFloat) -> NotchLayout {
            NotchLayout(
                width: width,
                hasBody: hasBody,
                bottomRadius: hasBody ? cardRadius : g.height * 0.42,
                earWidth: (width - g.width) / 2,
                inset: inset,
                visible: true
            )
        }

        switch state.kind {
        case .idle:
            if tray {
                return shape(width: max(cardWidth, g.width + 2 * 96), hasBody: true, inset: 20)
            }
            if runningJobs > 0 {
                return shape(width: g.width + 2 * 34, hasBody: false, inset: 12)
            }
            return NotchLayout(
                width: g.width,
                hasBody: false,
                bottomRadius: g.height * 0.32,
                earWidth: 0,
                inset: 12,
                visible: g.isHardware
            )
        case .dictating, .finishing:
            // Dictation stays small: the words land in your app, not here.
            let hasCaption = !(state.caption ?? "").isEmpty
            let compact = g.width + 2 * 58
            return shape(width: hasCaption ? max(compact, 360) : compact, hasBody: hasCaption, inset: 14)
        case .agentListening, .working, .speaking, .notice:
            return shape(width: max(cardWidth, g.width + 2 * 96), hasBody: true, inset: 20)
        }
    }
}
