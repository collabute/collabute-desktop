import AppKit

/// `collabute-notch --self-test-click`: shows a card with buttons, clicks
/// "Connect" through the panel's own event path (the real pointer never
/// moves), and checks both that the panel would take the click there and
/// that the action comes out. Exits 0 on success.
@MainActor
enum SelfTest {
    static func runClick(_ controller: NotchController) {
        var received: [String] = []
        Outbound.sink = { payload in
            if payload["type"] as? String == "action", let id = payload["id"] as? String {
                received.append(id)
            }
        }
        let card = #"{"type":"state","state":{"kind":"speaking","title":"Connect GitHub","detail":"Signs in through your browser","actions":[{"id":"dismiss","label":"Not now","style":"secondary"},{"id":"connect","label":"Connect","style":"primary"}]}}"#
        if let message = decodeInbound(card) { controller.model.apply(message) }

        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
            MainActor.assumeIsolated {
                let frames = controller.model.actionFrames
                guard let target = frames["connect"] else {
                    print("FAIL no frame for connect; frames: \(frames.keys.sorted())")
                    exit(1)
                }
                let center = CGPoint(x: target.midX, y: target.midY)
                let insideShape = controller.model.shapeFrame.insetBy(dx: -2, dy: -2).contains(center)
                let hit = clickTarget(at: center, in: frames)
                controller.sendTestClick(at: center)
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                    let ok = insideShape && hit == "connect" && received == ["connect"]
                    print("\(ok ? "PASS" : "FAIL") frame=\(target) shape=\(controller.model.shapeFrame) insideShape=\(insideShape) hit=\(hit ?? "nil") received=\(received)")
                    exit(ok ? 0 : 1)
                }
            }
        }
    }
}
