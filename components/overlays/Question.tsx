"use client";

import { useEffect, useRef, useState } from "react";
import Panel, { Button } from "./Panel";
import type { DeadlineClock } from "@/lib/client/deadline";
import { MAX_ANSWER_LENGTH } from "@/lib/game/config";
import type { Hint } from "@/lib/game/machine";
import type { PublicRound } from "@/lib/game/types";

interface Props {
  round: PublicRound;
  clock: DeadlineClock;
  score: number;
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
};

export default function Question(p: Props) {
  const [text, setText] = useState("");
  const [remaining, setRemaining] = useState(p.clock.remainingMs());
  const inputRef = useRef<HTMLInputElement>(null);
  const onTimeUp = useRef(p.onTimeUp);
  onTimeUp.current = p.onTimeUp;

  // Smooth display: derived from the absolute deadline on every frame.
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

  // Time-up detection uses timers (which still fire, throttled, in hidden tabs) and a
  // visibility check; the deadline itself never moves, so hiding the tab adds no time.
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

  // Predictable focus: back in the input whenever the round is playable again.
  useEffect(() => {
    if (p.active) inputRef.current?.focus();
  }, [p.active]);
  useEffect(() => {
    if (p.incorrect > 0) setText("");
  }, [p.incorrect]);

  const pct = Math.min(100, (remaining / p.round.durationMs) * 100);
  const seconds = Math.ceil(remaining / 1000);
  const low = seconds <= 5;
  const busy = !p.active;

  return (
    <Panel label="Question">
      <div className="flex items-center justify-between text-xs font-bold uppercase">
        <span>
          Round {p.round.index + 1} of {p.round.total} · {p.round.category}
        </span>
        <span aria-label={`Score ${p.score}`}>{p.score} pts</span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <div
          className="h-3 flex-1 border-2 border-slate-900 bg-slate-200"
          role="progressbar"
          aria-label="Time remaining"
          aria-valuemin={0}
          aria-valuemax={p.round.durationMs / 1000}
          aria-valuenow={seconds}
        >
          <div
            className={`h-full ${low ? "bg-red-500" : "bg-emerald-500"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className={`w-10 text-right text-sm font-bold ${low ? "text-red-600" : ""}`} role="timer">
          {seconds}s
        </span>
      </div>
      <p className="mt-2 text-lg font-bold">{p.round.prompt}</p>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = text.trim();
          if (v && p.active) p.onSubmit(v);
        }}
      >
        <input
          ref={inputRef}
          aria-label="Your answer"
          value={text}
          readOnly={busy}
          maxLength={MAX_ANSWER_LENGTH}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type your answer"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          className={`min-w-0 flex-1 border-4 border-slate-900 px-2 py-2 text-base ${
            p.hint === "incorrect" || p.hint === "ambiguous" ? "shake" : ""
          }`}
          key={p.incorrect}
        />
        <Button type="submit" aria-label="Submit answer" disabled={busy || !text.trim()}>
          Go
        </Button>
      </form>
      <div className="mt-2 flex items-center justify-between text-xs">
        <span
          role="status"
          aria-live="polite"
          className={p.hint === "network" ? "text-amber-800" : "text-red-700"}
        >
          {busy && !p.pendingFinish
            ? "Checking…"
            : p.pendingFinish === "timeout"
              ? "Time's up…"
              : HINT_TEXT[p.hint] || "\u00a0"}
        </span>
        <button className="underline disabled:opacity-50" onClick={p.onSkip} disabled={busy}>
          Skip (0 pts)
        </button>
      </div>
    </Panel>
  );
}
