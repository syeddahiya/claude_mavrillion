import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { GUEST_COOKIE } from "@/lib/game/guest";

export const dynamic = "force-dynamic";

/** Development only: forget this browser so the day can be played again. */
export async function POST() {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_MAV_DEV_TOOLS !== "1") {
    return new NextResponse(null, { status: 404 });
  }
  (await cookies()).delete(GUEST_COOKIE);
  return NextResponse.json({});
}
