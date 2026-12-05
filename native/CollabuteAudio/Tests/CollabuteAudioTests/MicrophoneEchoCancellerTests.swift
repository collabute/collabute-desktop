import Accelerate
import CoreAudio
import XCTest
@testable import CollabuteAudio

/// Feeds the canceller the way the helper does: system audio in ScreenCaptureKit-
/// sized buffers that arrive late, microphone audio in tap-sized buffers, both
/// stamped with host time.
final class MicrophoneEchoCancellerTests: XCTestCase {
    private let rate = 16_000
    private let start = 1_000.0

    func testRemovesTheEchoOfWhatTheMacPlays() throws {
        let seconds = 10
        let far = speechLike(seconds: seconds, seed: 1)
        let echo = speakerEcho(of: far, delayMs: 30, gainDb: -20)
        let noise = whiteNoise(count: far.count, level: 0.0007, seed: 9)
        let mic = zip(echo, noise).map { $0 + $1 }

        let out = try run(mic: mic, reference: far)

        // After two seconds of convergence, what is left of the echo should
        // sit at least 20 dB under it: down at the room noise.
        let tail = (4 * rate)..<(seconds * rate)
        let echoPower = power(echo, tail)
        let residualPower = power(out.samples, shifted(tail))
        let suppressionDb = 10 * log10(echoPower / residualPower)
        XCTAssertGreaterThan(suppressionDb, 20, "suppressed only \(suppressionDb) dB")
        XCTAssertEqual(out.samples.count, mic.count)
    }

    func testPassesTheMicrophoneThroughUntouchedOnHeadphones() throws {
        // Headphones: the call plays, the microphone hears only the user.
        let far = speechLike(seconds: 6, seed: 1)
        let user = speechLike(seconds: 6, seed: 2).map { $0 * 0.2 }

        let out = try run(mic: user, reference: far, echoPossible: false)

        let range = 0..<(6 * rate - 200)
        XCTAssertGreaterThan(sdr(out.samples, against: user, range), 60)
    }

    func testKeepsTheUserWhileTheCallEchoes() throws {
        // The remote side talks alone for 4 s, then both talk.
        let seconds = 12
        let far = speechLike(seconds: seconds, seed: 1)
        let echo = speakerEcho(of: far, delayMs: 30, gainDb: -20)
        var user = speechLike(seconds: seconds, seed: 2).map { $0 * 0.1 }
        for i in 0..<(4 * rate) { user[i] = 0 }
        let mic = zip(echo, user).map { $0 + $1 }

        let out = try run(mic: mic, reference: far)

        // The user's voice stays (AEC3 may lower it a few dB while both
        // talk) and comes out cleaner than it went in.
        let range = (6 * rate)..<(seconds * rate - 200)
        let rawSdr = sdr(mic, against: user, range, lag: 0)
        let cleanedSdr = sdr(out.samples, against: user, range)
        XCTAssertGreaterThan(cleanedSdr, rawSdr + 3, "raw \(rawSdr) dB, cleaned \(cleanedSdr) dB")
        let kept = 10 * log10(power(out.samples, shifted(range)) / power(user, range))
        XCTAssertGreaterThan(kept, -6, "user's voice dropped \(kept) dB")
    }

    func testTakesBluetoothAndTheHeadphoneJackForHeadphones() {
        let hdpn = OutputRouteMonitor.fourCharCode("hdpn")
        let ispk = OutputRouteMonitor.fourCharCode("ispk")
        XCTAssertTrue(OutputRouteMonitor.isHeadphones(transport: kAudioDeviceTransportTypeBluetooth, dataSource: nil, name: "AirPods Pro"))
        XCTAssertTrue(OutputRouteMonitor.isHeadphones(transport: kAudioDeviceTransportTypeBluetoothLE, dataSource: nil, name: "Headset"))
        XCTAssertTrue(OutputRouteMonitor.isHeadphones(transport: kAudioDeviceTransportTypeBuiltIn, dataSource: hdpn, name: "MacBook Pro Speakers"))
        XCTAssertTrue(OutputRouteMonitor.isHeadphones(transport: kAudioDeviceTransportTypeBuiltIn, dataSource: nil, name: "External Headphones"))
        XCTAssertFalse(OutputRouteMonitor.isHeadphones(transport: kAudioDeviceTransportTypeBuiltIn, dataSource: ispk, name: "MacBook Pro Speakers"))
        XCTAssertFalse(OutputRouteMonitor.isHeadphones(transport: kAudioDeviceTransportTypeDisplayPort, dataSource: nil, name: "BenQ MA270U"))
        XCTAssertFalse(OutputRouteMonitor.isHeadphones(transport: kAudioDeviceTransportTypeVirtual, dataSource: nil, name: "Microsoft Teams Audio"))
        XCTAssertFalse(OutputRouteMonitor.isHeadphones(transport: kAudioDeviceTransportTypeUSB, dataSource: nil, name: "USB Speaker"))
    }

