import AppKit

/// `collabute-notch --self-test-click`: shows a card with buttons, clicks
/// "Connect" through the panel's own event path (the real pointer never
/// moves), and checks both that the panel would take the click there and
/// that the action comes out. Exits 0 on success.
@MainActor
enum SelfTest {
    /// `collabute-notch --self-test-tray`: opens the job tray the way the menu
    /// bar indicator does, checks it outlasts the hover delay with the pointer
    /// elsewhere, clicks a job, and closes it again. Exits 0 on success.
    static func runTray(_ controller: NotchController) {
        var received: [String] = []
        Outbound.sink = { payload in
            if payload["type"] as? String == "action", let id = payload["id"] as? String {
                received.append(id)
            }
        }
        let jobs = #"{"type":"jobs","running":1,"progress":0.4,"items":[{"id":"a","title":"Find flights to Lisbon","status":"running","detail":"Comparing fares"}]}"#
        if let message = decodeInbound(jobs) { controller.model.apply(message) }
        controller.clickIndicator()

        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
            MainActor.assumeIsolated {
                let model = controller.model
                let stayed = model.showsTray
                guard let target = model.actionFrames["open:a"] else {
                    print("FAIL no frame for the job; frames: \(model.actionFrames.keys.sorted())")
                    exit(1)
                }
                controller.sendTestClick(at: CGPoint(x: target.midX, y: target.midY))
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                    controller.clickIndicator()
                    let ok = stayed && received == ["open:a"] && !model.trayOpen
                    print("\(ok ? "PASS" : "FAIL") stayed=\(stayed) received=\(received) closed=\(!model.trayOpen) geometry=\(model.geometry) shape=\(model.shapeFrame)")
                    exit(ok ? 0 : 1)
                }
            }
        }
    }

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
