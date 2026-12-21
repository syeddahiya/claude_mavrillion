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

export type MatchResult =
  | { kind: "match"; answer: Answer }
  | { kind: "none" }
  | { kind: "ambiguous" };

function digits(s: string): string {
  return s.replace(/\D/g, "");
}

/**
 * Match order per spec: normalized canonical label and curated aliases first,
 * then conservative fuzzy matching. Fuzzy matches must keep the same first
 * letter and the same digits (so "lot 48" never matches "lot 49"). If two
 * different answers tie at the best distance the result is ambiguous and
 * nothing is awarded.
 */
export function resolveAnswer(input: string, answers: Answer[]): MatchResult {
  const text = normalize(input);
  if (!text) return { kind: "none" };

  const forms = answers.flatMap((a) =>
    [a.label, ...a.aliases].map((f) => ({ answer: a, form: normalize(f) })),
  );

  const exact = forms.filter((f) => f.form === text);
  if (exact.length) {
    const ids = new Set(exact.map((e) => e.answer.id));
    return ids.size === 1 ? { kind: "match", answer: exact[0].answer } : { kind: "ambiguous" };
  }

  const limit = maxEdits(text.length);
  if (limit === 0) return { kind: "none" };

  let best = Infinity;
  const hits = new Map<string, Answer>();
  for (const { answer, form } of forms) {
    if (form[0] !== text[0] || digits(form) !== digits(text)) continue;
    if (Math.abs(form.length - text.length) > limit) continue;
    const d = levenshtein(text, form);
    if (d > limit) continue;
    if (d < best) {
      best = d;
      hits.clear();
    }
    if (d === best) hits.set(answer.id, answer);
  }
  if (hits.size === 1) return { kind: "match", answer: [...hits.values()][0] };
  return hits.size > 1 ? { kind: "ambiguous" } : { kind: "none" };
}

export function matchAnswer(input: string, answers: Answer[]): Answer | null {
  const r = resolveAnswer(input, answers);
  return r.kind === "match" ? r.answer : null;
}
