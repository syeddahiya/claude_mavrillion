"use client";

import { ROUNDS } from "@/lib/game/config";
import type { RoundResult, Tier } from "@/lib/game/types";
import AudioToggles, { type AudioState } from "./AudioToggles";

export const TIER_VAR: Record<Tier, string> = {
  common: "var(--t-common)",
  familiar: "var(--t-familiar)",
  uncommon: "var(--t-uncommon)",
  rare: "var(--t-rare)",
  exceptional: "var(--t-exceptional)",
  mavrillion: "var(--t-mavrillion)",
};

/** Top strip: seven-round progress (left), score and audio (right). Floating, no bar. */
export default function Hud({
  results,
  current,
  score,
  audio,
  onAudio,
  showProgress,
}: {
  results: RoundResult[];
  current: number | null;
  score: number;
  audio: AudioState;
  onAudio: (s: Partial<AudioState>) => void;
  showProgress: boolean;
}) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-3 px-4 sm:px-6"
      style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}
    >
      <div className={`flex flex-col gap-1.5 transition-opacity ${showProgress ? "opacity-100" : "opacity-0"}`} aria-hidden={!showProgress}>
        <ol className="flex gap-1.5" aria-label={`Round ${current !== null ? current + 1 : results.length} of ${ROUNDS}`}>
          {Array.from({ length: ROUNDS }, (_, i) => {
            const r = results[i];
            const now = current === i && !r;
            return (
              <li
                key={i}
                className={`h-3 w-3 rounded-full ring-1 ring-white/85 ${now ? "pip-now bg-white/25" : ""}`}
                style={{
                  background: r ? (r.tier ? TIER_VAR[r.tier] : "rgba(12,28,52,0.55)") : now ? undefined : "rgba(12,28,52,0.35)",
                  boxShadow: "0 1px 2px rgba(9,20,40,0.6)",
                }}
                title={r ? (r.tier ? `${r.points} pts` : "0 pts") : `Round ${i + 1}`}
              />
            );
          })}
        </ol>
        <span className="halo plate text-[11px] font-bold uppercase tracking-[0.16em]">
          {current !== null ? `Round ${current + 1} of ${ROUNDS}` : `${results.length} of ${ROUNDS} played`}
        </span>
      </div>
      <div className="flex items-start gap-3">
        <div className={`plate rounded-2xl! px-3! py-1.5! text-right transition-opacity ${showProgress ? "opacity-100" : "opacity-0"}`} aria-live="polite">
          <div className="halo text-[11px] font-bold uppercase tracking-[0.16em]">Score</div>
          <div className="halo-strong font-mono text-2xl font-bold leading-none tabular-nums">
            {score}
            <span className="text-sm font-normal opacity-85"> / 700</span>
          </div>
        </div>
        <AudioToggles state={audio} onChange={onAudio} />
      </div>
    </div>
  );
}
