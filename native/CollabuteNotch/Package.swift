// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "CollabuteNotch",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "collabute-notch", targets: ["CollabuteNotch"])
    ],
    targets: [
        .executableTarget(
            name: "CollabuteNotch",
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
