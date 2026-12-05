import CoreAudio
import Foundation

/// Watches where the Mac plays sound and says whether the microphone can hear
/// it. On headphones it can't, so the echo canceller steps aside and the
/// microphone passes through unchanged, as it did before echo cancellation.
///
/// Headphones: Bluetooth output (AirPods, headsets) and the built-in headphone
/// jack. Everything else (the MacBook's speakers, a display's speakers, USB,
/// virtual devices) may echo. A Bluetooth speaker is taken for headphones,
/// which leaves its echo as it was before.
final class OutputRouteMonitor {
    private let queue = DispatchQueue(label: "com.collabute.audio.output-route")
    private static let queueKey = DispatchSpecificKey<Void>()
    /// Read and written on `queue`. A listener CoreAudio queued before stop()
    /// may still run after it; it must do nothing.
    private var stopped = false
    private let onChange: (_ echoPossible: Bool, _ description: String) -> Void
    private var watchedDevice: AudioObjectID = 0
    private var defaultDeviceListener: AudioObjectPropertyListenerBlock?
    private var dataSourceListener: AudioObjectPropertyListenerBlock?
    private var lastEchoPossible: Bool?

    init(onChange: @escaping (_ echoPossible: Bool, _ description: String) -> Void) {
        self.onChange = onChange
        queue.setSpecific(key: Self.queueKey, value: ())
    }

    deinit {
        stop()
    }

    func start() {
        let listener: AudioObjectPropertyListenerBlock = { [weak self] _, _ in
            self?.evaluate()
        }
        defaultDeviceListener = listener
        var address = Self.address(kAudioHardwarePropertyDefaultOutputDevice, kAudioObjectPropertyScopeGlobal)
        AudioObjectAddPropertyListenerBlock(AudioObjectID(kAudioObjectSystemObject), &address, queue, listener)
        queue.sync { evaluate() }
    }

    func stop() {
        if let listener = defaultDeviceListener {
            var address = Self.address(kAudioHardwarePropertyDefaultOutputDevice, kAudioObjectPropertyScopeGlobal)
            AudioObjectRemovePropertyListenerBlock(AudioObjectID(kAudioObjectSystemObject), &address, queue, listener)
            defaultDeviceListener = nil
        }
        let finish = { [self] in
            stopped = true
            unwatchDataSource()
        }
        // deinit can run on `queue` (a late listener held the last reference),
        // where queue.sync would trap.
        if DispatchQueue.getSpecific(key: Self.queueKey) != nil {
            finish()
        } else {
            queue.sync(execute: finish)
        }
    }

    /// Runs on `queue`.
    private func evaluate() {
        guard !stopped else { return }
        var device = AudioObjectID(0)
        guard Self.read(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice,
                        kAudioObjectPropertyScopeGlobal, &device) == noErr, device != 0 else {
            report(echoPossible: true, description: "unknown output")
            return
        }
        if device != watchedDevice {
            unwatchDataSource()
            watchDataSource(device)
        }
        let route = Self.describe(device)
        report(echoPossible: !route.isHeadphones, description: route.description)
    }

    private func report(echoPossible: Bool, description: String) {
        guard echoPossible != lastEchoPossible else { return }
        lastEchoPossible = echoPossible
        onChange(echoPossible, description)
    }

    private func watchDataSource(_ device: AudioObjectID) {
        watchedDevice = device
        let listener: AudioObjectPropertyListenerBlock = { [weak self] _, _ in
            self?.evaluate()
        }
        var address = Self.address(kAudioDevicePropertyDataSource, kAudioDevicePropertyScopeOutput)
        if AudioObjectAddPropertyListenerBlock(device, &address, queue, listener) == noErr {
            dataSourceListener = listener
        }
    }

    private func unwatchDataSource() {
        if let listener = dataSourceListener, watchedDevice != 0 {
            var address = Self.address(kAudioDevicePropertyDataSource, kAudioDevicePropertyScopeOutput)
            AudioObjectRemovePropertyListenerBlock(watchedDevice, &address, queue, listener)
        }
        dataSourceListener = nil
        watchedDevice = 0
    }

    struct Route {
        let isHeadphones: Bool
        let description: String
    }

    static func describe(_ device: AudioObjectID) -> Route {
        var transport: UInt32 = 0
        _ = read(device, kAudioDevicePropertyTransportType, kAudioObjectPropertyScopeGlobal, &transport)
        var dataSource: UInt32 = 0
        let hasDataSource = read(device, kAudioDevicePropertyDataSource, kAudioDevicePropertyScopeOutput, &dataSource) == noErr
        let name = deviceName(device)
        let headphones = isHeadphones(transport: transport, dataSource: hasDataSource ? dataSource : nil, name: name)
        return Route(
            isHeadphones: headphones,
            description: "\(name) (\(fourCC(transport))\(hasDataSource ? "/\(fourCC(dataSource))" : ""))"
        )
    }

    static func isHeadphones(transport: UInt32, dataSource: UInt32?, name: String) -> Bool {
        switch transport {
        case kAudioDeviceTransportTypeBluetooth, kAudioDeviceTransportTypeBluetoothLE:
            return true
        case kAudioDeviceTransportTypeBuiltIn:
            // 'hdpn' is the headphone jack; Apple silicon also exposes the jack
            // as its own "External Headphones" device.
            if dataSource == fourCharCode("hdpn") { return true }
            return name.localizedCaseInsensitiveContains("headphone")
        default:
            return false
        }
    }

    private static func deviceName(_ device: AudioObjectID) -> String {
        var address = address(kAudioObjectPropertyName, kAudioObjectPropertyScopeGlobal)
        var name: Unmanaged<CFString>?
        var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
        guard AudioObjectGetPropertyData(device, &address, 0, nil, &size, &name) == noErr,
              let value = name?.takeRetainedValue() else {
            return "device \(device)"
        }
        return value as String
    }

    private static func address(_ selector: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope) -> AudioObjectPropertyAddress {
        AudioObjectPropertyAddress(mSelector: selector, mScope: scope, mElement: kAudioObjectPropertyElementMain)
    }

    private static func read<T>(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector,
                                _ scope: AudioObjectPropertyScope, _ value: inout T) -> OSStatus {
        var address = address(selector, scope)
        var size = UInt32(MemoryLayout<T>.size)
        return AudioObjectGetPropertyData(object, &address, 0, nil, &size, &value)
    }

    static func fourCharCode(_ code: String) -> UInt32 {
        code.utf8.reduce(0) { ($0 << 8) | UInt32($1) }
    }

    private static func fourCC(_ value: UInt32) -> String {
        let bytes = [24, 16, 8, 0].map { UInt8((value >> $0) & 0xff) }
        return String(bytes: bytes, encoding: .ascii)?.trimmingCharacters(in: .whitespaces) ?? "\(value)"
    }
}
