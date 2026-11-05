import AppKit
import SwiftUI

/// `collabute-notch --snapshot <dir>` renders every state to PNGs over a
/// fake menu bar, for design review without driving the app: once under a
/// notch, and once in `<dir>/no-notch` for a screen without one.
@MainActor
enum Snapshot {
    static let samples: [(String, String)] = [
        ("01-idle", #"{"kind":"idle"}"#),
        ("02-dictating", #"{"kind":"dictating"}"#),
        ("03-dictating-caption", #"{"kind":"dictating","caption":"…can you send the deck to Ali before Friday"}"#),
        ("04-finishing", #"{"kind":"finishing","caption":"…send the deck to Ali before Friday"}"#),
        ("05-agent-listening-empty", #"{"kind":"agentListening"}"#),
        ("06-agent-listening", #"{"kind":"agentListening","transcript":"What's on my calendar tomorrow, and is anything clashing with the design review?"}"#),
        ("07-working", #"{"kind":"agentListening","transcript":"Book a room for Thursday afternoon"}|{"kind":"working","status":"Checking your calendar"}|{"kind":"working","status":"Finding a free room"}|{"kind":"working","status":"Picking the best time"}"#),
        ("08-speaking", #"{"kind":"speaking","title":"3 meetings tomorrow","detail":"Design review clashes with the 1:1 at 2pm"}"#),
        ("09-speaking-title-only", #"{"kind":"speaking","title":"It's 4:25 AM in Tokyo"}"#),
        ("10-confirm", #"{"kind":"speaking","title":"Send to Ali?","detail":"“Deck is in the shared folder, see you Friday”","actions":[{"id":"confirm","label":"Send","style":"primary"},{"id":"cancel","label":"Cancel","style":"secondary"}]}"#),
        ("11-connect", #"{"kind":"speaking","title":"Connect Linear","detail":"Signs in through your browser, then I carry on","provider":"linear","actions":[{"id":"connect","label":"Connect","style":"primary"},{"id":"dismiss","label":"Not now","style":"secondary"}]}"#),
        ("12-notice-error", #"{"kind":"notice","title":"Couldn't reach Collabute. Try again.","tone":"error"}"#),
        ("13-notice-success", #"{"kind":"notice","title":"Linear connected","detail":"Picking up where we left off","tone":"success"}"#),
        ("14-idle-jobs", #"{"kind":"idle"}"#),
        ("15-idle-needs-you", #"{"kind":"idle"}"#),
        ("16-tray", #"{"kind":"idle"}"#),
        ("17-idle-result", #"{"kind":"idle"}"#),
        ("18-working-stop", #"{"kind":"working","status":"Searching the web","actions":[{"id":"stop","label":"Stop"}]}"#),
        ("19-speaking-stop", #"{"kind":"speaking","title":"3 meetings tomorrow","detail":"Design review clashes with the 1:1","actions":[{"id":"stop","label":"Stop"}]}"#),
        ("20-job-result", #"{"kind":"speaking","title":"AI agent news brief ready","detail":"Banks flag unauthorized agents in accounts","actions":[{"id":"open:j1","label":"Open","style":"primary"}]}"#),
    ]

    /// Jobs (and whether the tray is open) for the samples that need them.
    static let jobSamples: [String: (String, Bool)] = [
        "14-idle-jobs": (#"{"type":"jobs","running":2,"progress":0.4,"items":[{"id":"a","title":"Drafting replies to Ali","status":"running"}]}"#, false),
        "15-idle-needs-you": (#"{"type":"jobs","running":1,"progress":0.4,"items":[{"id":"b","title":"Book Room 4","status":"needs_you"}]}"#, false),
        "17-idle-result": (#"{"type":"jobs","running":0,"progress":0,"items":[{"id":"c","title":"AI agent news","status":"done"}]}"#, false),
        "16-tray": (#"{"type":"jobs","running":2,"progress":0.5,"items":[{"id":"b","title":"Book Room 4 for Thursday","status":"needs_you","detail":"Room 4, 2–3pm. Book it?"},{"id":"a","title":"Find flights to Lisbon","status":"running","detail":"Comparing fares on kayak.com","progress":0.6,"watchable":true},{"id":"c","title":"Linear triage","status":"done","detail":"3 issues updated"},{"id":"d","title":"Summarise the launch doc","status":"failed","detail":"Couldn't open the doc"},{"id":"e","title":"Weekly digest","status":"done"}]}"#, true),
    ]

    static func run(into directory: String) {
        let url = URL(fileURLWithPath: directory, isDirectory: true)
        render(into: url, geometry: NotchGeometry(width: 185, height: 32, isHardware: true))
        render(into: url.appendingPathComponent("no-notch", isDirectory: true), geometry: .fallback)
    }

    private static func render(into url: URL, geometry: NotchGeometry) {
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        for (name, json) in samples {
            let model = NotchModel()
            model.animates = false
            model.geometry = geometry
            // A sample can be a run of states, applied in order ("a|b|c").
            for state in json.components(separatedBy: "}|{").enumerated().map({ index, part in
                let parts = json.components(separatedBy: "}|{").count
                return (index > 0 ? "{" : "") + part + (index < parts - 1 ? "}" : "")
            }) {
                if let message = decodeInbound(#"{"type":"state","state":\#(state)}"#) {
                    model.apply(message)
                }
            }
            if let (jobs, tray) = jobSamples[name], let message = decodeInbound(jobs) {
                model.apply(message)
                if tray { model.setTrayOpen(true) }
            }
            for i in 0..<NotchModel.levelCount {
                let level = 0.25 + 0.6 * abs(sin(Double(i) * 0.7))
                if let message = decodeInbound(#"{"type":"level","value":\#(level)}"#) { model.apply(message) }
            }
            let view = ZStack(alignment: .top) {
                LinearGradient(
                    colors: [Color(red: 0.22, green: 0.27, blue: 0.38), Color(red: 0.42, green: 0.36, blue: 0.48)],
                    startPoint: .top, endPoint: .bottom
                )
                Rectangle().fill(Color.white.opacity(0.18)).frame(height: 32)
                Rectangle().fill(Color.black).frame(width: geometry.width, height: 32)
                NotchRootView(model: model)
                    .padding(.top, geometry.isHardware ? 0 : 32)
            }
            .frame(width: NotchController.canvas.width, height: NotchController.canvas.height)
            let renderer = ImageRenderer(content: view)
            renderer.scale = 2
            guard let image = renderer.nsImage,
                  let tiff = image.tiffRepresentation,
                  let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:])
            else { continue }
            try? png.write(to: url.appendingPathComponent("\(name).png"))
        }
    }
}
