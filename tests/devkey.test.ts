import { describe, expect, it } from "vitest";
import { isDeveloper } from "@/lib/game/devkey";

describe("developer key", () => {
  const key = "a-long-developer-key-123";
  it("accepts only the exact configured key", () => {
    expect(isDeveloper(key, key)).toBe(true);
    expect(isDeveloper(key + "x", key)).toBe(false);
    expect(isDeveloper("", key)).toBe(false);
    expect(isDeveloper(null, key)).toBe(false);
  });
  it("reveals nothing when no key, or a too-short key, is configured", () => {
    expect(isDeveloper(key, undefined)).toBe(false);
    expect(isDeveloper("short", "short")).toBe(false);
  });
});
