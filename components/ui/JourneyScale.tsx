"use client";

import { useEffect, useRef } from "react";
import { MAX_SCORE } from "@/lib/game/config";
import type { SceneController } from "@/lib/scene/scene";
import { CarMarker } from "./icons";

/**
 * Persistent journey scale: 0-700 m with ticks, completed and remaining
 * segments and a car marker. It subscribes to the scene and updates the DOM
 * directly each time the car physically moves, so the marker and readout are
 * synchronised with the vehicle (no React render per frame).
 */
export default function JourneyScale({ scene }: { scene: SceneController | null }) {
  const fill = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!scene) return;
    return scene.onTravel((m) => {
      const f = Math.min(1, Math.max(0, m / MAX_SCORE));
      if (fill.current) fill.current.style.transform = `scaleX(${f})`;
      if (marker.current) marker.current.style.left = `${f * 100}%`;
      if (readout.current) readout.current.textContent = `${Math.round(m)} m`;
      root.current?.setAttribute("aria-valuenow", String(Math.round(m)));
    });
  }, [scene]);

  const ticks = Array.from({ length: 15 }, (_, i) => i * 50);
  return (
    <div
      ref={root}
      role="meter"
      aria-label="Distance travelled through Lot 49"
      aria-valuemin={0}
      aria-valuemax={MAX_SCORE}
      aria-valuenow={0}
      className="pointer-events-none fixed inset-x-0 z-10 mx-auto w-[min(680px,calc(100vw-40px))]"
      style={{ bottom: "max(14px, env(safe-area-inset-bottom))" }}
    >
      <div className="relative h-9">
        {/* Marker + live readout */}
        <div ref={marker} className="absolute bottom-[10px] -translate-x-1/2 transition-none" style={{ left: "0%" }}>
          <div className="flex flex-col items-center">
            <span ref={readout} className="halo plate px-1.5! py-0.5! whitespace-nowrap font-mono text-[13px] font-bold leading-none tabular-nums">
              0 m
            </span>
            <span className="mt-0.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]">
              <CarMarker />
            </span>
          </div>
        </div>
      </div>
      {/* Track: painted-road style, remaining dashed, completed solid */}
      <div className="relative h-[7px] rounded-full bg-[rgba(12,28,52,0.55)] ring-1 ring-white/60">
        <div
          ref={fill}
          className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-gradient-to-r from-[#ffbf5a] to-[#df7236]"
          style={{ transform: "scaleX(0)" }}
        />
        <div className="absolute inset-0 rounded-full bg-[repeating-linear-gradient(90deg,transparent_0_10px,rgba(255,253,246,0.35)_10px_16px)]" />
      </div>
      <div className="relative mt-1 h-6">
        <div className="plate absolute -inset-x-4 -top-0.5 -bottom-1 rounded-lg! bg-[rgba(7,17,36,0.74)]! p-0!" aria-hidden />
        {ticks.map((t) => (
          <span key={t} className="absolute top-0 -translate-x-1/2" style={{ left: `${(t / MAX_SCORE) * 100}%` }}>
            <span className={`mx-auto block w-px bg-white/80 ${t % 100 === 0 ? "h-2" : "h-1"}`} />
            {(t === 0 || t === 700 || t % 100 === 0) && (
              <span className={`halo font-mono text-[10px] leading-none ${t % 350 === 0 ? "" : "hidden sm:inline"}`}>{t === 700 ? "700 m" : t}</span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
