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
        .executableTarget(
            name: "CollabuteAudio",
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
            dependencies: ["CollabuteAudio"]
        ),
        .testTarget(
            name: "SpeakerDetectionTests",
            dependencies: ["SpeakerDetection"]
        )
    ]
)
