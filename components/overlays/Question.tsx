"use client";

import { useEffect, useRef, useState } from "react";
import type { DeadlineClock } from "@/lib/client/deadline";
import { MAX_ANSWER_LENGTH } from "@/lib/game/config";
import type { Hint } from "@/lib/game/machine";
import type { PublicRound } from "@/lib/game/types";

interface Props {
  round: PublicRound;
  clock: DeadlineClock;
  /** True while the round is playable and the input accepts submissions. */
  active: boolean;
  pendingFinish: "skip" | "timeout" | null;
  hint: Hint;
  incorrect: number;
  onSubmit: (answer: string) => void;
  onSkip: () => void;
  onTimeUp: () => void;
}

const HINT_TEXT: Record<Hint, string> = {
  none: "",
  incorrect: "Not recognized. Try again.",
  ambiguous: "That could mean more than one answer. Be more specific.",
  network: "Connection problem. Your answer was not judged. Try again.",
  limit: "No more guesses this round.",
};

/**
 * The question floats in the quiet sky region above the campus. Logic is
 * unchanged from Milestone 2 (absolute server deadline, focus kept for fast
 * retries); only the presentation is new.
 */
export default function Question(p: Props) {
  const [text, setText] = useState("");
  const [remaining, setRemaining] = useState(p.clock.remainingMs());
  const inputRef = useRef<HTMLInputElement>(null);
  const onTimeUp = useRef(p.onTimeUp);
  onTimeUp.current = p.onTimeUp;

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      setRemaining(p.clock.remainingMs());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const vis = () => setRemaining(p.clock.remainingMs());
    document.addEventListener("visibilitychange", vis);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [p.clock]);

  useEffect(() => {
    if (!p.active) return;
    let id: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(id);
      const left = p.clock.remainingMs();
      if (left <= 0) onTimeUp.current();
      else id = setTimeout(check, Math.min(left + 30, 1000));
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [p.active, p.clock]);

  useEffect(() => {
    if (p.active) inputRef.current?.focus({ preventScroll: true });
  }, [p.active]);
  useEffect(() => {
    if (p.incorrect > 0) setText("");
  }, [p.incorrect]);

  const frac = Math.min(1, remaining / p.round.durationMs);
  const seconds = Math.ceil(remaining / 1000);
  const low = seconds <= 5;
  const busy = !p.active;
  const wrong = p.hint === "incorrect" || p.hint === "ambiguous" || p.hint === "limit";
  const C = 2 * Math.PI * 19;

  return (
    <section aria-label="Question" className="pointer-events-none fixed inset-x-0 z-10 flex justify-center px-4" style={{ top: "calc(max(12px, env(safe-area-inset-top)) + 58px)" }}>
      <div className="scrim rise-in w-full max-w-[720px]">
        <p className="halo plate mx-auto w-fit text-center text-[14px] uppercase tracking-[0.2em] text-[var(--hud-gold)] sm:text-[16px] sm:tracking-[0.32em]">
          Round {p.round.index + 1} of {p.round.total} <span className="text-[var(--ink-soft)]">· {p.round.category}</span>
        </p>
        <h2 className="halo-strong mt-2 text-balance text-center text-[clamp(30px,4.4vw,46px)] leading-[1.05] tracking-[0.02em]">
          {p.round.prompt}
        </h2>
        <p className="halo plate mx-auto mt-2 w-fit text-center text-[16px] tracking-[0.14em] text-[var(--ink-soft)] sm:text-[17px] sm:tracking-[0.22em]">
          <span aria-hidden>▼ </span>rarer answers drive farther<span aria-hidden> ▼</span>
        </p>
        <form
          className="pointer-events-auto mt-4 flex items-center gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            const v = text.trim();
            if (v && p.active) p.onSubmit(v);
          }}
        >
          <div
            className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[rgba(7,17,36,0.72)]"
            role="timer"
            aria-label={`${seconds} seconds left`}
          >
            <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx="22" cy="22" r="19" fill="none" stroke="rgba(255,253,246,0.35)" strokeWidth="3" />
              <circle
                cx="22"
                cy="22"
                r="19"
                fill="none"
                stroke={low ? "#ffb35a" : "#fffdf6"}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - frac)}
              />
            </svg>
            <span className={`relative text-[24px] leading-none tabular-nums ${low ? "text-[#ffd09a]" : ""}`}>{seconds}</span>
          </div>
          <input
            ref={inputRef}
            aria-label="Your answer"
            aria-describedby="answer-status"
            aria-invalid={wrong || undefined}
            value={text}
            readOnly={busy}
            maxLength={MAX_ANSWER_LENGTH}
            onChange={(e) => setText(e.target.value)}
            placeholder="type one answer…"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            key={p.incorrect}
            className={`glass-field h-12 min-w-0 flex-1 rounded-[4px] border-2! border-[var(--hud-cyan)]! px-4 text-[24px] tracking-[0.06em] text-[var(--ink)] placeholder:text-[rgba(255,253,246,0.8)] focus:border-[var(--accent)] focus:outline-none focus-visible:outline-none ${
              wrong ? "shake border-[#ffb39a]" : ""
            }`}
          />
          <button
            type="submit"
            aria-label="Drive: submit answer"
            disabled={busy || !text.trim()}
            className="h-12 shrink-0 rounded-[4px] bg-[#b9501a] px-2.5 text-[20px] uppercase tracking-[0.14em] sm:px-4 sm:text-[22px] sm:tracking-[0.24em] text-white shadow-[0_4px_12px_rgba(120,50,10,0.4)] ring-2 ring-white/70 transition hover:bg-[#a84714] disabled:bg-[rgba(7,17,36,0.7)] disabled:text-[var(--ink-soft)] disabled:ring-white/40"
          >
            Drive
          </button>
        </form>
        <div className="mt-2 flex min-h-7 items-center justify-between gap-3 px-1 text-[18px] tracking-[0.06em]">
          <span id="answer-status" role="status" aria-live="polite" className={`halo ${p.hint === "network" ? "text-[#ffe2a8]" : "text-[#ffd6c9]"}`}>
            {busy && !p.pendingFinish
              ? "Checking…"
              : p.pendingFinish === "timeout"
                ? "Time's up…"
                : HINT_TEXT[p.hint] || "\u00a0"}
          </span>
          <button className="halo pointer-events-auto rounded-full px-2 py-1 uppercase tracking-[0.16em] text-[var(--ink-soft)] underline-offset-4 hover:underline disabled:opacity-50" onClick={p.onSkip} disabled={busy}>
            Skip · 0 pts
          </button>
        </div>
      </div>
    </section>
  );
}
