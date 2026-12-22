import { context, ensureGuest, respond } from "@/lib/game/http";
import { startRun } from "@/lib/game/run";

export const dynamic = "force-dynamic";

/** Start or resume today's run; the 25-second clock starts when a round is opened. */
export async function POST() {
  return respond(await startRun(context(), await ensureGuest()));
}
