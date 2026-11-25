import CoreGraphics
import Foundation

public struct TileLabel: Equatable {
    public let name: String
    public let isSelf: Bool
}

/// Picks the participant name out of the text read on one tile.
public enum LabelPicker {
    private static let interfaceWords: Set<String> = [
        "mute", "unmute", "muted", "start video", "stop video", "video", "participants",
        "chat", "share", "share screen", "record", "recording", "reactions", "apps",
        "leave", "end", "more", "security", "view", "gallery", "speaker", "speaker view",
        "gallery view", "raise hand", "captions", "present now", "turn on captions",
        "camera", "mic", "people", "react", "rooms", "whiteboard", "notes", "summary",
        "ai companion", "huddle", "live", "rec", "hd", "pinned", "spotlight",
        "is presenting", "presenting", "you are presenting", "connecting", "waiting",
    ]

    public static func pick(_ texts: [RecognizedText], in tile: CGRect) -> TileLabel? {
        let candidates = texts.compactMap { text -> (label: TileLabel, score: Double)? in
            let raw = text.text
            guard !interfaceWords.contains(raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()),
                  raw.split(separator: " ").count <= 6,
                  let name = ParticipantName.sanitize(raw),
                  !interfaceWords.contains(name.lowercased())
            else { return nil }
            let low = (text.box.maxY - tile.minY) / max(tile.height, 1)
            let left = (text.box.minX - tile.minX) / max(tile.width, 1)
            return (TileLabel(name: name, isSelf: ParticipantName.isSelfLabel(raw)), low - left * 0.5)
        }
        return candidates.max(by: { $0.score < $1.score })?.label
    }

    /// Where Zoom, Teams, Meet, Slack and Webex print a tile's name: its bottom-left.
    public static func labelRegion(of tile: CGRect) -> CGRect {
        CGRect(x: tile.minX, y: tile.minY + tile.height * 0.7, width: tile.width * 0.8, height: tile.height * 0.3)
    }
}
