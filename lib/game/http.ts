import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { type Sql, connect } from "@/lib/db/connect";
import { GUEST_COOKIE, guestHash, newGuestId } from "./guest";
import type { Ctx, Res } from "./run";

// Kept on globalThis so development reloads do not open a new pool each time.
const store = globalThis as unknown as { mavSql?: Sql };

export function context(): Ctx {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  store.mavSql ??= connect(url, { max: 3, idle_timeout: 20 });
  return { sql: store.mavSql, now: () => Date.now() };
}

/** The hashed ID of this browser, or null if it has never started a run. */
export async function currentGuest(): Promise<string | null> {
  return guestHash((await cookies()).get(GUEST_COOKIE)?.value);
}

/** Like currentGuest, but gives a new browser its ID cookie. */
export async function ensureGuest(): Promise<string> {
  const jar = await cookies();
  const existing = guestHash(jar.get(GUEST_COOKIE)?.value);
  if (existing) return existing;
  const id = newGuestId();
  jar.set(GUEST_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
  });
  return guestHash(id)!;
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const NO_STORE = { "Cache-Control": "no-store" };

export function send<T>(value: T) {
  return NextResponse.json(value, { headers: NO_STORE });
}

export function respond<T>(r: Res<T>) {
  return r.ok ? send(r.value) : NextResponse.json(r.body, { status: r.status, headers: NO_STORE });
}
