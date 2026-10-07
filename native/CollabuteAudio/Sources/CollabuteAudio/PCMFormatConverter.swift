import AVFoundation
import Foundation

final class PCMFormatConverter {
    let outputFormat: AVAudioFormat

    private var converter: AVAudioConverter?
    private var converterInputFormat: AVAudioFormat?

    init(sampleRate: Double, channels: AVAudioChannelCount = 1) {
        outputFormat = AVAudioFormat(
            commonFormat: .pcmFormatFloat32,
            sampleRate: sampleRate,
            channels: channels,
            interleaved: false
        )!
    }

    func convert(_ inputBuffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
        let sourceBuffer = isolateLoudestMono(inputBuffer)
        let inputFormat = sourceBuffer.format
        if inputFormat == outputFormat {
            return sourceBuffer
        }

        if converter == nil || converterInputFormat != inputFormat {
            converter = AVAudioConverter(from: inputFormat, to: outputFormat)
            converterInputFormat = inputFormat
        }

        guard let converter else {
            return nil
        }

        let sampleRateRatio = outputFormat.sampleRate / inputFormat.sampleRate
        let capacity = AVAudioFrameCount(
            ceil(Double(sourceBuffer.frameLength) * sampleRateRatio)
        ) + 1
        guard let outputBuffer = AVAudioPCMBuffer(
            pcmFormat: outputFormat,
            frameCapacity: capacity
        ) else {
            return nil
        }

        var suppliedInput = false
        var conversionError: NSError?
        let status = converter.convert(
            to: outputBuffer,
            error: &conversionError
        ) { _, inputStatus in
            if suppliedInput {
                // Keep the converter in a live stream. endOfStream + reset()
                // cold-starts the resampler on every tap and yields silence.
                inputStatus.pointee = .noDataNow
                return nil
            }
            suppliedInput = true
            inputStatus.pointee = .haveData
            return sourceBuffer
        }

        guard conversionError == nil else {
            return nil
        }
        guard status == .haveData || status == .inputRanDry else {
            return nil
        }
        return outputBuffer
    }

    /// Stereo / multi-channel taps often carry the voice on one channel and
    /// silence on the others. Averaging those in AVAudioConverter crushes RMS.
    private func isolateLoudestMono(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer {
        let channelCount = Int(buffer.format.channelCount)
        guard
            channelCount > 1,
            !buffer.format.isInterleaved,
            let channels = buffer.floatChannelData
        else {
            return buffer
        }

        let frames = Int(buffer.frameLength)
        guard frames > 0 else {
            return buffer
        }

        var loudestChannel = 0
        var loudestPeak: Float = -1
        for channel in 0..<channelCount {
            var peak: Float = 0
            let samples = channels[channel]
            for index in 0..<frames {
                peak = max(peak, abs(samples[index]))
            }
            if peak > loudestPeak {
                loudestPeak = peak
                loudestChannel = channel
            }
        }

        guard loudestPeak > 0.000_01 else {
            return buffer
        }

        guard
            let monoFormat = AVAudioFormat(
                commonFormat: .pcmFormatFloat32,
                sampleRate: buffer.format.sampleRate,
                channels: 1,
                interleaved: false
            ),
            let mono = AVAudioPCMBuffer(
                pcmFormat: monoFormat,
                frameCapacity: buffer.frameLength
            ),
            let destination = mono.floatChannelData?[0]
        else {
            return buffer
        }

        mono.frameLength = buffer.frameLength
        destination.update(from: channels[loudestChannel], count: frames)
        return mono
    }
}
