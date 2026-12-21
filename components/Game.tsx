"use client";

import { useCallback, useReducer, useRef } from "react";
import PixiScene from "./PixiScene";
import Intro from "./overlays/Intro";
import Question from "./overlays/Question";
import Reveal, { type RevealData } from "./overlays/Reveal";
import Results from "./overlays/Results";
import { MAX_POINTS_PER_ROUND, ROUNDS, routeFraction } from "@/lib/game/scoring";
import type { AnswerResponse, StartResponse } from "@/lib/game/types";
import type { SceneController } from "@/lib/scene/scene";

type State =
  | { phase: "intro"; loading: boolean }
  | {
      phase: "question";
      round: StartResponse;
      startedAt: number;
      submitting: boolean;
      incorrect: number;
    }
  | { phase: "reveal"; reveal: RevealData; points: number; driving: boolean }
  | { phase: "done"; points: number };

type Action =
  | { type: "loading" }
  | { type: "started"; round: StartResponse; startedAt: number }
  | { type: "submitting"; value: boolean }
  | { type: "incorrect" }
  | { type: "reveal"; reveal: RevealData; points: number }
  | { type: "driven" }
  | { type: "done"; points: number }
  | { type: "reset" };

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "loading":
      return { phase: "intro", loading: true };
    case "started":
      return {
        phase: "question",
        round: a.round,
        startedAt: a.startedAt,
        submitting: false,
        incorrect: 0,
      };
    case "submitting":
      return s.phase === "question" ? { ...s, submitting: a.value } : s;
    case "incorrect":
      return s.phase === "question"
        ? { ...s, submitting: false, incorrect: s.incorrect + 1 }
        : s;
    case "reveal":
      return { phase: "reveal", reveal: a.reveal, points: a.points, driving: true };
    case "driven":
      return s.phase === "reveal" ? { ...s, driving: false } : s;
    case "done":
      return { phase: "done", points: a.points };
    case "reset":
      return { phase: "intro", loading: false };
  }
}

export default function Game() {
  const [state, dispatch] = useReducer(reducer, { phase: "intro", loading: false });
  const scene = useRef<SceneController | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const finished = useRef(false);

  const onReady = useCallback((c: SceneController) => {
    scene.current = c;
  }, []);

  const finishRound = useCallback((reveal: RevealData, points: number) => {
    if (finished.current) return;
    finished.current = true;
    dispatch({ type: "reveal", reveal, points });
    const sc = scene.current;
    (sc ? sc.driveTo(routeFraction(points)) : Promise.resolve()).then(() =>
      dispatch({ type: "driven" }),
    );
  }, []);

  async function start() {
    dispatch({ type: "loading" });
    try {
      const res = await fetch("/api/start", { method: "POST" });
      if (!res.ok) throw new Error("start failed");
      const round: StartResponse = await res.json();
      finished.current = false;
      dispatch({ type: "started", round, startedAt: performance.now() });
    } catch {
      dispatch({ type: "reset" });
    }
  }

  async function submit(answer: string) {
    const s = stateRef.current;
    if (s.phase !== "question" || s.submitting) return;
    dispatch({ type: "submitting", value: true });
    try {
      const res = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: s.round.token, answer }),
      });
      const r: AnswerResponse = await res.json();
      if (r.status === "accepted") finishRound(r, r.points);
      else if (r.status === "expired") finishRound({ status: "none", reason: "timeout" }, 0);
      else dispatch({ type: "incorrect" });
    } catch {
      dispatch({ type: "submitting", value: false });
    }
  }

  const onTimeUp = useCallback(() => {
    // A submission already in flight is decided by the server's timestamp instead.
    const s = stateRef.current;
    if (s.phase === "question" && !s.submitting) {
      finishRound({ status: "none", reason: "timeout" }, 0);
    }
  }, [finishRound]);

  async function continueToPark() {
    const s = stateRef.current;
    if (s.phase !== "reveal") return;
    await scene.current?.park();
    dispatch({ type: "done", points: s.points });
  }

  function again() {
    scene.current?.reset();
    dispatch({ type: "reset" });
  }

  return (
    <main className="fixed inset-0">
      {/* Mounted once; never inside a conditional. */}
      <PixiScene onReady={onReady} />
      {state.phase === "intro" && <Intro onStart={start} loading={state.loading} />}
      {state.phase === "question" && (
        <Question
          prompt={state.round.prompt}
          durationMs={state.round.durationMs}
          startedAt={state.startedAt}
          submitting={state.submitting}
          incorrectCount={state.incorrect}
          onSubmit={submit}
          onSkip={() => finishRound({ status: "none", reason: "skip" }, 0)}
          onTimeUp={onTimeUp}
        />
      )}
      {state.phase === "reveal" && (
        <Reveal data={state.reveal} driving={state.driving} onContinue={continueToPark} />
      )}
      {state.phase === "done" && (
        <Results points={state.points} max={MAX_POINTS_PER_ROUND * ROUNDS} onAgain={again} />
      )}
    </main>
  );
}
