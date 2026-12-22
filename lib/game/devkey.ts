import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

export const DEV_KEY_HEADER = "x-mav-dev-key";

/**
 * Developer check for revealing answer banks. The key lives only in the server
 * environment (MAV_DEV_KEY, at least 16 characters). With it unset, nobody is a
 * developer, so production reveals nothing by default.
 */
export function isDeveloper(provided: string | null | undefined, expected = process.env.MAV_DEV_KEY): boolean {
  if (!expected || expected.length < 16 || !provided) return false;
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
