import { context, currentGuest, readJson, respond } from "@/lib/game/http";
import { nextRound } from "@/lib/game/run";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await readJson(req);
  return respond(await nextRound(context(), await currentGuest(), b.runId));
}
