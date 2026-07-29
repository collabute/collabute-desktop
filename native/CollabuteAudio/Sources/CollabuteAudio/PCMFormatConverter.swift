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
        let inputFormat = inputBuffer.format
        if inputFormat == outputFormat {
            return inputBuffer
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
            ceil(Double(inputBuffer.frameLength) * sampleRateRatio)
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
                inputStatus.pointee = .endOfStream
                return nil
            }
            suppliedInput = true
            inputStatus.pointee = .haveData
            return inputBuffer
        }

        guard conversionError == nil else {
            return nil
        }
        guard status == .haveData || status == .inputRanDry else {
            return nil
        }
        return outputBuffer
    }
}
