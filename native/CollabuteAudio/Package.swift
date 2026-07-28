// swift-tools-version:5.9
import PackageDescription

let whisperBuildDir = "../whisper-cpp/build"

let package = Package(
    name: "CollabuteAudio",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "collabute-audio", targets: ["CollabuteAudio"])
    ],
    targets: [
        .target(
            name: "CWhisperBridge",
            cSettings: [
                .define("GGML_USE_METAL"),
            ]
        ),
        .executableTarget(
            name: "CollabuteAudio",
            dependencies: ["CWhisperBridge"],
            linkerSettings: [
                .linkedFramework("ScreenCaptureKit"),
                .linkedFramework("AVFoundation"),
                .linkedFramework("CoreAudio"),
                .linkedFramework("CoreMedia"),
                .linkedFramework("AudioToolbox"),
                .linkedFramework("Metal"),
                .linkedFramework("Foundation"),
                .linkedLibrary("whisper"),
                .linkedLibrary("ggml"),
                .linkedLibrary("ggml-base"),
                .linkedLibrary("ggml-cpu"),
                .linkedLibrary("ggml-metal"),
                .linkedLibrary("c++"),
                .linkedFramework("Accelerate"),
                .unsafeFlags([
                    "-L\(whisperBuildDir)/src",
                    "-L\(whisperBuildDir)/ggml/src",
                    "-L\(whisperBuildDir)/ggml/src/ggml-metal",
                ]),
            ]
        ),
        .testTarget(
            name: "CollabuteAudioTests",
            dependencies: ["CollabuteAudio"]
        )
    ]
)
