import AVFoundation
import XCTest
@testable import CollabuteAudio

final class PCMFormatConverterTests: XCTestCase {
    func testPreservesAlreadyNormalizedSilentFrames() throws {
        let inputFormat = try XCTUnwrap(
            AVAudioFormat(
                commonFormat: .pcmFormatFloat32,
                sampleRate: 16_000,
                channels: 1,
                interleaved: false
            )
        )
        let inputBuffer = try XCTUnwrap(
            AVAudioPCMBuffer(pcmFormat: inputFormat, frameCapacity: 320)
        )
        inputBuffer.frameLength = 320

        let converter = PCMFormatConverter(sampleRate: 16_000)
        let outputBuffer = try XCTUnwrap(converter.convert(inputBuffer))

        XCTAssertEqual(outputBuffer.frameLength, inputBuffer.frameLength)
    }

    func testPassesThroughAlreadyNormalizedSignal() throws {
        let inputFormat = try XCTUnwrap(
            AVAudioFormat(
                commonFormat: .pcmFormatFloat32,
                sampleRate: 16_000,
                channels: 1,
                interleaved: false
            )
        )
        let inputBuffer = try XCTUnwrap(
            AVAudioPCMBuffer(pcmFormat: inputFormat, frameCapacity: 1_600)
        )
        inputBuffer.frameLength = 1_600

        let input = try XCTUnwrap(inputBuffer.floatChannelData?[0])
        for frame in 0..<Int(inputBuffer.frameLength) {
            input[frame] = Float(sin(2 * Double.pi * 440 * Double(frame) / 16_000)) * 0.5
        }

        let converter = PCMFormatConverter(sampleRate: 16_000)
        let outputBuffer = try XCTUnwrap(converter.convert(inputBuffer))
        let output = try XCTUnwrap(outputBuffer.floatChannelData?[0])

        XCTAssertIdentical(outputBuffer, inputBuffer)
        XCTAssertEqual(outputBuffer.frameLength, inputBuffer.frameLength)
        XCTAssertEqual(output[400], input[400], accuracy: 0.000_001)
    }

    func testConvertsStereo48KHzSignalToMono16KHzFloat32() throws {
        let inputFormat = try XCTUnwrap(
            AVAudioFormat(
                commonFormat: .pcmFormatFloat32,
                sampleRate: 48_000,
                channels: 2,
                interleaved: false
            )
        )
        let inputBuffer = try XCTUnwrap(
            AVAudioPCMBuffer(pcmFormat: inputFormat, frameCapacity: 4_800)
        )
        inputBuffer.frameLength = 4_800

        let left = try XCTUnwrap(inputBuffer.floatChannelData?[0])
        let right = try XCTUnwrap(inputBuffer.floatChannelData?[1])
        for frame in 0..<Int(inputBuffer.frameLength) {
            let sample = Float(sin(2 * Double.pi * 440 * Double(frame) / 48_000))
            left[frame] = sample * 0.5
            right[frame] = sample * 0.5
        }

        let converter = PCMFormatConverter(sampleRate: 16_000)
        let outputBuffer = try XCTUnwrap(converter.convert(inputBuffer))
        let output = try XCTUnwrap(outputBuffer.floatChannelData?[0])

        XCTAssertEqual(outputBuffer.format.sampleRate, 16_000)
        XCTAssertEqual(outputBuffer.format.channelCount, 1)
        XCTAssertGreaterThan(outputBuffer.frameLength, 1_590)
        XCTAssertLessThan(outputBuffer.frameLength, 1_610)

        var peak: Float = 0
        for frame in 0..<Int(outputBuffer.frameLength) {
            peak = max(peak, abs(output[frame]))
        }
        XCTAssertGreaterThan(peak, 0.4)
    }
}
