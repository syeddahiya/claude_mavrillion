"use client";

import { useEffect, useState } from "react";
import { TIER_LABEL } from "@/lib/game/config";
import type { RoundResult } from "@/lib/game/types";
import { TIER_VAR } from "@/components/ui/Hud";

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
      style={{ top: "calc(max(12px, env(safe-area-inset-top)) + 64px)" }}
    >
      <div className="scrim flex flex-col items-center text-center" role="status" aria-live="assertive">
        {result.outcome === "accepted" && result.tier ? (
          <>
            <p
              key={result.index}
              className={`tier-pop font-black uppercase ${mav ? "mav-gold text-[clamp(44px,8vw,84px)]" : "halo-strong text-[clamp(34px,5.5vw,56px)]"}`}
              style={mav ? undefined : { color: TIER_VAR[result.tier] }}
            >
              {TIER_LABEL[result.tier]}
            </p>
            <p className="halo-strong rise-in-slow mt-1 text-[clamp(20px,3vw,28px)] font-extrabold">{result.label}</p>
            <p className="halo rise-in-slow mt-1 font-mono text-2xl font-bold tabular-nums" style={{ color: TIER_VAR[result.tier] }}>
              +{shown} <span className="text-base text-[var(--ink)]">pts</span>
            </p>
          </>
        ) : (
          <>
            <p className="halo-strong tier-pop text-[clamp(30px,5vw,48px)] font-black uppercase">
              {result.outcome === "timeout" ? "Time's up" : "Skipped"}
            </p>
            <p className="halo mt-1 text-lg font-semibold">No distance this round</p>
          </>
        )}
      </div>
    </section>
  );
}
