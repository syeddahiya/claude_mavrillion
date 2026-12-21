import { NextResponse } from "next/server";
import { sampleQuestion } from "@/data/sampleQuestion";
import { evaluateSubmission } from "@/lib/game/submit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { token?: unknown; answer?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const result = evaluateSubmission(sampleQuestion, body.token, body.answer);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result.response);
}
