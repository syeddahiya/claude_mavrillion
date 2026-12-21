import type { Answer } from "./types";

/** Lowercase, strip diacritics/punctuation, drop a leading article, collapse spaces. */
export function normalize(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(the|a|an) /, "");
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Bounded fuzzy tolerance: none for very short text, 1 edit up to 8 chars, else 2. */
export function maxEdits(len: number): number {
  if (len < 5) return 0;
  return len <= 8 ? 1 : 2;
}

/**
 * Match order per spec: normalized text + curated aliases first, then bounded
 * fuzzy matching. If the fuzzy step is ambiguous (two different answers equally
 * close) nothing is awarded; a later version should ask the player to confirm.
 */
export function matchAnswer(input: string, answers: Answer[]): Answer | null {
  const text = normalize(input);
  if (!text) return null;

  const forms = answers.flatMap((a) =>
    [a.label, ...a.aliases].map((f) => ({ answer: a, form: normalize(f) })),
  );

  const exact = forms.find((f) => f.form === text);
  if (exact) return exact.answer;

  const limit = maxEdits(text.length);
  if (limit === 0) return null;

  let best = Infinity;
  const hits = new Map<string, Answer>();
  for (const { answer, form } of forms) {
    if (Math.abs(form.length - text.length) > limit) continue;
    const d = levenshtein(text, form);
    if (d > limit) continue;
    if (d < best) {
      best = d;
      hits.clear();
    }
    if (d === best) hits.set(answer.id, answer);
  }
  return hits.size === 1 ? [...hits.values()][0] : null;
}
