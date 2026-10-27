// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "CollabuteNotch",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "collabute-notch", targets: ["CollabuteNotch"])
    ],
    targets: [
        // Voice Glow (MIT, libraries.dev), vendored: see Sources/VoiceGlowKit/README.md.
        .target(name: "VoiceGlowKit", exclude: ["LICENSE", "README.md"]),
        .executableTarget(
            name: "CollabuteNotch",
            dependencies: ["VoiceGlowKit"],
            linkerSettings: [
                .linkedFramework("AppKit"),
                .linkedFramework("SwiftUI"),
                .linkedFramework("CoreAudio"),
            ]
        ),
        .testTarget(
            name: "CollabuteNotchTests",
            dependencies: ["CollabuteNotch"]
        ),
    ]
)
