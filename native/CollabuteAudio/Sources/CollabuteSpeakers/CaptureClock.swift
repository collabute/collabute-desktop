import Foundation
import QuartzCore

enum CaptureClock {
    /// Maps a host-clock time (CACurrentMediaTime, sample buffer timestamps)
    /// to epoch milliseconds on the wall clock.
    static func epochMilliseconds(hostSeconds: Double) -> Int64 {
        Int64(((Date().timeIntervalSince1970 - (CACurrentMediaTime() - hostSeconds)) * 1000).rounded())
    }

    static func nowMilliseconds() -> Int64 {
        Int64((Date().timeIntervalSince1970 * 1000).rounded())
    }
}
