"use client";

import { useEffect, useRef } from "react";
import { ROUNDS } from "@/lib/game/config";
import type { RoundResult, Tier } from "@/lib/game/types";
import type { SceneController } from "@/lib/scene/scene";
import AudioToggles, { type AudioState } from "./AudioToggles";

export const TIER_VAR: Record<Tier, string> = {
  common: "var(--t-common)",
  familiar: "var(--t-familiar)",
  uncommon: "var(--t-uncommon)",
  rare: "var(--t-rare)",
  exceptional: "var(--t-exceptional)",
  mavrillion: "var(--t-mavrillion)",
};

/**
 * Top instrument strip: DISTANCE readout (left, live from the car), seven square
 * round pips with "ROUND N OF 7" (centre), SCORE (right) and audio toggles.
 */
export default function Hud({
  results,
  current,
  score,
  audio,
  onAudio,
  showProgress,
  scene,
}: {
  results: RoundResult[];
  current: number | null;
  score: number;
  audio: AudioState;
  onAudio: (s: Partial<AudioState>) => void;
  showProgress: boolean;
  scene: SceneController | null;
}) {
  const dist = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!scene) return;
    return scene.onTravel((m) => {
      if (dist.current) dist.current.textContent = `${Math.round(m)}m`;
    });
  }, [scene]);

  const fade = `transition-opacity ${showProgress ? "opacity-100" : "opacity-0"}`;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-20 grid grid-cols-[1fr_auto_1fr] items-start gap-2 px-3 sm:px-6"
      style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
    >
      <div className={`readout justify-self-start ${fade}`} aria-hidden={!showProgress}>
        <span className="hud-label">Distance</span>
        <span ref={dist} className="hud-value text-[var(--hud-cyan)]">
          0m
        </span>
      </div>

      <div className={`flex flex-col items-center gap-1.5 pt-2 ${fade}`} aria-hidden={!showProgress}>
        <ol className="flex gap-1" aria-label={`Round ${current !== null ? current + 1 : results.length} of ${ROUNDS}`}>
          {Array.from({ length: ROUNDS }, (_, i) => {
            const r = results[i];
            const now = current === i && !r;
            return (
              <li
                key={i}
                className={`h-3.5 w-3.5 ${now ? "pip-now" : ""}`}
                style={{
                  background: r ? (r.tier ? TIER_VAR[r.tier] : "rgba(255,253,246,0.25)") : now ? "rgba(255,253,246,0.55)" : "rgba(7,17,36,0.7)",
                  boxShadow: "inset 0 0 0 1px rgba(255,253,246,0.55)",
                }}
                title={r ? (r.tier ? `${r.points} pts` : "0 pts") : `Round ${i + 1}`}
              />
            );
          })}
        </ol>
        <span className="halo plate hud-label hidden sm:inline">{current !== null ? `Round ${current + 1} of ${ROUNDS}` : `${results.length} of ${ROUNDS} played`}</span>
      </div>

      <div className="flex items-start gap-2 justify-self-end">
        <div className={`readout items-end ${fade}`} aria-live="polite">
          <span className="hud-label">Score</span>
          <span className="hud-value text-[var(--hud-gold)]">
            {score}
            <span className="hidden text-[0.55em] text-[var(--ink-soft)] sm:inline"> / 700</span>
          </span>
        </div>
        <AudioToggles state={audio} onChange={onAudio} />
      </div>
    </div>
  );
}
