import { createHmac, timingSafeEqual } from "node:crypto";

function secret(): string {
  const s = process.env.ROUND_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("ROUND_SECRET must be set in production");
  }
  return "dev-only-round-secret";
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

/** Stateless signed round token so the server, not the client, owns the deadline. */
export function createRoundToken(questionId: string, startedAt: number): string {
  const payload = `${questionId}.${startedAt}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyRoundToken(
  token: string,
): { questionId: string; startedAt: number } | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [questionId, started, sig] = parts;
  const expected = sign(`${questionId}.${started}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const startedAt = Number(started);
  return Number.isFinite(startedAt) ? { questionId, startedAt } : null;
}
