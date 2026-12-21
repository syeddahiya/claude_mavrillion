import { beginRound } from "@/lib/game/run";
import { ctx, readJson, respond } from "@/lib/game/http";

export const dynamic = "force-dynamic";

/** Start the next round; the 25-second clock starts when this response is made. */
export async function POST(req: Request) {
  const b = await readJson(req);
  return respond(beginRound(ctx, b.token ?? ""));
}
