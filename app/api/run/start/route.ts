import { beginRound } from "@/lib/game/run";
import { ctx, respond } from "@/lib/game/http";

export const dynamic = "force-dynamic";

/** Start a new run and its first round. */
export async function POST() {
  return respond(beginRound(ctx));
}
