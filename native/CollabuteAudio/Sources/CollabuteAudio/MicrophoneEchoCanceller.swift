import CollabuteAEC3
import Foundation
import QuartzCore

/// Removes what the Mac plays (the meeting's other voices, captured as system
/// audio) from the microphone before the microphone is transcribed.
///
/// On laptop speakers the microphone hears the call, and without this every
/// remote sentence came back a second time as the local user's. The canceller
/// is WebRTC's AEC3, the one Chrome runs for Meet, fed with the system audio
/// as its reference. Apple's voice processing was tried before and reverted:
/// it turns every other app down and can weaken the meeting app's own mic.
/// This touches nothing outside this process.
///
/// Both streams carry host-clock timestamps, so each 10 ms microphone frame is
/// paired with the reference from the same moment, `referenceLeadSeconds`
/// ahead. AEC3 finds the remaining speaker-to-mic delay itself (it handled
/// 0-400 ms in simulation, which covers Bluetooth speakers).
///
/// The microphone never waits long and is never dropped: a frame whose
/// reference has not arrived within `maxReferenceWaitSeconds` is processed
/// against silence, which leaves it unchanged. With no echo in the reference
/// (headphones, nothing playing) AEC3 leaves the microphone as it was.
///
/// All work runs on one serial queue; `deliver` is called on that queue.
final class MicrophoneEchoCanceller {
    typealias Deliver = (UnsafeBufferPointer<Float>, _ hostTime: Double) -> Void

    /// AEC3 at 16 kHz returns each sample 128 samples (8 ms) later. Output
    /// timestamps are moved back by this much so they still name the moment
    /// the sound was captured. Pinned by MicrophoneEchoCancellerTests.
    static let processingLatencySamples = 128
    static let supportedSampleRate = 16_000
    /// The reference is handed to AEC3 this far ahead of the microphone, so it
    /// always leads its echo even if ScreenCaptureKit stamps it a little late.
    /// AEC3 measures the rest of the delay itself.
    static let defaultReferenceLeadSeconds = 0.1
    /// How long a microphone frame waits for its reference before it is
    /// processed against silence.
    static let defaultMaxReferenceWaitSeconds = 1.0

    let sampleRate: Int
    let queue = DispatchQueue(label: "com.collabute.audio.echo-canceller", qos: .userInteractive)

    private let aec: OpaquePointer
    private let frameSize: Int
    private let leadSamples: Int
    private let maxWaitSamples: Int
    /// Timestamps a little off the running sample count are treated as the
    /// same stream, so clock jitter does not chop the audio.
    private let continuityToleranceSamples: Int
    private let deliver: Deliver

    // Reference: a ring indexed by absolute sample position (host seconds x rate).
    private var ring: [Float]
    private var referenceEnd: Int64?
    private var referenceStart: Int64 = .max
    private var referenceEnabled = true
    /// Set when a frame gave up waiting for its reference. Until the reference
    /// catches up again, frames go out at once instead of each waiting the
    /// full `maxWaitSamples`, so a stalled system stream can't hold the
    /// microphone back for the rest of the meeting.
    private var referenceStalled = false
    /// False on headphones: the microphone can't hear the call, so it passes
    /// through unchanged (AEC3 with a silent reference is a pure 8 ms delay).
    private var echoPossible = true

    // Microphone samples waiting for their reference.
    private var pending: [Float] = []
    private var pendingStart: Int64 = 0
    private var micExpectedNext: Int64?

    private var renderFrame: [Float]
    private var outputFrame: [Float]

    private(set) var stats = Stats()
    private var lastStatsLogFrame = 0

    struct Stats {
        var framesWithReference = 0
        var framesWithoutReference = 0
        var framesOnHeadphones = 0
        var referenceGaps = 0
        var referenceStalls = 0
        var microphoneResyncs = 0
    }

    init?(
        sampleRate: Int,
        referenceLeadSeconds: Double = MicrophoneEchoCanceller.defaultReferenceLeadSeconds,
        maxReferenceWaitSeconds: Double = MicrophoneEchoCanceller.defaultMaxReferenceWaitSeconds,
        deliver: @escaping Deliver
    ) {
        guard sampleRate == Self.supportedSampleRate, let aec = cl_aec_create(Int32(sampleRate)) else {
            return nil
        }
        self.aec = aec
        self.sampleRate = sampleRate
        self.frameSize = Int(cl_aec_frame_size(aec))
        self.leadSamples = Int((referenceLeadSeconds * Double(sampleRate)).rounded())
        self.maxWaitSamples = Int((maxReferenceWaitSeconds * Double(sampleRate)).rounded())
        self.continuityToleranceSamples = sampleRate / 200
        self.deliver = deliver
        self.ring = [Float](repeating: 0, count: sampleRate * 4)
        self.renderFrame = [Float](repeating: 0, count: frameSize)
        self.outputFrame = [Float](repeating: 0, count: frameSize)
    }

