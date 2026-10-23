import AppKit

// Collabute's notch HUD. Electron spawns this helper and writes one JSON
// message per line on stdin (see Protocol.swift); the helper only draws.
// It exits when stdin closes, so it never outlives the app.

let app = NSApplication.shared
app.setActivationPolicy(.accessory)

if let i = CommandLine.arguments.firstIndex(of: "--snapshot"), i + 1 < CommandLine.arguments.count {
    MainActor.assumeIsolated { Snapshot.run(into: CommandLine.arguments[i + 1]) }
    exit(0)
}

let controller = MainActor.assumeIsolated { NotchController() }
let audioRoute = AudioRouteWatch()
audioRoute.start()

if CommandLine.arguments.contains("--self-test-click") {
    MainActor.assumeIsolated { SelfTest.runClick(controller) }
    app.run()
}

Thread.detachNewThread {
    while let line = readLine() {
        guard let message = decodeInbound(line) else { continue }
        DispatchQueue.main.async {
            MainActor.assumeIsolated { controller.model.apply(message) }
        }
    }
    DispatchQueue.main.async { NSApp.terminate(nil) }
}

MainActor.assumeIsolated {
    let g = controller.geometry
    Outbound.send([
        "type": "ready",
        "hasNotch": g.isHardware,
        "notchWidth": Double(g.width),
        "notchHeight": Double(g.height),
    ])
}

app.run()
