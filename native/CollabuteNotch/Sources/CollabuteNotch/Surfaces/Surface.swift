import Foundation

/// A generative interface: what Flow wants to show, never how it looks. The
/// helper picks every colour, font and size itself, so a surface can't be ugly
/// and what it carries can't run. Mirrors `src/shared/surfaces.ts`.
///
/// Decoding is forgiving on purpose. A template the helper doesn't know, or
/// data that doesn't fit, still decodes and draws `fallback` as a text card.
struct FlowSurface: Decodable, Equatable, Identifiable {
    enum Size: String, Decodable {
        case card
        case sheet
    }

    enum Phase: String, Decodable {
        case draft
        case waiting
        case working
        case done
        case failed
        case expired
    }

    enum Accent: String, Decodable {
        case auto
        case brand
        case positive
        case negative
    }

    /// Where the content came from. Always drawn, so the user can judge it.
    struct Source: Decodable, Equatable {
        var label: String
    }

    /// The text card for anything that can't draw the template.
    struct Fallback: Decodable, Equatable {
        var title: String
        var detail: String?
    }

    /// A button. The helper reports which one was clicked and nothing else:
    /// what it does stays in Electron, which validated the surface. The one
    /// exception is `dismiss`: closing is safe and should feel instant, so the
    /// helper closes the surface itself and then reports it.
    struct Action: Decodable, Equatable, Identifiable {
        var id: String
        var label: String
        var style: NotchAction.Style?
        var kind: String?
    }

    enum Content: Equatable {
        case letter(LetterData)
        case receipt(ReceiptData)
        case ledger(LedgerData)
        /// Unknown template or unreadable data.
        case fallback
    }

    var id: String
    var revision: Int
    var size: Size
    var phase: Phase
    var accent: Accent
    var content: Content
    var actions: [Action]
    var source: Source?
    var fallback: Fallback

    private enum CodingKeys: String, CodingKey {
        case id, revision, template, size, state, accent, data, actions, source, fallback
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        fallback = try c.decode(Fallback.self, forKey: .fallback)
        revision = (try? c.decodeIfPresent(Int.self, forKey: .revision)) ?? 1
        size = (try? c.decodeIfPresent(Size.self, forKey: .size)) ?? .card
        phase = (try? c.decodeIfPresent(Phase.self, forKey: .state)) ?? .waiting
        accent = (try? c.decodeIfPresent(Accent.self, forKey: .accent)) ?? .auto
        actions = (try? c.decodeIfPresent([Action].self, forKey: .actions)) ?? []
        source = try? c.decodeIfPresent(Source.self, forKey: .source)

        let template = (try? c.decodeIfPresent(String.self, forKey: .template)) ?? ""
        switch template {
        case "letter":
            content = (try? c.decode(LetterData.self, forKey: .data)).map(Content.letter) ?? .fallback
        case "receipt":
            content = (try? c.decode(ReceiptData.self, forKey: .data)).map(Content.receipt) ?? .fallback
        case "ledger":
            content = (try? c.decode(LedgerData.self, forKey: .data)).map(Content.ledger) ?? .fallback
        default:
            content = .fallback
        }
    }

    /// The id a click on `action` goes back to Electron with.
    func clickId(_ action: Action) -> String { Self.clickId(surface: id, action: action.id) }

    /// The corner close button.
    var dismissId: String { Self.clickId(surface: id, action: "dismiss") }

    /// Flow's mark at the top of the surface, which closes it too. Its own id
    /// because click targets are keyed by id; it reports as `dismissId`.
    var flowMarkId: String { Self.clickId(surface: id, action: "flow") }

    /// The id to report for a click that closes this surface, or nil when the
    /// click does something else.
    func closingReport(for clickId: String) -> String? {
        if clickId == dismissId || clickId == flowMarkId { return dismissId }
        let dismisses = actions.contains { $0.kind == "dismiss" && self.clickId($0) == clickId }
        return dismisses ? clickId : nil
    }

    static func clickId(surface: String, action: String) -> String {
        "surface:\(surface):\(action)"
    }

    /// Everything the surface says, for right-to-left detection and VoiceOver.
    var readableText: String {
        switch content {
        case .letter(let letter): return "\(letter.subject) \(letter.body)"
        case .receipt(let receipt): return "\(receipt.title) \(receipt.merchant)"
        case .ledger(let ledger): return "\(ledger.title) \(ledger.total)"
        case .fallback: return [fallback.title, fallback.detail ?? ""].joined(separator: " ")
        }
    }

    /// Right to left when the first letter is Arabic-script or Hebrew. Decided
    /// here, from the words themselves, so agents never have to say.
    var isRightToLeft: Bool {
        for scalar in readableText.unicodeScalars where scalar.properties.isAlphabetic {
            return (0x0590...0x08FF).contains(scalar.value) || (0xFB1D...0xFEFC).contains(scalar.value)
        }
        return false
    }
}

/// An email waiting for a yes. Built by the server from the stored action, so
/// these are the exact recipients and words that will go out.
struct LetterData: Decodable, Equatable {
    struct Recipient: Decodable, Equatable, Hashable {
        var name: String?
        var address: String
    }

    var to: [Recipient]
    var cc: [Recipient]?
    var bcc: [Recipient]?
    var subject: String
    var body: String
}

/// An order ready for the user to pay for themselves.
struct ReceiptData: Decodable, Equatable {
    struct Line: Decodable, Equatable, Hashable {
        var label: String
        var value: String
    }

    var merchant: String
    var title: String
    var variant: String?
    /// A local file. Electron fetches images; the helper never touches the network.
    var imagePath: String?
    var delivery: String?
    var lines: [Line]?
    var total: Line
    /// A word or two stamped on the receipt, e.g. "Ready to pay".
    var stamp: String?
}

/// A money report. Display strings stay as they were read, so the figures on
/// screen are exactly the ones that were checked against the source.
struct LedgerData: Decodable, Equatable {
    struct Delta: Decodable, Equatable {
        enum Direction: String, Decodable {
            case up
            case down
            case flat
        }

        var label: String
        var direction: Direction
    }

    struct Point: Decodable, Equatable, Hashable {
        var label: String
        var value: Double
    }

    struct Part: Decodable, Equatable, Hashable {
        var label: String
        var value: String
        /// 0–1 of the total.
        var share: Double
    }

    var title: String
    var total: String
    var delta: Delta?
    var series: [Point]?
    var breakdown: [Part]?
}
