import Foundation

/// Which words of `new` weren't in `old`, for marking what a revision changed.
/// Pure, so it can be unit tested.
enum WordDiff {
    /// Past this the table costs too much for a highlight nobody needs.
    static let maxComparisons = 1_000_000

    static func changedRanges(old: String, new: String) -> [Range<String.Index>] {
        let before = words(in: old).map { String(old[$0]) }
        let after = words(in: new)
        let afterText = after.map { String(new[$0]) }
        guard !before.isEmpty, !after.isEmpty, before.count * after.count <= maxComparisons else { return [] }

        // Longest common subsequence, on words.
        var table = Array(repeating: Array(repeating: 0, count: afterText.count + 1), count: before.count + 1)
        for i in stride(from: before.count - 1, through: 0, by: -1) {
            for j in stride(from: afterText.count - 1, through: 0, by: -1) {
                table[i][j] = before[i] == afterText[j]
                    ? table[i + 1][j + 1] + 1
                    : max(table[i + 1][j], table[i][j + 1])
            }
        }
        var changed: [Range<String.Index>] = []
        var i = 0
        var j = 0
        while j < afterText.count {
            if i < before.count, before[i] == afterText[j] {
                i += 1
                j += 1
            } else if i < before.count, table[i + 1][j] >= table[i][j + 1] {
                i += 1
            } else {
                changed.append(after[j])
                j += 1
            }
        }
        return merged(changed, in: new)
    }

    /// Neighbouring words read as one change, not a row of separate ones.
    private static func merged(_ ranges: [Range<String.Index>], in text: String) -> [Range<String.Index>] {
        var runs: [Range<String.Index>] = []
        for range in ranges {
            if let last = runs.last, text[last.upperBound..<range.lowerBound].allSatisfy(\.isWhitespace),
               !text[last.upperBound..<range.lowerBound].contains(where: \.isNewline) {
                runs[runs.count - 1] = last.lowerBound..<range.upperBound
            } else {
                runs.append(range)
            }
        }
        return runs
    }

    private static func words(in text: String) -> [Range<String.Index>] {
        var ranges: [Range<String.Index>] = []
        var start: String.Index?
        for index in text.indices {
            if text[index].isWhitespace {
                if let begun = start { ranges.append(begun..<index) }
                start = nil
            } else if start == nil {
                start = index
            }
        }
        if let begun = start { ranges.append(begun..<text.endIndex) }
        return ranges
    }
}
