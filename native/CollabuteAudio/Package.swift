// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "CollabuteAudio",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "collabute-audio", targets: ["CollabuteAudio"]),
        .executable(name: "collabute-speakers", targets: ["CollabuteSpeakers"])
    ],
    targets: [
        // WebRTC's AEC3 echo canceller, vendored by scripts/vendor-webrtc-aec3.sh.
        .target(
            name: "CollabuteAEC3",
            exclude: ["LICENSE-webrtc", "PATENTS-webrtc", "LICENSE-abseil", "README.md"],
            cSettings: [
                .headerSearchPath("webrtc"),
                .headerSearchPath("."),
                .define("WEBRTC_POSIX"),
                .define("WEBRTC_MAC"),
                .define("WEBRTC_LIBRARY_IMPL"),
                .define("WEBRTC_APM_DEBUG_DUMP", to: "0"),
                // SwiftPM doesn't define NDEBUG for -c release. Without it
                // WebRTC's DCHECKs (which abort) and its stderr logging stay on.
                .define("NDEBUG", .when(configuration: .release)),
            ],
            cxxSettings: [
                .headerSearchPath("webrtc"),
                .headerSearchPath("."),
                .define("WEBRTC_POSIX"),
                .define("WEBRTC_MAC"),
                .define("WEBRTC_LIBRARY_IMPL"),
                .define("WEBRTC_APM_DEBUG_DUMP", to: "0"),
                .define("NDEBUG", .when(configuration: .release)),
            ],
            linkerSettings: [
                .linkedFramework("CoreFoundation"),
            ]
        ),
        .executableTarget(
            name: "CollabuteAudio",
            dependencies: ["CollabuteAEC3"],
            linkerSettings: [
                .linkedFramework("ScreenCaptureKit"),
                .linkedFramework("AVFoundation"),
                .linkedFramework("CoreAudio"),
                .linkedFramework("CoreMedia"),
                .linkedFramework("AudioToolbox"),
                .linkedFramework("Foundation"),
            ]
        ),
        .target(
            name: "SpeakerDetection",
            linkerSettings: [
                .linkedFramework("CoreGraphics"),
                .linkedFramework("Vision"),
            ]
        ),
        .executableTarget(
            name: "CollabuteSpeakers",
            dependencies: ["SpeakerDetection"],
            linkerSettings: [
                .linkedFramework("ScreenCaptureKit"),
                .linkedFramework("CoreMedia"),
                .linkedFramework("VideoToolbox"),
                .linkedFramework("ImageIO"),
            ]
        ),
        .testTarget(
            name: "CollabuteAudioTests",
            dependencies: ["CollabuteAudio", "CollabuteAEC3"]
        ),
        .testTarget(
            name: "SpeakerDetectionTests",
            dependencies: ["SpeakerDetection"]
        )
    ],
    cxxLanguageStandard: .cxx17
)
