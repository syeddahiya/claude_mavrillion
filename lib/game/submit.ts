import { matchAnswer } from "./normalize";
import { pointsForTier } from "./scoring";
import { verifyRoundToken } from "./token";
import type { AnswerResponse, Question } from "./types";

/** Extra time allowed for network latency so timely submissions aren't penalized. */
export const GRACE_MS = 1_500;
export const MAX_ANSWER_LENGTH = 100;

export type SubmitResult =
  | { ok: true; response: AnswerResponse }
  | { ok: false; error: string };

export function evaluateSubmission(
  question: Question,
  token: unknown,
  answer: unknown,
  now: number = Date.now(),
): SubmitResult {
  if (typeof token !== "string" || typeof answer !== "string") {
    return { ok: false, error: "Invalid request" };
  }
  if (answer.length > MAX_ANSWER_LENGTH) return { ok: false, error: "Answer too long" };
  const round = verifyRoundToken(token);
  if (!round || round.questionId !== question.id) {
    return { ok: false, error: "Invalid round" };
  }
  if (now > round.startedAt + question.durationMs + GRACE_MS) {
    return { ok: true, response: { status: "expired" } };
  }
  const match = matchAnswer(answer, question.answers);
  if (!match) return { ok: true, response: { status: "incorrect" } };
  return {
    ok: true,
    response: {
      status: "accepted",
      answerId: match.id,
      label: match.label,
      tier: match.tier,
      points: pointsForTier(match.tier),
    },
  };
}
