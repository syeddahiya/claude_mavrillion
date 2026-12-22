"use client";

import { useEffect, useState } from "react";
import { TIER_LABEL } from "@/lib/game/config";
import type { RoundResult } from "@/lib/game/types";
import { TIER_VAR } from "@/components/ui/Hud";
import type { Tier } from "@/lib/game/types";

/**
 * One short line per tier. Tiers are curated in advance for each question (a provisional
 * estimate of how obvious an answer is), not live statistics, so these lines describe the
 * tier and the drive and never claim what other players said.
 */
const TIER_LINE: Record<Tier, string> = {
  common: "One of the most obvious answers. A short drive.",
  familiar: "A well-known answer. A few rows closer.",
  uncommon: "A less obvious pick. The lot is thinning out.",
  rare: "A rare-tier answer. Open stalls ahead.",
  exceptional: "A deep cut. You're nearly at the front.",
  mavrillion: "Mavrillion tier, the rarest group. The longest drive.",
};

/** Rarity reveal, floating in the sky. Fades as the car starts to drive. */
export default function Reveal({ result, leaving, reduceMotion }: { result: RoundResult; leaving: boolean; reduceMotion: boolean }) {
  const [shown, setShown] = useState(reduceMotion ? result.points : 0);
  useEffect(() => {
    if (reduceMotion || !result.points) return;
    let raf = 0;
    const t0 = performance.now();
    const dur = 300 + result.points * 5;
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      setShown(Math.round(result.points * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [result.points, reduceMotion]);

  const mav = result.tier === "mavrillion";
  return (
    <section
      aria-label="Answer result"
      className={`pointer-events-none fixed inset-x-0 z-10 flex justify-center px-4 ${leaving ? "fade-out" : ""}`}
      style={{ top: "calc(max(12px, env(safe-area-inset-top)) + 92px)" }}
    >
      <div className="scrim flex flex-col items-center text-center" role="status" aria-live="assertive">
        {result.outcome === "accepted" && result.tier ? (
          <>
            <p
              key={result.index}
              className={`tier-pop uppercase leading-none tracking-[0.18em] ${mav ? "mav-gold text-[clamp(52px,9vw,96px)]" : "tier-glow text-[clamp(48px,7vw,80px)]"}`}
              style={mav ? undefined : { color: TIER_VAR[result.tier] }}
            >
              {TIER_LABEL[result.tier]}
            </p>
            <p className="halo-strong rise-in-slow mt-3 text-[clamp(26px,3.4vw,34px)] leading-tight tracking-[0.06em]">
              {"\u201c"}
              {result.label}
              {"\u201d"}
            </p>
            <p className="halo rise-in-slow mt-2 text-[clamp(26px,3.2vw,32px)] tabular-nums tracking-[0.08em]">
              <span style={{ color: TIER_VAR[result.tier] }}>+{shown} PTS</span>
              <span className="text-[var(--ink)]"> · drive {result.points}m</span>
            </p>
            <p className="read halo plate rise-in-slow mt-3 text-[16px] text-[var(--ink-soft)]">{TIER_LINE[result.tier]}</p>
          </>
        ) : (
          <>
            <p className="halo-strong tier-pop text-[clamp(44px,6vw,64px)] uppercase leading-none tracking-[0.18em]">
              {result.outcome === "timeout" ? "Time's up" : "Skipped"}
            </p>
            <p className="halo rise-in-slow mt-3 text-[clamp(24px,3vw,30px)] tracking-[0.08em]">+0 PTS · the car stays put</p>
            <p className="read halo plate mt-3 text-[16px] text-[var(--ink-soft)]">No distance this round.</p>
          </>
        )}
      </div>
    </section>
  );
}
