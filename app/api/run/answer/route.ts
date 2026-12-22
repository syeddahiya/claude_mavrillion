import { context, currentGuest, readJson, respond } from "@/lib/game/http";
import { answerRound } from "@/lib/game/run";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await readJson(req);
  return respond(await answerRound(context(), await currentGuest(), b.runId, b.round, b.answer));
}
