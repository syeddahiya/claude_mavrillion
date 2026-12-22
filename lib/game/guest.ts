import { createHash, randomBytes } from "node:crypto";

export const GUEST_COOKIE = "mav_guest";

const VALID = /^[A-Za-z0-9_-]{43}$/;

export const newGuestId = () => randomBytes(32).toString("base64url");

/** The database stores only this hash, so reading it does not let anyone act as a player. */
export function guestHash(id: string | undefined): string | null {
  return id && VALID.test(id) ? createHash("sha256").update(id).digest("hex") : null;
}