    func testDelaysOutputByTheReportedLatencyAndStampsItBack() throws {
        var mic = [Float](repeating: 0, count: rate)
        mic[4_000] = 0.5
        let out = try run(mic: mic, reference: [Float](repeating: 0, count: rate))

        let peak = out.samples.indices.max { abs(out.samples[$0]) < abs(out.samples[$1]) }!
        XCTAssertEqual(peak, 4_000 + MicrophoneEchoCanceller.processingLatencySamples)
        XCTAssertEqual(
            out.firstHostTime,
            start - Double(MicrophoneEchoCanceller.processingLatencySamples) / Double(rate),
            accuracy: 1e-6
        )
    }

    func testMicrophoneKeepsFlowingWhenSystemAudioStops() throws {
        var delivered = 0
        let canceller = try XCTUnwrap(MicrophoneEchoCanceller(sampleRate: rate) { samples, _ in
            delivered += samples.count
        })
        canceller.setReferenceEnabled(false)
        let mic = speechLike(seconds: 2, seed: 3)
        submitMic(mic, to: canceller, blockSize: 1_600)
        canceller.queue.sync {}
        // Everything but the last partial 10 ms frame goes out without waiting.
        XCTAssertEqual(delivered, mic.count / 160 * 160)
    }

    func testMicrophoneDoesNotWaitLongForAStalledReference() throws {
        var delivered = 0
        let canceller = try XCTUnwrap(MicrophoneEchoCanceller(sampleRate: rate) { samples, _ in
            delivered += samples.count
        })
        // Reference enabled, but no system audio ever arrives.
        let mic = speechLike(seconds: 3, seed: 3)
        submitMic(mic, to: canceller, blockSize: 1_600)
        canceller.queue.sync {}
        // One frame waits out the limit; after that the stall is known and
        // frames go straight through instead of each waiting a second.
        XCTAssertGreaterThanOrEqual(delivered, mic.count - 320)
        canceller.drain()
        XCTAssertEqual(delivered, mic.count)
    }

    func testCatchesUpThroughAStallAndCancelsAgainAfter() throws {
        // System audio flows, stops for 3 s (ScreenCaptureKit stalled), then
        // flows again. The call keeps echoing throughout.
        let seconds = 14
        let far = speechLike(seconds: seconds, seed: 1)
        let echo = speakerEcho(of: far, delayMs: 30, gainDb: -20)
        var delivered = [Float]()
        let canceller = try XCTUnwrap(MicrophoneEchoCanceller(sampleRate: rate) { samples, _ in
            delivered.append(contentsOf: samples)
        })
        let stall = (4 * rate)..<(7 * rate)
        var lagDuringStall = 0
        for offset in stride(from: 0, to: echo.count, by: 1_600) {
            let count = min(1_600, echo.count - offset)
            if !stall.contains(offset) {
                far.withUnsafeBufferPointer {
                    canceller.submitReference($0.baseAddress! + offset, count: count, hostTime: time(offset))
                }
            }
            echo.withUnsafeBufferPointer {
                canceller.submitMicrophone($0.baseAddress! + offset, count: count, hostTime: time(offset))
            }
            if offset == stall.upperBound - 1_600 {
                canceller.queue.sync {}
                lagDuringStall = offset + count - delivered.count
            }
        }
        canceller.drain()

        XCTAssertLessThan(lagDuringStall, rate / 10, "microphone \(lagDuringStall) samples behind late in the stall")
        let tail = (10 * rate)..<(seconds * rate)
        let suppressionDb = 10 * log10(power(echo, tail) / power(delivered, shifted(tail)))
        XCTAssertGreaterThan(suppressionDb, 20, "after the stall suppressed only \(suppressionDb) dB")
    }

    func testOnlyRunsAtSixteenKilohertz() {
        XCTAssertNil(MicrophoneEchoCanceller(sampleRate: 48_000) { _, _ in })
    }

    // MARK: Harness

    private struct Output {
        var samples: [Float] = []
        var firstHostTime = Double.nan
    }

    /// Submits reference and microphone in the order they would reach the
    /// helper: each buffer when its last sample is captured, system audio
    /// 60 ms behind (ScreenCaptureKit delivers late), microphone 10 ms.
    private func run(mic: [Float], reference: [Float], echoPossible: Bool = true) throws -> Output {
        var out = Output()
        let canceller = try XCTUnwrap(MicrophoneEchoCanceller(sampleRate: rate) { samples, hostTime in
            if out.samples.isEmpty { out.firstHostTime = hostTime }
            out.samples.append(contentsOf: samples)
        })
        canceller.setEchoPossible(echoPossible)

        enum Event { case reference(Int, Int), mic(Int, Int) }
        var events: [(arrival: Double, event: Event)] = []
        for offset in stride(from: 0, to: reference.count, by: 1_024) {
            let count = min(1_024, reference.count - offset)
            events.append((time(offset + count) + 0.06, .reference(offset, count)))
        }
        for offset in stride(from: 0, to: mic.count, by: 1_600) {
            let count = min(1_600, mic.count - offset)
            events.append((time(offset + count) + 0.01, .mic(offset, count)))
        }
        for (_, event) in events.sorted(by: { $0.arrival < $1.arrival }) {
            switch event {
            case let .reference(offset, count):
                reference.withUnsafeBufferPointer {
                    canceller.submitReference($0.baseAddress! + offset, count: count, hostTime: time(offset))
                }
            case let .mic(offset, count):
                mic.withUnsafeBufferPointer {
                    canceller.submitMicrophone($0.baseAddress! + offset, count: count, hostTime: time(offset))
                }
            }
        }
        canceller.drain()
        return out
    }

