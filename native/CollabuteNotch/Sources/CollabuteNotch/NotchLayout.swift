import CoreGraphics

/// Size and shape of the notch for one state. Pure, so it can be unit tested.
///
/// Content never sits in the middle of the top row on a hardware notch: the
/// camera housing covers it. The top row only uses the two "ears" either side;
/// anything longer goes in the rows below.
struct NotchLayout: Equatable {
    var width: CGFloat
    var height: CGFloat
    var bottomRadius: CGFloat
    /// Width of each ear beside the hardware notch.
    var earWidth: CGFloat
    var visible: Bool

    /// Concave flare where the shape meets the top edge of the screen.
    static let topFlare: CGFloat = 6

    static func make(
        for state: NotchState,
        geometry g: NotchGeometry,
        runningJobs: Int
    ) -> NotchLayout {
        func expanded(ear: CGFloat, minWidth: CGFloat, extraHeight: CGFloat) -> NotchLayout {
            let width = max(g.width + 2 * ear, minWidth)
            return NotchLayout(
                width: width,
                height: g.height + extraHeight,
                bottomRadius: extraHeight > 0 ? 22 : g.height * 0.42,
                earWidth: (width - g.width) / 2,
                visible: true
            )
        }

        switch state.kind {
        case .idle:
            if runningJobs > 0 {
                return expanded(ear: 34, minWidth: 0, extraHeight: 0)
            }
            return NotchLayout(
                width: g.width,
                height: g.height,
                bottomRadius: g.height * 0.32,
                earWidth: 0,
                visible: g.isHardware
            )
        case .dictating, .finishing:
            let hasCaption = !(state.caption ?? "").isEmpty
            return expanded(ear: 58, minWidth: 0, extraHeight: hasCaption ? 30 : 0)
        case .agentListening:
            return expanded(ear: 92, minWidth: 360, extraHeight: 62)
        case .working:
            return expanded(ear: 72, minWidth: 320, extraHeight: 32)
        case .speaking:
            return expanded(ear: 96, minWidth: 380, extraHeight: 60)
        case .notice:
            let hasDetail = !(state.detail ?? "").isEmpty
            return expanded(ear: 72, minWidth: 300, extraHeight: hasDetail ? 52 : 32)
        }
    }
}