    deinit {
        cl_aec_destroy(aec)
    }

    // MARK: Input

    /// System audio, mono at `sampleRate`, whose first sample played at `hostTime`.
    func submitReference(_ samples: UnsafePointer<Float>, count: Int, hostTime: Double) {
        guard count > 0 else { return }
        let copy = Array(UnsafeBufferPointer(start: samples, count: count))
        let time = hostTime.isFinite ? hostTime : CACurrentMediaTime()
        queue.async { [self] in
            writeReference(copy, at: sampleIndex(time))
            processReadyFrames(force: false)
        }
    }

    /// Microphone audio, mono at `sampleRate`, whose first sample was captured at `hostTime`.
    func submitMicrophone(_ samples: UnsafePointer<Float>, count: Int, hostTime: Double) {
        guard count > 0 else { return }
        let copy = Array(UnsafeBufferPointer(start: samples, count: count))
        let time = hostTime.isFinite ? hostTime : CACurrentMediaTime()
        queue.async { [self] in
            appendMicrophone(copy, at: sampleIndex(time))
            processReadyFrames(force: false)
        }
    }

    /// Stops waiting for the reference (system audio capture stopped). The
    /// microphone keeps flowing through AEC3 against silence, unchanged, so
    /// the stream has no seam if the reference comes back.
    func setReferenceEnabled(_ enabled: Bool) {
        queue.async { [self] in
            referenceEnabled = enabled
            if !enabled {
                referenceEnd = nil
                referenceStart = .max
                ring.withUnsafeMutableBufferPointer { $0.update(repeating: 0) }
            }
            processReadyFrames(force: false)
        }
    }

    /// Whether what the Mac plays can reach the microphone (false on headphones).
    func setEchoPossible(_ possible: Bool) {
        queue.async { [self] in
            echoPossible = possible
            processReadyFrames(force: false)
        }
    }

    /// Processes everything still waiting, padding the last partial frame,
    /// then runs `then` on the canceller's queue. Blocks until done.
    func drain(then: () -> Void = {}) {
        queue.sync {
            processReadyFrames(force: true)
            if !pending.isEmpty {
                let real = pending.count
                pending.append(contentsOf: [Float](repeating: 0, count: frameSize - real))
                processFrame(deliverCount: real)
            }
            then()
        }
    }

    // MARK: Internals (queue only)

    private func sampleIndex(_ hostTime: Double) -> Int64 {
        Int64((hostTime * Double(sampleRate)).rounded())
    }

    private func writeReference(_ samples: [Float], at timestampIndex: Int64) {
        guard referenceEnabled else { return }
        var start = timestampIndex
        if let end = referenceEnd {
            let drift = start - end
            if abs(drift) <= Int64(continuityToleranceSamples) {
                start = end
            } else if drift > 0 {
                // Nothing was delivered for a while: that stretch played silence.
                stats.referenceGaps += 1
                zeroRing(from: end, to: start)
            }
        } else {
            referenceStart = start
        }
        let capacity = ring.count
        ring.withUnsafeMutableBufferPointer { buffer in
            for (offset, sample) in samples.enumerated() {
                buffer[Int((start + Int64(offset)).modulo(capacity))] = sample
            }
        }
        let newEnd = start + Int64(samples.count)
        referenceEnd = max(referenceEnd ?? newEnd, newEnd)
        referenceStart = min(referenceStart, start)
    }

    private func zeroRing(from: Int64, to: Int64) {
        let count = min(to - from, Int64(ring.count))
        guard count > 0 else { return }
        let capacity = ring.count
        let begin = to - count
        ring.withUnsafeMutableBufferPointer { buffer in
            for index in begin..<to {
                buffer[Int(index.modulo(capacity))] = 0
            }
        }
    }

    private func appendMicrophone(_ samples: [Float], at timestampIndex: Int64) {
        if let expected = micExpectedNext {
            if abs(timestampIndex - expected) > Int64(sampleRate / 50) {
                // The microphone's clock jumped (device change, dropped
                // buffers). Re-anchor; AEC3 re-finds the delay.
                stats.microphoneResyncs += 1
                pendingStart = timestampIndex - Int64(pending.count)
            }
        } else {
            pendingStart = timestampIndex - Int64(pending.count)
        }
        pending.append(contentsOf: samples)
        micExpectedNext = pendingStart + Int64(pending.count)
    }

