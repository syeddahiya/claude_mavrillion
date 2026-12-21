import { answerRound } from "@/lib/game/run";
import { ctx, readJson, respond } from "@/lib/game/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await readJson(req);
  return respond(answerRound(ctx, b.token, b.answer));
}
