import SwiftUI

/// An email, as an object: who it goes to, its subject, and the letter itself
/// in a serif. When it's sent it folds down to a seal.
struct LetterSurface: View {
    let letter: LetterData
    let surface: FlowSurface
    /// The words this revision changed.
    let changes: [Range<String.Index>]
    let accent: Color
    var strings: NotchStrings = .english

    var body: some View {
        if surface.phase == .done {
            SurfaceSeal(title: surface.fallback.title, detail: surface.fallback.detail, tint: SurfaceColor.positive)
        } else {
            open
        }
    }

    private var open: some View {
        VStack(alignment: .leading, spacing: SurfaceSpace.section) {
            RecipientRows(letter: letter, strings: strings)
            // A draft may not have a subject or words yet: whatever's missing
            // takes no room, so there's never an empty line under the chips.
            if letter.shownSubject != nil || letter.hasBody {
                VStack(alignment: .leading, spacing: 8) {
                    if let subject = letter.shownSubject {
                        Text(subject)
                            .font(SurfaceType.title)
                            .foregroundStyle(SurfaceColor.ink)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if letter.hasBody {
                        Text(bodyText)
                            .font(SurfaceType.letter)
                            .lineSpacing(5)
                            .foregroundStyle(SurfaceColor.body)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
        }
        .opacity(surface.phase == .expired ? 0.42 : 1)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// The letter, with the words a revision changed picked out.
    private var bodyText: AttributedString {
        var text = AttributedString(letter.body)
        for range in changes {
            guard let lower = AttributedString.Index(range.lowerBound, within: text),
                  let upper = AttributedString.Index(range.upperBound, within: text)
            else { continue }
            text[lower..<upper].foregroundColor = accent
        }
        return text
    }
}

/// Everyone the email goes to. The real address is always on screen: a
/// friendly name alone could hide where the email is actually going.
/// A letter can go to Cc or Bcc only: then there are no unmarked chips, and
/// every chip says which it is.
struct RecipientRows: View {
    let letter: LetterData
    var strings: NotchStrings = .english

    var body: some View {
        FlowRows(spacing: 6) {
            ForEach(letter.to, id: \.self) { RecipientChip(recipient: $0, mark: nil) }
            ForEach(letter.cc ?? [], id: \.self) { RecipientChip(recipient: $0, mark: strings.cc) }
            ForEach(letter.bcc ?? [], id: \.self) { RecipientChip(recipient: $0, mark: strings.bcc) }
        }
    }
}

struct RecipientChip: View {
    let recipient: LetterData.Recipient
    let mark: String?

    private var initial: String {
        String((recipient.name ?? recipient.shownAddress).prefix(1)).uppercased()
    }

    var body: some View {
        HStack(alignment: .top, spacing: 6) {
            Text(initial)
                .font(.system(size: 10, weight: .semibold, design: .rounded))
                .foregroundStyle(.black.opacity(0.78))
                .frame(width: 18, height: 18)
                .background(Circle().fill(SurfaceColor.person(recipient.address)))
            if let mark {
                Text(mark).font(SurfaceType.meta).foregroundStyle(Notch.faint).padding(.top, 2)
            }
            if let name = recipient.name, !name.isEmpty {
                Text(name)
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(SurfaceColor.ink)
                    .lineLimit(1)
                    .padding(.top, 2)
            }
            // Never cut: the domain is exactly what a lookalike would hide.
            // The name gives way first, then the address wraps.
            Text(recipient.shownAddress)
                .font(SurfaceType.meta)
                .foregroundStyle(recipient.hasLookalikeDomain ? SurfaceColor.warning : Notch.dim)
                .fixedSize(horizontal: false, vertical: true)
                .layoutPriority(1)
                .padding(.top, 2)
                .environment(\.layoutDirection, .leftToRight)
        }
        .padding(.leading, 3)
        .padding(.trailing, 10)
        .padding(.vertical, 3)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(SurfaceColor.fill))
    }
}

/// What a finished surface folds down to: a mark, a line, and a second line.
struct SurfaceSeal: View {
    let title: String
    let detail: String?
    let tint: Color

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "checkmark")
                .font(.system(size: 13, weight: .bold))
                .foregroundStyle(.black.opacity(0.8))
                .frame(width: 30, height: 30)
                .background(Circle().fill(tint))
                .shadow(color: tint.opacity(0.55), radius: 12)
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(SurfaceColor.ink)
                    .lineLimit(1)
                if let detail, !detail.isEmpty {
                    Text(detail)
                        .font(SurfaceType.meta)
                        .foregroundStyle(Notch.dim)
                        .lineLimit(1)
                }
            }
            Spacer(minLength: 0)
        }
    }
}
