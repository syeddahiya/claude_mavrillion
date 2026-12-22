import { context, currentGuest, send } from "@/lib/game/http";
import { today } from "@/lib/game/run";

export const dynamic = "force-dynamic";

/** Where this browser stands today. Starts no clock. */
export async function POST() {
  return send(await today(context(), await currentGuest()));
}
