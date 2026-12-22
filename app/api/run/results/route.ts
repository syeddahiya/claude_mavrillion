import { DEV_KEY_HEADER, isDeveloper } from "@/lib/game/devkey";
import { context, currentGuest, readJson, respond } from "@/lib/game/http";
import { runResults } from "@/lib/game/run";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await readJson(req);
  // Answer banks only for the developer; players get their own breakdown.
  const reveal = isDeveloper(req.headers.get(DEV_KEY_HEADER));
  return respond(await runResults(context(), await currentGuest(), b.runId, { reveal }));
}