    private func submitMic(_ mic: [Float], to canceller: MicrophoneEchoCanceller, blockSize: Int) {
        for offset in stride(from: 0, to: mic.count, by: blockSize) {
            let count = min(blockSize, mic.count - offset)
            mic.withUnsafeBufferPointer {
                canceller.submitMicrophone($0.baseAddress! + offset, count: count, hostTime: time(offset))
            }
        }
    }

    private func time(_ sample: Int) -> Double { start + Double(sample) / Double(rate) }

    private func shifted(_ range: Range<Int>) -> Range<Int> {
        let lag = MicrophoneEchoCanceller.processingLatencySamples
        return (range.lowerBound + lag)..<(range.upperBound + lag)
    }

    // MARK: Signals

    /// Syllable-paced, formant-shaped noise with pauses: close enough to
    /// speech for an echo canceller, and deterministic.
    private func speechLike(seconds: Int, seed: UInt32) -> [Float] {
        var rng = seed &* 2_654_435_761
        func next() -> Float {
            rng = rng &* 1_664_525 &+ 1_013_904_223
            return Float(rng >> 8) / 8_388_608 - 1
        }
        let count = seconds * rate
        var out = [Float](repeating: 0, count: count)
        var y1: Float = 0, y2: Float = 0
        var formant: Float = 500
        for i in 0..<count {
            if i % 1_600 == 0 { formant = 300 + 1_800 * abs(next()) }
            let w = 2 * Float.pi * formant / Float(rate)
            let r: Float = 0.97
            let y = next() + 2 * r * cos(w) * y1 - r * r * y2
            y2 = y1; y1 = y
            let t = Float(i) / Float(rate)
            let syllable = max(0, sin(2 * Float.pi * 3.3 * t + Float(seed)))
            let phrase: Float = (Int(t / 1.7) + Int(seed)) % 4 == 3 ? 0 : 1
            out[i] = y * 0.02 * syllable * phrase
        }
        return out
    }

    /// A laptop speaker and room: mild distortion, low cut, reflections,
    /// a decaying tail.
    private func speakerEcho(of far: [Float], delayMs: Int, gainDb: Float) -> [Float] {
        var driven = far.map { tanh(2.5 * $0) / 2.5 }
        var previousIn: Float = 0, previousOut: Float = 0
        for i in driven.indices {
            let x = driven[i]
            let y = 0.95 * (previousOut + x - previousIn)
            previousIn = x; previousOut = y
            driven[i] = y
        }
        var impulse = [Float](repeating: 0, count: 2_400)
        impulse[0] = 1; impulse[37] = -0.45; impulse[90] = 0.3; impulse[171] = -0.2
        var rng: UInt32 = 77
        for i in 200..<impulse.count {
            rng = rng &* 1_664_525 &+ 1_013_904_223
            impulse[i] = 0.05 * (Float(rng >> 8) / 8_388_608 - 1) * exp(-Float(i - 200) / 960)
        }
        let delay = delayMs * rate / 1_000
        // echo[i] = sum_k impulse[k] * driven[i - delay - k], via vDSP's correlation
        // over a zero-padded input and a reversed kernel.
        let padded = [Float](repeating: 0, count: delay + impulse.count - 1) + driven
        let kernel = Array(impulse.reversed())
        var echo = [Float](repeating: 0, count: far.count)
        vDSP_conv(padded, 1, kernel, 1, &echo, 1, vDSP_Length(far.count), vDSP_Length(kernel.count))
        let scale = Float(pow(10, Double(gainDb) / 20) * sqrt(power(far, 0..<far.count) / power(echo, 0..<echo.count)))
        return echo.map { $0 * scale }
    }

    private func whiteNoise(count: Int, level: Float, seed: UInt32) -> [Float] {
        var rng = seed
        return (0..<count).map { _ in
            rng = rng &* 1_664_525 &+ 1_013_904_223
            return level * (Float(rng >> 8) / 8_388_608 - 1)
        }
    }

    private func power(_ x: [Float], _ range: Range<Int>) -> Double {
        var sum = 0.0
        for i in range where i < x.count { sum += Double(x[i]) * Double(x[i]) }
        return sum / Double(range.count)
    }

    /// Signal-to-distortion of `out` against `target`, with `out` read
    /// `lag` samples later (the canceller's latency by default).
    private func sdr(
        _ out: [Float],
        against target: [Float],
        _ range: Range<Int>,
        lag: Int = MicrophoneEchoCanceller.processingLatencySamples
    ) -> Double {
        var signal = 0.0, error = 0.0
        for i in range {
            let t = Double(target[i])
            let e = Double(out[i + lag]) - t
            signal += t * t; error += e * e
        }
        return 10 * log10(signal / error)
    }
}
