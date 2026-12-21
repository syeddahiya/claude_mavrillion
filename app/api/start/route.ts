import { NextResponse } from "next/server";
import { sampleQuestion } from "@/data/sampleQuestion";
import { createRoundToken } from "@/lib/game/token";
import type { StartResponse } from "@/lib/game/types";

export const dynamic = "force-dynamic";

export async function POST() {
  const q = sampleQuestion;
  const body: StartResponse = {
    token: createRoundToken(q.id, Date.now()),
    prompt: q.prompt,
    durationMs: q.durationMs,
  };
  return NextResponse.json(body);
}
