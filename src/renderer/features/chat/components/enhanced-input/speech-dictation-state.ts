export interface SpeechDraftState {
  originalValue: string;
  baseBefore: string;
  baseAfter: string;
  finalText: string;
  interimText: string;
  animationKey: number;
}

function isWordLikeChar(char: string | undefined): boolean {
  // Letters and digits in any spaced script (Latin, Persian, Arabic…) join
  // with a space; CJK scripts are written without spaces.
  return (
    !!char &&
    /(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])[\p{L}\p{N}]/u.test(
      char
    )
  );
}

function normalizeSegment(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function joinWithSpacing(left: string, right: string): string {
  if (!left) return right;
  if (!right) return left;
  const leftLast = left.at(-1);
  const rightFirst = right[0];
  if (/\s/.test(leftLast ?? "") || /\s/.test(rightFirst)) {
    return `${left}${right}`;
  }
  if (isWordLikeChar(leftLast) && isWordLikeChar(rightFirst)) {
    return `${left} ${right}`;
  }
  return `${left}${right}`;
}

export function createSpeechDraftState(
  value: string,
  selectionStart: number | null | undefined,
  selectionEnd: number | null | undefined
): SpeechDraftState {
  const safeStart = Math.max(
    0,
    Math.min(selectionStart ?? value.length, value.length)
  );
  const safeEnd = Math.max(
    safeStart,
    Math.min(selectionEnd ?? safeStart, value.length)
  );

  return {
    originalValue: value,
    baseBefore: value.slice(0, safeStart),
    baseAfter: value.slice(safeEnd),
    finalText: "",
    interimText: "",
    animationKey: 0,
  };
}

export function buildSpeechDraftValue(state: SpeechDraftState): string {
  const speechText = joinWithSpacing(state.finalText, state.interimText);
  const withPrefix = joinWithSpacing(state.baseBefore, speechText);
  return joinWithSpacing(withPrefix, state.baseAfter);
}

export function applySpeechInterim(
  state: SpeechDraftState,
  text: string
): SpeechDraftState {
  return {
    ...state,
    interimText: normalizeSegment(text),
  };
}

export function applySpeechFinal(
  state: SpeechDraftState,
  text: string
): SpeechDraftState {
  const normalized = normalizeSegment(text);
  const nextFinal = joinWithSpacing(state.finalText, normalized);
  return {
    ...state,
    finalText: nextFinal,
    interimText: "",
    animationKey: state.animationKey + 1,
  };
}
