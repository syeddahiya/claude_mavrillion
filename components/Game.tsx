"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import PixiScene from "./PixiScene";
import Title from "./overlays/Title";
import Question from "./overlays/Question";
import Reveal from "./overlays/Reveal";
import Results from "./overlays/Results";
import DevPreview from "./overlays/DevPreview";
import Hud from "./ui/Hud";
import JourneyScale from "./ui/JourneyScale";
import type { AudioState } from "./ui/AudioToggles";
import { api, captureDevKey } from "@/lib/client/api";
import { createDeadlineClock, type DeadlineClock } from "@/lib/client/deadline";
import { getAudio, loadPrefs } from "@/lib/audio/audio";
import { MAX_SCORE } from "@/lib/game/config";
import { initialState, reducer } from "@/lib/game/machine";
import type { TodayResponse, Tier } from "@/lib/game/types";
import { driveDuration } from "@/lib/scene/motion";
import type { SceneController } from "@/lib/scene/scene";
import { UNITS_PER_GAME_METRE, buildSlots, parkingQuality } from "@/lib/scene/world";

/** Minimum time the rarity reveal holds before the car drives (ms). Short for low tiers. */
const REVEAL_MS: Record<Tier | "none", number> = {
  none: 900,
  common: 900,
  familiar: 1000,
  uncommon: 1150,
  rare: 1350,
  exceptional: 1550,
  mavrillion: 2600,
};
/** Pause after the car stops before the next question appears (ms). */
const SETTLE_MS = 250;
/** Let the player take in the parking spot before results appear (ms). */
const APPRECIATE_MS = 1100;

export const DEV_TOOLS = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_MAV_DEV_TOOLS === "1";

