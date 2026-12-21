"use client";

import { useEffect, useRef, useState } from "react";
import Panel, { Button } from "./Panel";

interface Props {
  prompt: string;
  durationMs: number;
  startedAt: number; // performance.now() at receipt
  submitting: boolean;
  /** Increments each time the server rejects an answer, to trigger feedback. */
  incorrectCount: number;
  onSubmit: (answer: string) => void;
  onSkip: () => void;
  onTimeUp: () => void;
}

export default function Question(p: Props) {
  const [text, setText] = useState("");
  const [remaining, setRemaining] = useState(p.durationMs);
  const inputRef = useRef<HTMLInputElement>(null);
  const timeUpRef = useRef(p.onTimeUp);
  timeUpRef.current = p.onTimeUp;

  useEffect(() => {
    const id = setInterval(() => {
      const left = Math.max(0, p.durationMs - (performance.now() - p.startedAt));
      setRemaining(left);
      if (left <= 0) {
        clearInterval(id);
        timeUpRef.current();
      }
    }, 100);
    return () => clearInterval(id);
  }, [p.durationMs, p.startedAt]);

  useEffect(() => {
    if (p.incorrectCount > 0) {
      setText("");
      inputRef.current?.focus();
    }
  }, [p.incorrectCount]);

  const pct = (remaining / p.durationMs) * 100;
  const seconds = Math.ceil(remaining / 1000);

  return (
    <Panel>
      <div className="flex items-center justify-between text-xs font-bold uppercase">
        <span>Round 1 of 1</span>
        <span className={seconds <= 5 ? "text-red-600" : ""}>{seconds}s</span>
      </div>
      <div className="mt-1 h-3 border-2 border-slate-900 bg-slate-200">
        <div
          className={`h-full ${seconds <= 5 ? "bg-red-500" : "bg-emerald-500"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-3 text-lg font-bold">{p.prompt}</p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && !p.submitting) p.onSubmit(text.trim());
        }}
      >
        <input
          key={p.incorrectCount}
          ref={inputRef}
          autoFocus
          value={text}
          maxLength={100}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type your answer"
          autoComplete="off"
          autoCapitalize="off"
          enterKeyHint="send"
          className={`min-w-0 flex-1 border-4 border-slate-900 px-2 py-2 text-base ${
            p.incorrectCount ? "shake" : ""
          }`}
        />
        <Button type="submit" disabled={p.submitting || !text.trim()}>
          Go
        </Button>
      </form>
      <div className="mt-2 flex items-center justify-between text-xs">
        <span className="text-red-700">
          {p.incorrectCount > 0 ? "Not recognized. Try again." : "\u00a0"}
        </span>
        <button className="underline" onClick={p.onSkip}>
          Skip (0 pts)
        </button>
      </div>
    </Panel>
  );
}
