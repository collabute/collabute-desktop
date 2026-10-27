import CoreAudio
import Foundation

/// Watches the default output device and tells Electron whether it's
/// headphones, so "speak replies only with headphones" can follow AirPods
/// coming and going: `{"type":"audioRoute","headphones":true,"name":"AirPods Pro"}`.
final class AudioRouteWatch {
    private var watchedDevice = AudioObjectID(kAudioObjectUnknown)
    private var lastReported: (Bool, String)?

    func start() {
        var address = AudioObjectPropertyAddress(
            mSelector: kAudioHardwarePropertyDefaultOutputDevice,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        AudioObjectAddPropertyListenerBlock(AudioObjectID(kAudioObjectSystemObject), &address, .main) { [weak self] _, _ in
            self?.refresh()
        }
        refresh()
    }

    private func refresh() {
        let device = Self.defaultOutputDevice()
        if device != watchedDevice, device != kAudioObjectUnknown {
            watchedDevice = device
            // Built-in output switches between speakers and the jack.
            var source = AudioObjectPropertyAddress(
                mSelector: kAudioDevicePropertyDataSource,
                mScope: kAudioDevicePropertyScopeOutput,
                mElement: kAudioObjectPropertyElementMain
            )
            AudioObjectAddPropertyListenerBlock(device, &source, .main) { [weak self] _, _ in
                self?.refresh()
            }
        }
        let name = Self.name(of: device)
        let headphones = Self.isHeadphones(device, name: name)
        if let last = lastReported, last.0 == headphones, last.1 == name { return }
        lastReported = (headphones, name)
        Outbound.send(["type": "audioRoute", "headphones": headphones, "name": name])
    }

    static func isHeadphones(_ device: AudioObjectID, name: String) -> Bool {
        let transport: UInt32 = property(device, kAudioDevicePropertyTransportType, scope: kAudioObjectPropertyScopeGlobal) ?? 0
        if transport == kAudioDeviceTransportTypeBluetooth || transport == kAudioDeviceTransportTypeBluetoothLE {
            return true
        }
        if transport == kAudioDeviceTransportTypeBuiltIn {
            // 'hdpn': headphones in the jack.
            let source: UInt32 = property(device, kAudioDevicePropertyDataSource, scope: kAudioDevicePropertyScopeOutput) ?? 0
            return source == 0x6864_706E
        }
        return isHeadphoneName(name)
    }

    /// USB and other outputs: only obvious headsets count.
    static func isHeadphoneName(_ name: String) -> Bool {
        let lower = name.lowercased()
        return ["headphone", "headset", "airpods", "buds", "earphone"].contains { lower.contains($0) }
    }

    private static func defaultOutputDevice() -> AudioObjectID {
        property(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice, scope: kAudioObjectPropertyScopeGlobal) ?? AudioObjectID(kAudioObjectUnknown)
    }

    private static func name(of device: AudioObjectID) -> String {
        var address = AudioObjectPropertyAddress(
            mSelector: kAudioObjectPropertyName,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        var value: Unmanaged<CFString>?
        var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
        guard AudioObjectGetPropertyData(device, &address, 0, nil, &size, &value) == noErr,
              let name = value?.takeRetainedValue() else { return "" }
        return name as String
    }

    private static func property<T: FixedWidthInteger>(
        _ object: AudioObjectID,
        _ selector: AudioObjectPropertySelector,
        scope: AudioObjectPropertyScope
    ) -> T? {
        var address = AudioObjectPropertyAddress(mSelector: selector, mScope: scope, mElement: kAudioObjectPropertyElementMain)
        var value = T.zero
        var size = UInt32(MemoryLayout<T>.size)
        guard AudioObjectGetPropertyData(object, &address, 0, nil, &size, &value) == noErr else { return nil }
        return value
    }
}
