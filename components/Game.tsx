"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import PixiScene from "./PixiScene";
import Intro from "./overlays/Intro";
import Question from "./overlays/Question";
import Reveal from "./overlays/Reveal";
import Results from "./overlays/Results";
import { api } from "@/lib/client/api";
import { createDeadlineClock, type DeadlineClock } from "@/lib/client/deadline";
import { MAX_SCORE } from "@/lib/game/config";
import { initialState, reducer } from "@/lib/game/machine";
import type { SceneController } from "@/lib/scene/scene";

const REVEAL_MS = 1100;

export default function Game() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [resultsTry, setResultsTry] = useState(0);
  const scene = useRef<SceneController | null>(null);
  const clock = useRef<DeadlineClock | null>(null);
  const inFlight = useRef(false); // synchronous guard against duplicate submissions
  const reduceMotion = useRef(false);

  useEffect(() => {
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  const onReady = useCallback((c: SceneController) => {
    scene.current = c;
  }, []);

  // STARTING_ROUND: ask the server for the round. The 25 s clock starts server-side now.
  useEffect(() => {
    if (state.phase !== "STARTING_ROUND" || state.error) return;
    let cancelled = false;
    const key = state.key;
    (async () => {
      const r = state.token && state.results.length ? await api.next(state.token) : await api.start();
      if (cancelled) return;
      if (r.kind !== "ok") {
        dispatch({
          type: "LOAD_FAILED",
          key,
          message: r.kind === "network" ? "Could not reach the server." : r.error.error,
        });
        return;
      }
      const { round, token, runId } = r.data;
      clock.current = createDeadlineClock(round.deadlineAt, round.serverNow, r.sentPerf, r.recvPerf);
      inFlight.current = false;
      dispatch({ type: "ROUND_LOADED", key, token, runId, round });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.key, state.error]);

  // Skip / timeout: finish the round on the server.
  useEffect(() => {
    if (state.phase !== "VALIDATING_ANSWER" || !state.pendingFinish || !state.token) return;
    let cancelled = false;
    const { key, token, pendingFinish } = state;
    (async () => {
      const r = await api.finish(token, pendingFinish);
      if (cancelled) return;
      if (r.kind === "ok") {
        dispatch({ type: "ROUND_ENDED", key, ...r.data });
      } else {
        // "too early" (clock skew) is retried quietly after a beat.
        const early = r.kind === "error" && r.error.code === "too_early";
        if (early) await new Promise((res) => setTimeout(res, 300));
        if (!cancelled) dispatch({ type: "REQUEST_FAILED", key, silent: early });
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.pendingFinish, state.key]);

  // Reveal, then drive.
  useEffect(() => {
    if (state.phase !== "ANSWER_REVEAL") return;
    const key = state.key;
    const id = setTimeout(
      () => dispatch({ type: "REVEAL_DONE", key }),
      reduceMotion.current ? 300 : REVEAL_MS,
    );
    return () => clearTimeout(id);
  }, [state.phase, state.key]);

  useEffect(() => {
    if (state.phase !== "VEHICLE_MOVEMENT") return;
    let cancelled = false;
    const key = state.key;
    (scene.current ? scene.current.driveToScore(state.score) : Promise.resolve()).then(() => {
      if (!cancelled) dispatch({ type: "MOVE_DONE", key });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.key]);

  // Final parking, concurrently with fetching the answer banks (allowed: run is complete).
  useEffect(() => {
    if (state.phase !== "FINAL_PARKING") return;
    let cancelled = false;
    const key = state.key;
    (scene.current ? scene.current.parkForScore(state.score) : Promise.resolve(0)).then(() => {
      if (!cancelled) dispatch({ type: "PARK_DONE", key });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.key]);

  useEffect(() => {
    if ((state.phase !== "FINAL_PARKING" && state.phase !== "RESULTS") || state.summary || !state.token)
      return;
    let cancelled = false;
    const key = state.key;
    api.results(state.token).then((r) => {
      if (!cancelled && r.kind === "ok") dispatch({ type: "RESULTS_LOADED", key, summary: r.data });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.key, state.summary === null, resultsTry]);

  function submit(answer: string) {
    if (state.phase !== "QUESTION_ACTIVE" || inFlight.current || !state.token) return;
    inFlight.current = true;
    const { key, token } = state;
    dispatch({ type: "SUBMIT", key });
    api.answer(token, answer).then((r) => {
      inFlight.current = false;
      if (r.kind !== "ok") {
        dispatch({ type: "REQUEST_FAILED", key });
      } else if (r.data.status === "incorrect") {
        dispatch({ type: "ANSWER_INCORRECT", key, ambiguous: r.data.ambiguous });
      } else {
        const { token: next, result, score, done } = r.data;
        dispatch({ type: "ROUND_ENDED", key, token: next, result, score, done });
      }
    });
  }

  const lastResult = state.results[state.results.length - 1];
  const playing = state.phase === "QUESTION_ACTIVE" || state.phase === "VALIDATING_ANSWER";

  return (
    <main className="fixed inset-0">
      {/* Mounted once; never inside a conditional. */}
      <PixiScene onReady={onReady} />
      {state.phase === "INTRO" && (
        <Intro onStart={() => dispatch({ type: "START_RUN" })} error={state.error} />
      )}
      {state.phase === "STARTING_ROUND" && (
        <div className="pointer-events-none fixed inset-x-0 top-0 p-3 text-center">
          <div className="pointer-events-auto mx-auto w-full max-w-md border-4 border-slate-900 bg-white/95 p-3 text-sm font-bold">
            {state.error ? (
              <>
                <span role="alert">{state.error}</span>{" "}
                <button className="underline" onClick={() => dispatch({ type: "RETRY_LOAD" })}>
                  Retry
                </button>
              </>
            ) : (
              <span role="status">Loading next question…</span>
            )}
          </div>
        </div>
      )}
      {playing && state.round && clock.current && (
        <Question
          key={state.key}
          round={state.round}
          clock={clock.current}
          score={state.score}
          active={state.phase === "QUESTION_ACTIVE"}
          pendingFinish={state.pendingFinish}
          hint={state.hint}
          incorrect={state.incorrect}
          onSubmit={submit}
          onSkip={() => dispatch({ type: "SKIP", key: state.key })}
          onTimeUp={() => dispatch({ type: "TIME_UP", key: state.key })}
        />
      )}
      {(state.phase === "ANSWER_REVEAL" || state.phase === "VEHICLE_MOVEMENT") && lastResult && (
        <Reveal
          result={lastResult}
          score={state.score}
          moveDone={state.phase === "VEHICLE_MOVEMENT" && state.moveDone}
          last={state.done}
          onContinue={() => dispatch({ type: "CONTINUE", key: state.key })}
        />
      )}
      {state.phase === "RESULTS" && (
        <Results
          score={state.score}
          max={MAX_SCORE}
          results={state.results}
          summary={state.summary}
          onRetry={() => setResultsTry((n) => n + 1)}
          onAgain={() => {
            scene.current?.reset();
            dispatch({ type: "RESET" });
          }}
        />
      )}
    </main>
  );
}