export default function Game() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [resultsTry, setResultsTry] = useState(0);
  const [scene, setScene] = useState<SceneController | null>(null);
  const [audioState, setAudioState] = useState<AudioState>({ music: true, sfx: true });
  const [parking, setParking] = useState<string | null>(null);
  const [devOpen, setDevOpen] = useState(false);
  // What the server knows about this browser today. `undefined` while loading.
  const [today, setToday] = useState<TodayResponse | null | undefined>(undefined);
  const sceneRef = useRef<SceneController | null>(null);
  const clock = useRef<DeadlineClock | null>(null);
  const inFlight = useRef(false); // synchronous guard against duplicate submissions
  const reduceMotion = useRef(false);
  const audio = getAudio();

  // ?devkey=<key> stores the developer key used to reveal answer banks (server-checked).
  useEffect(() => captureDevKey(), []);

  useEffect(() => {
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setAudioState(loadPrefs());
    setDevOpen(DEV_TOOLS && new URLSearchParams(window.location.search).has("dev"));
  }, []);

  // On load and on returning to the intro: is there a run to resume or a result to view?
  useEffect(() => {
    if (state.phase !== "INTRO") return;
    let cancelled = false;
    api.today().then((r) => {
      if (!cancelled) setToday(r.kind === "ok" ? r.data : null);
    });
    return () => {
      cancelled = true;
    };
  }, [state.phase]);

  const onReady = useCallback((c: SceneController) => {
    sceneRef.current = c;
    setScene(c);
  }, []);

  // Scene mode follows the game phase (intro / play / results); it never remounts.
  useEffect(() => {
    sceneRef.current?.setMode(state.phase === "INTRO" ? "intro" : state.phase === "RESULTS" ? "results" : "play");
  }, [state.phase, scene]);

  async function play() {
    void audio.start();
    audio.ui();
    // Ask again: the page may have been open across midnight or played in another tab.
    const r = await api.today();
    const resume = r.kind === "ok" ? r.data.run : null;
    // Put the car where the run left off while the question (or parking) comes up.
    if (resume && !resume.done && resume.score > 0) void sceneRef.current?.driveToScore(resume.score, null);
    dispatch({ type: "START_RUN", resume });
  }

  function setAudio(p: Partial<AudioState>) {
    const next = { ...audioState, ...p };
    setAudioState(next);
    audio.setPrefs(next);
  }

  // STARTING_ROUND: ask the server for the round. The 25 s clock starts server-side now.
  useEffect(() => {
    if (state.phase !== "STARTING_ROUND" || state.error) return;
    let cancelled = false;
    const key = state.key;
    (async () => {
      const r = state.runId ? await api.next(state.runId) : await api.start();
      if (cancelled) return;
      if (r.kind !== "ok") {
        dispatch({ type: "LOAD_FAILED", key, message: r.kind === "network" ? "Could not reach the server." : r.error.error });
        return;
      }
      const { round, score } = r.data;
      if (round) clock.current = createDeadlineClock(round.deadlineAt, round.serverNow, r.sentPerf, r.recvPerf);
      // Only differs when the server holds more than this page had seen.
      if (score > state.score) void sceneRef.current?.driveToScore(score, null);
      inFlight.current = false;
      dispatch({ type: "ROUND_LOADED", key, view: r.data });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.key, state.error]);

  // Skip / timeout: finish the round on the server.
  useEffect(() => {
    if (state.phase !== "VALIDATING_ANSWER" || !state.pendingFinish || !state.runId || !state.round) return;
    let cancelled = false;
    const { key, runId, round, pendingFinish } = state;
    (async () => {
      const r = await api.finish(runId, round.index, pendingFinish);
      if (cancelled) return;
      if (r.kind === "ok") {
        dispatch({ type: "ROUND_ENDED", key, ...r.data });
      } else {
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

  // Wrong answer: lightweight feedback only (sound + a small nudge), no movement.
  useEffect(() => {
    if (state.incorrect === 0) return;
    audio.incorrect();
    sceneRef.current?.shake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.incorrect]);

  const lastResult = state.results[state.results.length - 1];

  // ANSWER_REVEAL: rarity presentation (scene + audio), then drive. Never consumes answer time:
  // the next round's clock only starts when the server serves it after the drive.
  useEffect(() => {
    if (state.phase !== "ANSWER_REVEAL" || !lastResult) return;
    let cancelled = false;
    const key = state.key;
    const tier = lastResult.tier;
    if (tier) audio.reward(tier);
    else audio.noScore();
    const minMs = reduceMotion.current ? 500 : REVEAL_MS[tier ?? "none"];
    Promise.all([
      tier && sceneRef.current ? sceneRef.current.celebrate(tier) : Promise.resolve(),
      new Promise((r) => setTimeout(r, minMs)),
    ]).then(() => {
      if (!cancelled) dispatch({ type: "REVEAL_DONE", key });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.key]);

  // VEHICLE_MOVEMENT: drive the earned distance, then continue automatically (no Next button).
  useEffect(() => {
    if (state.phase !== "VEHICLE_MOVEMENT") return;
    let cancelled = false;
    const key = state.key;
    const pts = lastResult?.points ?? 0;
    if (pts > 0) audio.drive(driveDuration(pts * UNITS_PER_GAME_METRE, reduceMotion.current), pts / 100);
    (sceneRef.current ? sceneRef.current.driveToScore(state.score, lastResult?.tier ?? null) : Promise.resolve()).then(() => {
      if (!cancelled) dispatch({ type: "MOVE_DONE", key });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.key]);

  useEffect(() => {
    if (state.phase !== "VEHICLE_MOVEMENT" || !state.moveDone) return;
    const key = state.key;
    const id = setTimeout(() => dispatch({ type: "CONTINUE", key }), SETTLE_MS);
    return () => clearTimeout(id);
  }, [state.phase, state.moveDone, state.key]);

  // Final parking, concurrently with fetching the answer banks (allowed: run is complete).
  useEffect(() => {
    if (state.phase !== "FINAL_PARKING") return;
    let cancelled = false;
    const key = state.key;
    const s = sceneRef.current;
    const t = setTimeout(() => audio.indicator(4), 250);
    (s ? s.parkForScore(state.score) : Promise.resolve(-1)).then(async (id) => {
      if (cancelled) return;
      audio.parked();
      const slot = buildSlots().find((x) => x.id === id);
      setParking(slot ? parkingQuality(slot) : null);
      await new Promise((r) => setTimeout(r, reduceMotion.current ? 200 : APPRECIATE_MS));
      if (!cancelled) dispatch({ type: "PARK_DONE", key });
    });
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.key]);

  useEffect(() => {
    if ((state.phase !== "FINAL_PARKING" && state.phase !== "RESULTS") || state.summary || !state.runId) return;
    let cancelled = false;
    const key = state.key;
    api.results(state.runId).then((r) => {
      if (!cancelled && r.kind === "ok") dispatch({ type: "RESULTS_LOADED", key, summary: r.data });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.key, state.summary === null, resultsTry]);

  function submit(answer: string) {
    if (state.phase !== "QUESTION_ACTIVE" || inFlight.current || !state.runId || !state.round) return;
    inFlight.current = true;
    const { key, runId, round } = state;
    dispatch({ type: "SUBMIT", key });
    api.answer(runId, round.index, answer).then((r) => {
      inFlight.current = false;
      if (r.kind !== "ok") {
        dispatch({ type: "REQUEST_FAILED", key });
      } else if (r.data.status === "incorrect") {
        dispatch({ type: "ANSWER_INCORRECT", key, ambiguous: r.data.ambiguous, limit: r.data.limit });
      } else {
        const { result, score, done } = r.data;
        dispatch({ type: "ROUND_ENDED", key, result, score, done });
      }
    });
  }

  const playing = state.phase === "QUESTION_ACTIVE" || state.phase === "VALIDATING_ANSWER";
  const inRun = state.phase !== "INTRO";
  const currentRound =
    state.phase === "RESULTS" || state.phase === "FINAL_PARKING" || state.phase === "INTRO" ? null : Math.min(6, state.results.length - (playing || state.phase === "STARTING_ROUND" ? 0 : 1));

  return (
    <main className="fixed inset-0 select-none">
      {/* Mounted once; never inside a conditional. */}
      <PixiScene onReady={onReady} />
      <Hud
        results={state.results}
        current={currentRound}
        score={state.score}
        audio={audioState}
        onAudio={setAudio}
        showProgress={inRun}
        scene={scene}
      />
      <JourneyScale scene={scene} />
      {state.phase === "INTRO" && !devOpen && (
        <Title onPlay={play} error={state.error} today={today} />
      )}
      {state.phase === "STARTING_ROUND" && state.error && (
        <div className="fixed inset-x-0 top-24 z-10 flex justify-center px-4">
          <p role="alert" className="halo scrim text-center">
            {state.error}{" "}
            <button className="underline" onClick={() => dispatch({ type: "RETRY_LOAD" })}>
              Retry
            </button>
          </p>
        </div>
      )}
      {playing && state.round && clock.current && (
        <Question
          key={state.key}
          round={state.round}
          clock={clock.current}
          active={state.phase === "QUESTION_ACTIVE"}
          pendingFinish={state.pendingFinish}
          hint={state.hint}
          incorrect={state.incorrect}
          onSubmit={submit}
          onSkip={() => dispatch({ type: "SKIP", key: state.key })}
          onTimeUp={() => dispatch({ type: "TIME_UP", key: state.key })}
        />
      )}
      {(state.phase === "ANSWER_REVEAL" || (state.phase === "VEHICLE_MOVEMENT" && !state.moveDone)) && lastResult && (
        <Reveal result={lastResult} leaving={state.phase === "VEHICLE_MOVEMENT"} reduceMotion={reduceMotion.current} />
      )}
      {state.phase === "RESULTS" && (
        <Results
          score={state.score}
          max={MAX_SCORE}
          metres={state.score}
          parking={parking}
          results={state.results}
          summary={state.summary}
          onRetry={() => setResultsTry((n) => n + 1)}
          onAgain={async () => {
            await api.devReset();
            setToday(undefined);
            sceneRef.current?.reset();
            setParking(null);
            dispatch({ type: "RESET" });
          }}
          devReplay={DEV_TOOLS}
        />
      )}
      {devOpen && state.phase === "INTRO" && <DevPreview scene={scene} audio={audio} onClose={() => setDevOpen(false)} />}
    </main>
  );
}
