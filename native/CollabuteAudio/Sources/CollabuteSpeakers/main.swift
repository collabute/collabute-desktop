import CoreGraphics
import Foundation
import SpeakerDetection

private struct Command: Decodable {
    let action: String
    let hint: StartHint?
}

private struct Options {
    var print = false
    var app: MeetingApp?
    var selfName: String?
    var dumpDirectory: URL?

    init(_ arguments: [String]) {
        var remaining = arguments.makeIterator()
        while let argument = remaining.next() {
            switch argument {
            case "--print": print = true
            case "--app": app = remaining.next().flatMap(MeetingApp.init(rawValue:))
            case "--self": selfName = remaining.next()
            case "--dump-frames": dumpDirectory = remaining.next().map { URL(fileURLWithPath: $0, isDirectory: true) }
            default: break
            }
        }
    }
}

/// Process CPU use since the previous call, in percent of one core.
private final class CPUMeter {
    private var lastCPU = CPUMeter.cpuSeconds()
    private var lastWall = Date()

    func sample() -> Double {
        let cpu = Self.cpuSeconds()
        let wall = Date()
        defer {
            lastCPU = cpu
            lastWall = wall
        }
        return (cpu - lastCPU) / max(wall.timeIntervalSince(lastWall), 0.001) * 100
    }

    private static func cpuSeconds() -> Double {
        var usage = rusage()
        getrusage(RUSAGE_SELF, &usage)
        let user = Double(usage.ru_utime.tv_sec) + Double(usage.ru_utime.tv_usec) / 1_000_000
        let system = Double(usage.ru_stime.tv_sec) + Double(usage.ru_stime.tv_usec) / 1_000_000
        return user + system
    }
}

if #available(macOS 13.0, *) {
    // This is a bare CLI, so nothing opens the WindowServer (CGS) connection for us.
    // ScreenCaptureKit's window filter asserts in CGS_REQUIRE_INIT without one, so open it
    // on the main thread before the watcher starts capturing a meeting window.
    _ = CGMainDisplayID()

    let options = Options(Array(CommandLine.arguments.dropFirst()))
    if let directory = options.dumpDirectory {
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    }
    let watcher = SpeakerWatcher(dumpDirectory: options.dumpDirectory)

    if options.print {
        Output.readable = true
        let meter = CPUMeter()
        let cpuTimer = DispatchSource.makeTimerSource(queue: .main)
        cpuTimer.schedule(deadline: .now() + 10, repeating: 10)
        cpuTimer.setEventHandler { Output.log("info", String(format: "cpu %.1f%% of one core over the last 10 s", meter.sample())) }
        cpuTimer.resume()
        signal(SIGINT, SIG_IGN)
        let interrupt = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
        interrupt.setEventHandler { watcher.stop { exit(0) } }
        interrupt.resume()
        watcher.start(StartHint(app: options.app, meetingUrl: nil, selfName: options.selfName))
        withExtendedLifetime((cpuTimer, interrupt)) { dispatchMain() }
    }

    DispatchQueue.global(qos: .utility).async {
        let decoder = JSONDecoder()
        while let line = readLine() {
            guard let command = try? decoder.decode(Command.self, from: Data(line.utf8)) else {
                Output.log("error", "Invalid command")
                continue
            }
            switch command.action {
            case "start":
                watcher.start(command.hint ?? StartHint(app: nil, meetingUrl: nil, selfName: nil))
            case "stop":
                watcher.stop()
            default:
                Output.log("error", "Unknown command: \(command.action)")
            }
        }
        watcher.stop { exit(0) }
    }
    dispatchMain()
} else {
    fputs("macOS 13.0 or later required\n", stderr)
    exit(1)
}
