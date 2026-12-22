import { runResults } from "@/lib/game/run";
import { ctx, readJson, respond } from "@/lib/game/http";
import { DEV_KEY_HEADER, isDeveloper } from "@/lib/game/devkey";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await readJson(req);
  // Answer banks only for the developer; players get their own breakdown.
  return respond(runResults(ctx, b.token, { reveal: isDeveloper(req.headers.get(DEV_KEY_HEADER)) }));
}
