import "server-only";
import { NextResponse } from "next/server";
import { devChallenge } from "@/data/challenge";
import type { Ctx, Res } from "./run";

export const ctx: Ctx = { questions: devChallenge, now: () => Date.now() };

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function respond<T>(r: Res<T>) {
  return r.ok
    ? NextResponse.json(r.value, { headers: { "Cache-Control": "no-store" } })
    : NextResponse.json(r.body, { status: r.status });
}
