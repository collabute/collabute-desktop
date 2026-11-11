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
        // One bad button doesn't cost the others; a reserved id is refused,
        // because those ids mean the corner button and Flow's mark.
        let listed = (try? c.decodeIfPresent([Lossy<Action>].self, forKey: .actions)) ?? []
        actions = listed.compactMap(\.value).filter { !Self.reservedActionIds.contains($0.id) && !$0.id.contains(":") }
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

    /// Ids that belong to the frame, never to a surface's own buttons.
    static let reservedActionIds: Set<String> = ["dismiss", "flow"]

    /// The id a click on `action` goes back to Electron with. It names the
    /// revision on screen, so a click can never approve a newer one.
    func clickId(_ action: Action) -> String { clickId(for: action.id) }

    /// The corner close button.
    var dismissId: String { clickId(for: "dismiss") }

    /// Flow's mark at the top of the surface, which closes it too. Its own id
    /// because click targets are keyed by id; it reports as `dismissId`.
    var flowMarkId: String { clickId(for: "flow") }

    private func clickId(for action: String) -> String {
        Self.clickId(surface: id, revision: revision, action: action)
    }

    /// The buttons to draw. A surface drawn as its text fallback keeps only
    /// the ones that close it: nothing may be approved unseen.
    var drawnActions: [Action] {
        content == .fallback ? actions.filter { $0.kind == "dismiss" } : actions
    }

    /// The id to report for a click that closes this surface, or nil when the
    /// click does something else.
    func closingReport(for clickId: String) -> String? {
        if clickId == dismissId || clickId == flowMarkId { return dismissId }
        let dismisses = actions.contains { $0.kind == "dismiss" && self.clickId($0) == clickId }
        return dismisses ? clickId : nil
    }

    static func clickId(surface: String, revision: Int, action: String) -> String {
        "surface:\(surface):\(revision):\(action)"
    }

    /// Everything the surface says, for right-to-left detection and VoiceOver.
    var readableText: String {
        switch content {
        // The body first: a "Re:" subject doesn't make a Persian letter English.
        case .letter(let letter): return "\(letter.body) \(letter.subject)"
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

/// A list item that decodes to nil instead of failing the whole list.
private struct Lossy<Value: Decodable>: Decodable {
    let value: Value?

    init(from decoder: Decoder) throws {
        value = try? Value(from: decoder)
    }
}

/// An email waiting for a yes. Built by the server from the stored action, so
/// these are the exact recipients and words that will go out.
struct LetterData: Decodable, Equatable {
    struct Recipient: Decodable, Equatable, Hashable {
        var name: String?
        var address: String

        /// The address without invisible characters, which could make one
        /// address read like another.
        var shownAddress: String {
            String(String.UnicodeScalarView(address.unicodeScalars.filter { !Self.isInvisible($0) }))
        }

        /// A domain with letters from outside ASCII: "аpple.com" with a
        /// Cyrillic "а" reads like the real thing, so it's drawn as a warning.
        var hasLookalikeDomain: Bool {
            guard let domain = shownAddress.split(separator: "@").last else { return false }
            return !domain.unicodeScalars.allSatisfy(\.isASCII)
        }

        private static func isInvisible(_ scalar: Unicode.Scalar) -> Bool {
            switch scalar.value {
            case 0xAD, 0x061C, 0x200B...0x200F, 0x202A...0x202E, 0x2060, 0x2066...0x2069, 0xFEFF: return true
            default: return false
            }
        }
    }

    /// Empty for a letter that goes to Cc or Bcc only.
    var to: [Recipient]
    var cc: [Recipient]?
    var bcc: [Recipient]?
    /// Either may be empty while the draft is still being written.
    var subject: String
    var body: String

    private enum CodingKeys: String, CodingKey {
        case to, cc, bcc, subject, body
    }

    init(to: [Recipient], cc: [Recipient]? = nil, bcc: [Recipient]? = nil, subject: String, body: String) {
        self.to = to
        self.cc = cc
        self.bcc = bcc
        self.subject = subject
        self.body = body
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        to = try c.decodeIfPresent([Recipient].self, forKey: .to) ?? []
        cc = try c.decodeIfPresent([Recipient].self, forKey: .cc)
        bcc = try c.decodeIfPresent([Recipient].self, forKey: .bcc)
        subject = try c.decodeIfPresent(String.self, forKey: .subject) ?? ""
        body = try c.decodeIfPresent(String.self, forKey: .body) ?? ""
        // Someone has to receive it; a letter to nobody draws as its fallback.
        if to.isEmpty && (cc ?? []).isEmpty && (bcc ?? []).isEmpty {
            throw DecodingError.dataCorruptedError(forKey: .to, in: c, debugDescription: "No recipients")
        }
    }

    /// The subject, or nil when there isn't one yet.
    var shownSubject: String? {
        let trimmed = subject.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : subject
    }

    /// True when the letter has words to show.
    var hasBody: Bool {
        !body.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }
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
