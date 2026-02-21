import Foundation

final class AudioProcessingPipeline {
    private let sampleRate: Int
    private let enableEchoCancellation: Bool
    private let enableNoiseSuppression: Bool
    private let enableAutoGainControl: Bool

    private var recentSystemSamples: [Float] = []
    private let maxSystemSamples: Int

    init(config: CaptureConfig) {
        self.sampleRate = config.sampleRate
        self.enableEchoCancellation = config.enableEchoCancellation
        self.enableNoiseSuppression = config.enableNoiseSuppression
        self.enableAutoGainControl = config.enableAutoGainControl
        self.maxSystemSamples = config.sampleRate * 3
    }

    func ingestSystemAudio(_ data: Data) {
        guard enableEchoCancellation else { return }
        let samples = data.toFloatSamples()
        guard !samples.isEmpty else { return }

        recentSystemSamples.append(contentsOf: samples)
        if recentSystemSamples.count > maxSystemSamples {
            recentSystemSamples.removeFirst(recentSystemSamples.count - maxSystemSamples)
        }
    }

    func processMicrophoneAudio(_ data: Data) -> Data {
        if !enableEchoCancellation && !enableNoiseSuppression && !enableAutoGainControl {
            return data
        }

        var mic = data.toFloatSamples()
        guard !mic.isEmpty else { return data }

        if enableNoiseSuppression {
            for i in 0..<mic.count {
                if abs(mic[i]) < 0.01 {
                    mic[i] = 0
                }
            }
        }

        if enableEchoCancellation {
            let correlation = estimateLoopbackCorrelation(mic: mic)
            if correlation >= 0.72 {
                let attenuation = max(0.15, 0.55 - (correlation - 0.72))
                for i in 0..<mic.count {
                    mic[i] *= attenuation
                }
            }
        }

        if enableAutoGainControl {
            let rms = computeRms(mic)
            if rms > 1e-4 {
                let targetRms: Float = 0.12
                let gain = min(3.0, max(0.6, targetRms / rms))
                for i in 0..<mic.count {
                    mic[i] = max(-1.0, min(1.0, mic[i] * gain))
                }
            }
        }

        return Data(fromFloatSamples: mic)
    }

    private func estimateLoopbackCorrelation(mic: [Float]) -> Float {
        guard recentSystemSamples.count >= 1024 else { return 0 }

        let maxLag = min(sampleRate / 5, recentSystemSamples.count - 1)   // 200ms
        let minLag = min(sampleRate / 25, maxLag)                         // 40ms
        if maxLag <= minLag { return 0 }

        var best: Float = 0
        let lagStep = max(1, sampleRate / 200) // ~5ms

        for lag in stride(from: minLag, through: maxLag, by: lagStep) {
            let start = max(0, recentSystemSamples.count - lag - mic.count)
            let end = min(recentSystemSamples.count, start + mic.count)
            let len = end - start
            if len < 256 { continue }

            var dot: Float = 0
            var micEnergy: Float = 0
            var sysEnergy: Float = 0
            for i in 0..<len {
                let m = mic[i]
                let s = recentSystemSamples[start + i]
                dot += m * s
                micEnergy += m * m
                sysEnergy += s * s
            }

            let denom = sqrt(micEnergy * sysEnergy)
            if denom <= 1e-6 { continue }
            let corr = abs(dot / denom)
            if corr > best {
                best = corr
            }
        }

        return best
    }

    private func computeRms(_ samples: [Float]) -> Float {
        if samples.isEmpty { return 0 }
        var sum: Float = 0
        for sample in samples {
            sum += sample * sample
        }
        return sqrt(sum / Float(samples.count))
    }
}

private extension Data {
    func toFloatSamples() -> [Float] {
        if count == 0 { return [] }
        let sampleCount = count / MemoryLayout<Float>.size
        return withUnsafeBytes { rawBuffer in
            let typed = rawBuffer.bindMemory(to: Float.self)
            return Array(typed.prefix(sampleCount))
        }
    }

    init(fromFloatSamples samples: [Float]) {
        let local = samples
        self = local.withUnsafeBufferPointer { ptr in
            Data(buffer: ptr)
        }
    }
}
