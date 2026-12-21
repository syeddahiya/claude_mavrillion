"use client";

import { useEffect, useRef, useState } from "react";
import type { AudioManager } from "@/lib/audio/audio";
import type { RoundResult, Tier } from "@/lib/game/types";
import { TIER_POINTS } from "@/lib/game/config";
import { driveDuration } from "@/lib/scene/motion";
import type { SceneController } from "@/lib/scene/scene";
import { UNITS_PER_GAME_METRE } from "@/lib/scene/world";
import Reveal from "./Reveal";

/**
 * Development-only presentation preview (open the page with ?dev in a
 * development build, or a build with NEXT_PUBLIC_MAV_DEV_TOOLS=1). It drives
 * the scene directly and never calls the game API, so it cannot award or
 * record a score. It is not a public play mode: there are no questions.
 */
export default function DevPreview({ scene, audio, onClose }: { scene: SceneController | null; audio: AudioManager; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState<{ r: RoundResult; leaving: boolean } | null>(null);
  const score = useRef(0);
  const [label, setLabel] = useState("Preview: 0 m");
  const [perf, setPerf] = useState("");

  // Live frame-rate readout so the scene can be measured on real devices.
  useEffect(() => {
    if (!scene) return;
    const id = setInterval(() => {
      const st = scene.stats();
      setPerf(`${st.fps.toFixed(0)} fps · p95 ${st.frameMsP95.toFixed(0)} ms · ${st.quality}`);
    }, 1000);
    return () => clearInterval(id);
  }, [scene]);

  async function reward(tier: Tier) {
    if (!scene || busy) return;
    setBusy(true);
    await audio.start();
    scene.setMode("play");
    const pts = TIER_POINTS[tier];
    const next = Math.min(700, score.current + pts);
    const r: RoundResult = { index: 99, outcome: "accepted", answerId: null, label: "Preview answer", tier, points: pts };
    setReveal({ r, leaving: false });
    audio.reward(tier);
    await Promise.all([scene.celebrate(tier), new Promise((res) => setTimeout(res, tier === "mavrillion" ? 2600 : 1000))]);
    setReveal({ r, leaving: true });
    audio.drive(driveDuration((next - score.current) * UNITS_PER_GAME_METRE), pts / 100);
    const t0 = performance.now();
    await scene.driveToScore(next, tier);
    const secs = ((performance.now() - t0) / 1000).toFixed(2);
    score.current = next;
    setReveal(null);
    setLabel(`Preview: ${next} m (last drive +${pts} m in ${secs} s)`);
    setBusy(false);
  }

  async function park(target: number) {
    if (!scene || busy) return;
    setBusy(true);
    await audio.start();
    scene.setMode("play");
    if (target > score.current) {
      audio.drive(driveDuration((target - score.current) * UNITS_PER_GAME_METRE), 0.6);
      await scene.driveToScore(target);
    }
    score.current = Math.max(score.current, target);
    audio.indicator(4);
    const id = await scene.parkForScore(score.current);
    audio.parked();
    scene.setMode("results");
    setLabel(`Preview: parked in stall ${id} at ${score.current} m`);
    setBusy(false);
  }

  function reset() {
    scene?.reset();
    scene?.setMode("intro");
    score.current = 0;
    setReveal(null);
    setLabel("Preview: 0 m");
  }

  const btn = "rounded-full bg-[rgba(12,28,52,0.7)] px-3 py-1.5 text-xs font-bold ring-1 ring-white/60 hover:bg-[rgba(12,28,52,0.85)] disabled:opacity-40";
  return (
    <>
      {reveal && <Reveal result={reveal.r} leaving={reveal.leaving} reduceMotion={false} />}
      <aside
        aria-label="Development preview"
        className="fixed left-3 z-30 flex max-w-[300px] flex-col gap-2 rounded-2xl bg-[rgba(12,28,52,0.55)] p-3 text-[var(--ink)] ring-1 ring-white/40 backdrop-blur"
        style={{ bottom: "86px" }}
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.18em]">Development preview</p>
        <p className="font-mono text-xs" data-testid="dev-label">{label}</p>
        <p className="font-mono text-[11px] opacity-80" data-testid="dev-perf" aria-live="off">{perf}</p>
        <div className="flex flex-wrap gap-1.5">
          <button className={btn} disabled={busy} onClick={() => reward("common")}>+10 Common</button>
          <button className={btn} disabled={busy} onClick={() => reward("rare")}>+70 Rare</button>
          <button className={btn} disabled={busy} onClick={() => reward("mavrillion")}>+100 Mavrillion</button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button className={btn} disabled={busy} onClick={() => park(score.current)}>Park here</button>
          <button className={btn} disabled={busy} onClick={() => park(700)}>Park at 700</button>
          <button className={btn} disabled={busy} onClick={reset}>Reset</button>
          <button className={btn} onClick={onClose}>Close</button>
        </div>
      </aside>
    </>
  );
}
