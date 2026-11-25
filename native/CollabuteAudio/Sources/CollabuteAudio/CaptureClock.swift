import Foundation
import QuartzCore

enum CaptureClock {
    /// Maps a host-clock time (CACurrentMediaTime, AVAudioTime host time,
    /// ScreenCaptureKit sample timestamps) to epoch milliseconds on the wall clock.
    static func epochMilliseconds(hostSeconds: Double) -> Double {
        ((Date().timeIntervalSince1970 - (CACurrentMediaTime() - hostSeconds)) * 1000).rounded()
    }
}
