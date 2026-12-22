import { normalize } from "./normalize";

/**
 * Anonymous answer analytics (server only). Records what was typed and how it was judged,
 * so curators can later see frequent accepted, rejected and ambiguous answers and tune the
 * banks and tiers. Events carry no token, run id, IP or user agent.
 *
 * There is deliberately no public route that reads these events: aggregates are privileged
 * data and belong to future developer tooling. The default sink keeps nothing; a database
 * sink can be installed with `setAnswerSink` when that backend lands.
 */
export interface AnswerEvent {
  questionId: string;
  round: number;
  /** Normalized text (lower case, punctuation folded), capped in length. */
  normalized: string;
  outcome: "accepted" | "incorrect" | "ambiguous";
  /** Matched answer id when accepted. */
  answerId?: string;
}

export type AnswerSink = (e: AnswerEvent) => void;

const noop: AnswerSink = () => {};
let sink: AnswerSink = noop;

export function setAnswerSink(next: AnswerSink | null): void {
  sink = next ?? noop;
}

export function recordAnswer(e: Omit<AnswerEvent, "normalized"> & { raw: string }): void {
  const { raw, ...rest } = e;
  try {
    sink({ ...rest, normalized: normalize(raw).slice(0, 80) });
  } catch {
    // Analytics must never affect gameplay.
  }
}

/** In-memory sink with simple counts, for tests and local developer inspection only. */
export function memorySink() {
  const events: AnswerEvent[] = [];
  const top = (outcome: AnswerEvent["outcome"], questionId?: string) => {
    const counts = new Map<string, number>();
    for (const e of events) {
      if (e.outcome !== outcome || (questionId && e.questionId !== questionId)) continue;
      counts.set(e.normalized, (counts.get(e.normalized) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  };
  return { sink: ((e) => void events.push(e)) as AnswerSink, events, top };
}
