import CoreGraphics

/// Width and corner shape of the notch for one state. Pure, so it can be
/// unit tested. Height follows the content drawn inside.
///
/// Content never sits in the middle of the top row on a hardware notch: the
/// camera housing covers it. The top row only uses the two "ears" either side;
/// anything longer goes in the rows below.
///
/// A screen without a notch never imitates one. The same content floats below
/// the menu bar as a rounded card, and nothing is drawn at rest.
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
    /// Grows out of a hardware notch. False: a card floating below the menu bar.
    var attached: Bool

    /// Concave flare where the shape meets the top edge of the screen.
    static let topFlare: CGFloat = 6
    /// Space between the menu bar and a floating card.
    static let floatingGap: CGFloat = 8
    /// Width either side of the notch while dictating. Without a notch, the
    /// two sides are the whole pill.
    static let dictationEar: CGFloat = 58
    /// Every agent state uses one width, so only the height moves between them.
    static let cardWidth: CGFloat = 420
    static let cardRadius: CGFloat = 20
    /// A surface with more to show: reports, long emails.
    static let sheetWidth: CGFloat = 520
    static let sheetRadius: CGFloat = 26

    var flare: CGFloat { attached ? Self.topFlare : 0 }

    static func make(
        for state: NotchState,
        geometry g: NotchGeometry,
        runningJobs: Int,
        tray: Bool = false,
        surface: FlowSurface.Size? = nil
    ) -> NotchLayout {
        func shape(width: CGFloat, hasBody: Bool, inset: CGFloat) -> NotchLayout {
            NotchLayout(
                width: width,
                hasBody: hasBody,
                bottomRadius: hasBody ? cardRadius : g.height * (g.isHardware ? 0.42 : 0.5),
                earWidth: (width - g.width) / 2,
                inset: inset,
                visible: true,
                attached: g.isHardware
            )
        }

        if let surface {
            let sheet = surface == .sheet
            var layout = shape(
                width: max(sheet ? sheetWidth : cardWidth, g.width + 2 * 96),
                hasBody: true,
                inset: sheet ? 24 : 20
            )
            if sheet { layout.bottomRadius = sheetRadius }
            return layout
        }

        switch state.kind {
        case .idle:
            if tray {
                return shape(width: max(cardWidth, g.width + 2 * 96), hasBody: true, inset: 20)
            }
            if runningJobs > 0 && g.isHardware {
                return shape(width: g.width + 2 * 34, hasBody: false, inset: 12)
            }
            return NotchLayout(
                // Hidden without a notch, at the size a card grows from.
                width: g.isHardware ? g.width : 2 * dictationEar,
                hasBody: false,
                bottomRadius: g.height * 0.32,
                earWidth: 0,
                inset: 12,
                visible: g.isHardware,
                attached: g.isHardware
            )
        case .dictating, .finishing:
            // Dictation stays small: the words land in your app, not here.
            let hasCaption = !(state.caption ?? "").isEmpty
            let compact = g.width + 2 * dictationEar
            return shape(width: hasCaption ? max(compact, 360) : compact, hasBody: hasCaption, inset: 14)
        case .agentListening, .working, .speaking, .notice:
            return shape(width: max(cardWidth, g.width + 2 * 96), hasBody: true, inset: 20)
        }
    }
}
