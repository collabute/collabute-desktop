// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "CollabuteAudio",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "collabute-audio", targets: ["CollabuteAudio"])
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
        .testTarget(
            name: "CollabuteAudioTests",
            dependencies: ["CollabuteAudio"]
        )
    ]
)
