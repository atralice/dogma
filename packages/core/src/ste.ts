// ASD-STE100 checks that a program can make reliably. They are warnings: a person reviews the rest.
// STE limits descriptive sentences to 25 words and procedural sentences to 20.

export const STE_MAX_WORDS = 25;

export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?;:])\s+|\n+/)
    .map(s => s.trim())
    .filter(Boolean);
}

/** One message per sentence longer than the STE limit. */
export function steWarnings(text: string): string[] {
  return sentences(text)
    .map(s => ({ s, words: s.split(/\s+/).filter(w => /\w/.test(w)).length }))
    .filter(({ words }) => words > STE_MAX_WORDS)
    .map(({ s, words }) => `sentence has ${words} words (STE limit is ${STE_MAX_WORDS}): "${s.slice(0, 50)}…"`);
}