    private func processReadyFrames(force: Bool) {
        while pending.count >= frameSize {
            let needed = pendingStart + Int64(leadSamples + frameSize)
            let newestMic = pendingStart + Int64(pending.count)
            let referenceEndIndex = referenceEnd ?? .min
            let referenceReady = referenceEnabled && referenceEndIndex >= needed
            if referenceStalled && referenceEndIndex >= pendingStart - Int64(maxWaitSamples / 2) {
                // The reference is flowing near the microphone again: wait for it.
                referenceStalled = false
            }
            let waitedTooLong = newestMic - (pendingStart + Int64(frameSize)) >= Int64(maxWaitSamples)
            if waitedTooLong && !referenceReady && !referenceStalled && referenceEnabled && echoPossible {
                referenceStalled = true
                stats.referenceStalls += 1
            }
            guard force || !referenceEnabled || !echoPossible || referenceReady || waitedTooLong || referenceStalled
            else { return }
            processFrame(deliverCount: frameSize)
        }
    }

    private func processFrame(deliverCount: Int) {
        if echoPossible {
            let renderStart = pendingStart + Int64(leadSamples)
            if fillRenderFrame(from: renderStart) {
                stats.framesWithReference += 1
            } else {
                stats.framesWithoutReference += 1
            }
        } else {
            renderFrame.withUnsafeMutableBufferPointer { $0.update(repeating: 0) }
            stats.framesOnHeadphones += 1
        }

        pending.withUnsafeBufferPointer { mic in
            renderFrame.withUnsafeBufferPointer { render in
                outputFrame.withUnsafeMutableBufferPointer { out in
                    cl_aec_process_frame(aec, render.baseAddress, mic.baseAddress, out.baseAddress)
                }
            }
        }

        let hostTime = Double(pendingStart - Int64(Self.processingLatencySamples)) / Double(sampleRate)
        outputFrame.withUnsafeBufferPointer { out in
            deliver(UnsafeBufferPointer(rebasing: out[0..<deliverCount]), hostTime)
        }

        pending.removeFirst(min(frameSize, pending.count))
        pendingStart += Int64(frameSize)
        logStatsIfDue()
    }

    /// Copies the reference for [start, start + frameSize) into renderFrame,
    /// silence where none was captured. Returns whether any of it was real.
    private func fillRenderFrame(from start: Int64) -> Bool {
        guard referenceEnabled, let end = referenceEnd else {
            renderFrame.withUnsafeMutableBufferPointer { $0.update(repeating: 0) }
            return false
        }
        let oldest = max(referenceStart, end - Int64(ring.count))
        let capacity = ring.count
        var any = false
        ring.withUnsafeBufferPointer { buffer in
            for offset in 0..<frameSize {
                let index = start + Int64(offset)
                if index >= oldest && index < end {
                    renderFrame[offset] = buffer[Int(index.modulo(capacity))]
                    any = true
                } else {
                    renderFrame[offset] = 0
                }
            }
        }
        return any
    }

    private func logStatsIfDue() {
        let frames = stats.framesWithReference + stats.framesWithoutReference + stats.framesOnHeadphones
        // Every 30 s of microphone audio.
        guard frames - lastStatsLogFrame >= 3_000 else { return }
        lastStatsLogFrame = frames
        var erl = 0.0, erle = 0.0
        var delayMs: Int32 = 0
        cl_aec_get_metrics(aec, &erl, &erle, &delayMs)
        Logger.info(
            "Echo canceller: delay \(delayMs) ms, ERL \(String(format: "%.1f", erl)) dB, " +
            "ERLE \(String(format: "%.1f", erle)) dB, frames with reference \(stats.framesWithReference), " +
            "without \(stats.framesWithoutReference), on headphones \(stats.framesOnHeadphones), reference gaps \(stats.referenceGaps), " +
            "mic resyncs \(stats.microphoneResyncs)"
        )
    }
}

private extension Int64 {
    func modulo(_ divisor: Int) -> Int64 {
        let d = Int64(divisor)
        let r = self % d
        return r >= 0 ? r : r + d
    }
}

/// Forwards system audio to the current echo canceller. Captures restart
/// independently mid-meeting, so the system capture holds this router rather
/// than a canceller that may be replaced.
final class EchoReferenceRouter {
    private let lock = NSLock()
    private weak var _target: MicrophoneEchoCanceller?
    private var echoPossible = true

    /// A new canceller takes the last known output route.
    var target: MicrophoneEchoCanceller? {
        get { lock.lock(); defer { lock.unlock() }; return _target }
        set {
            lock.lock()
            _target = newValue
            let possible = echoPossible
            lock.unlock()
            newValue?.setEchoPossible(possible)
        }
    }

    func setEchoPossible(_ possible: Bool) {
        lock.lock()
        echoPossible = possible
        let target = _target
        lock.unlock()
        target?.setEchoPossible(possible)
    }

    func forward(_ samples: UnsafePointer<Float>, count: Int, hostTime: Double) {
        target?.submitReference(samples, count: count, hostTime: hostTime)
    }
}
