"use client";

import { MAX_SCORE, ROUNDS, ROUND_MS } from "@/lib/game/config";

/**
 * Opening title, floating in the sky above Lot 49. The mascot, SEIR, the
 * bridge and the crowded lot are all live in the scene behind it.
 */
export default function Title({ onPlay, error, busy }: { onPlay: () => void; error: string | null; busy: boolean }) {
  return (
    <section aria-label="Welcome" className="pointer-events-none fixed inset-x-0 top-[9vh] z-10 flex justify-center px-6 sm:top-[7vh]">
      <div className="scrim rise-in-slow flex max-w-xl flex-col items-center text-center">
        <p className="halo plate text-[16px] uppercase tracking-[0.36em] text-[var(--hud-gold)]">Daily campus trivia · Lot 49</p>
        <h1 className="halo-strong mt-2 text-[clamp(56px,11vw,112px)] uppercase leading-[0.9] tracking-[0.14em]">
          Mavrillion
        </h1>
        <p className="read halo mt-3 max-w-md text-[18px] leading-snug">
          {ROUNDS} questions, {ROUND_MS / 1000} seconds each. Less obvious answers drive farther and park closer to the front.
        </p>
        <p className="read halo plate mt-2 max-w-md text-[14px] leading-snug text-[var(--ink-soft)]">
          Answer tiers are set in advance for each question, not measured from other players.
        </p>
        <button
          onClick={onPlay}
          disabled={busy}
          autoFocus
          className="pointer-events-auto mt-5 rounded-[4px] bg-[#b9501a] px-10 py-3 text-[28px] uppercase tracking-[0.3em] text-white shadow-[0_6px_18px_rgba(120,50,10,0.45),inset_0_-3px_0_rgba(0,0,0,0.18),inset_0_2px_0_rgba(255,255,255,0.25)] ring-2 ring-white/85 transition hover:bg-[#a84714] active:translate-y-px disabled:opacity-70"
        >
          {busy ? "Starting…" : "Play"}
        </button>
        {error && (
          <p role="alert" className="halo mt-3 text-[18px] text-[#ffd2c2]">
            {error}
          </p>
        )}
        <p className="halo plate mt-4 text-[15px] tracking-[0.08em] text-[var(--ink-soft)]">
          Score up to {MAX_SCORE}. Independent student project, not an official UTA service.
        </p>
      </div>
    </section>
  );
}
