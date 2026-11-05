import AppKit

/// `collabute-notch --self-test-click`: shows a card with buttons, clicks
/// "Connect" through the panel's own event path (the real pointer never
/// moves), and checks both that the panel would take the click there and
/// that the action comes out. Exits 0 on success.
@MainActor
enum SelfTest {
    /// `collabute-notch --self-test-surface`: shows a long sheet at the notch,
    /// scrolls it, and clicks Send, the corner button and Flow's mark through
    /// the panel's own event path. Exits 0 on success.
    ///
    /// `--self-test-surface-scroll` also posts a real scroll wheel event, the
    /// way a trackpad would, to check it reaches a panel that can never be
    /// key. That needs the sheet under the pointer, so the card jumps to the
    /// pointer on the user's screen for two seconds: only run it on purpose.
    static func runSurface(_ controller: NotchController, fixtures: String, realScroll: Bool) {
        var received: [String] = []
        Outbound.sink = { payload in
            if payload["type"] as? String == "action", let id = payload["id"] as? String {
                received.append(id)
            }
        }
        let url = URL(fileURLWithPath: fixtures, isDirectory: true)
        guard let message = Snapshot.surfaceMessage(named: "letter-long", in: url) else {
            print("FAIL fixture missing at \(url.path)")
            exit(1)
        }
        controller.model.apply(message)
        guard let shown = message.surface, let confirm = shown.actions.first(where: { $0.id == "confirm" }) else {
            print("FAIL fixture has no Send")
            exit(1)
        }
        let send = shown.clickId(confirm)

        func finish(before: CGRect, moved: CGFloat) {
            let model = controller.model
            let after = model.actionFrames[send] ?? .zero
            controller.sendTestClick(at: CGPoint(x: after.midX, y: after.midY))
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                let scrolledOk = abs(moved) > 20 && !model.surfaceHidesMore
                let sent = scrolledOk && before == after && received == [send]
                print("\(sent ? "PASS" : "FAIL") scrolled=\(moved) buttonStayed=\(before == after) received=\(received)")
                guard sent else { exit(1) }
                checkCloses()
            }
        }

        /// The corner button, then Flow's mark on the same surface shown again.
        func checkCloses() {
            let model = controller.model
            let dismiss = shown.dismissId
            let flow = shown.flowMarkId
            func click(_ id: String, then next: @escaping () -> Void) {
                guard let frame = model.actionFrames[id] else {
                    print("FAIL no frame for \(id); frames: \(model.actionFrames.keys.sorted())")
                    exit(1)
                }
                received = []
                controller.sendTestClick(at: CGPoint(x: frame.midX, y: frame.midY))
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
                    MainActor.assumeIsolated {
                        let ok = model.surface == nil && received == [dismiss]
                        print("\(ok ? "PASS" : "FAIL") close via \(id): closed=\(model.surface == nil) received=\(received)")
                        guard ok else { exit(1) }
                        next()
                    }
                }
            }
            click(dismiss) {
                model.apply(message)
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
                    MainActor.assumeIsolated { click(flow) { exit(0) } }
                }
            }
        }

        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
            MainActor.assumeIsolated {
                let model = controller.model
                guard let before = model.actionFrames[send] else {
                    print("FAIL no frame for Send; frames: \(model.actionFrames.keys.sorted())")
                    exit(1)
                }
                if realScroll { controller.placeShapeUnderPointer() }
                let scroll = controller.scrollView
                let start = scroll?.contentView.bounds.origin.y ?? 0
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
                    for _ in 0..<6 {
                        guard let event = CGEvent(
                            scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1,
                            wheel1: -40, wheel2: 0, wheel3: 0
                        ) else { continue }
                        if realScroll {
                            event.post(tap: .cghidEventTap)
                        } else if let wheel = NSEvent(cgEvent: event) {
                            // Straight to the view: no pointer involved, so the
                            // card stays at the notch.
                            scroll?.scrollWheel(with: wheel)
                        }
                    }
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.4) {
                    MainActor.assumeIsolated {
                        finish(before: before, moved: (scroll?.contentView.bounds.origin.y ?? 0) - start)
                    }
                }
            }
        }
    }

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
