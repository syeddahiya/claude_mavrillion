// Pure, dependency-free reference for score -> position -> parking stall.
// Used by the art generator (validation) and the standalone preview. The gameplay
// milestone owns the production version; this documents the recommended behaviour.

/** Score (0..maxScore) -> world x of the car's progress marker. Linear and clamped. */
export function routeX(route, score) {
  const s = Math.max(0, Math.min(route.maxScore, score));
  return route.startX + (s / route.maxScore) * (route.endX - route.startX);
}

/**
 * Deterministic stall choice for the final parking animation.
 * - Only free, standard stalls (accessible stalls are never assigned; no reward attached to them).
 * - Prefer stalls at or ahead of the car (no reversing): cx >= target - aheadTolerance.
 * - Nearest to the target wins; ties go to the stall further along the route.
 * - Fallback if nothing qualifies ahead: nearest free standard stall in either direction.
 */
export function selectStall(stalls, route, score, { aheadTolerance = 8 } = {}) {
  const target = routeX(route, score);
  const pick = (ok) => {
    let best = null;
    for (const s of stalls) {
      if (s.occupied || s.kind !== "standard" || !ok(s)) continue;
      const d = Math.abs(s.cx - target);
      if (!best || d < best.d || (d === best.d && s.cx > best.s.cx)) best = { s, d };
    }
    return best?.s ?? null;
  };
  return pick((s) => s.cx >= target - aheadTolerance) ?? pick(() => true);
}
