"use client";

import { useState } from "react";
import { TIER_LABEL } from "@/lib/game/config";
import { shareText } from "@/lib/game/share";
import type { ResultsResponse, RoundResult } from "@/lib/game/types";
import { TIER_VAR } from "@/components/ui/Hud";

/**
 * Compact results, floating in the sky above the parked car. The detailed
 * answer review is collapsed by default so the scene stays the focus.
 * No percentile or statistics are shown: the backend does not supply them yet.
 */
export default function Results({
  score,
  max,
  metres,
  parking,
  results,
  summary,
  onRetry,
  onAgain,
  devReplay,
}: {
  score: number;
  max: number;
  metres: number;
  parking: string | null;
  results: RoundResult[];
  summary: ResultsResponse | null;
  onRetry: () => void;
  onAgain: () => void;
  devReplay: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const share = shareText(results, score, max, typeof location === "undefined" ? "" : location.origin);

  async function copy() {
    try {
      await navigator.clipboard.writeText(share);
      setCopied(true);
    } catch {
      window.prompt("Copy your result", share);
    }
  }

  return (
    <section
      aria-label="Results"
      className="pointer-events-none fixed inset-x-0 z-10 flex justify-center px-4"
      style={{ top: "calc(max(12px, env(safe-area-inset-top)) + 56px)" }}
    >
      <div className="scrim rise-in-slow flex w-full max-w-[560px] flex-col items-center text-center">
        <p className="halo plate text-[11px] font-bold uppercase tracking-[0.24em]">Parked{parking ? ` · ${parking}` : ""}</p>
        <p className="halo-strong mt-1 font-mono text-[clamp(40px,7vw,64px)] font-bold leading-none tabular-nums">
          {score}
          <span className="text-[0.45em] font-normal"> / {max}</span>
        </p>
        <p className="halo mt-1 text-base font-semibold">{Math.round(metres)} m through Lot 49</p>
        <ol className="mt-3 flex gap-1.5" aria-label="Seven-round breakdown">
          {results.map((r) => (
            <li
              key={r.index}
              className="flex h-9 min-w-9 flex-col items-center justify-center rounded-lg px-1.5 ring-1 ring-white/70"
              style={{ background: r.tier ? TIER_VAR[r.tier] : "rgba(12,28,52,0.5)", color: r.tier ? "#14233b" : "var(--ink)" }}
              title={r.tier ? `${TIER_LABEL[r.tier]}: ${r.label}` : r.outcome === "timeout" ? "Time ran out" : "Skipped"}
            >
              <span className="font-mono text-sm font-bold leading-none">{r.points}</span>
            </li>
          ))}
        </ol>
        <div className="pointer-events-auto mt-3 flex flex-wrap justify-center gap-2">
          <button
            onClick={copy}
            className="rounded-full bg-[#b9501a] px-5 py-2 text-sm font-extrabold uppercase tracking-[0.1em] text-white ring-2 ring-white/85 shadow-[0_4px_12px_rgba(120,50,10,0.4)] hover:bg-[#a84714]"
          >
            {copied ? "Copied" : "Share result"}
          </button>
          <button
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="rounded-full bg-[rgba(12,28,52,0.5)] px-5 py-2 text-sm font-bold text-[var(--ink)] ring-1 ring-white/70 backdrop-blur-sm hover:bg-[rgba(12,28,52,0.65)]"
          >
            {open ? "Hide answers" : "See answers"}
          </button>
          {devReplay && (
            <button onClick={onAgain} className="rounded-full px-4 py-2 text-xs font-bold text-[var(--ink-soft)] underline">
              Replay (development only)
            </button>
          )}
        </div>
        {open && (
          <div className="pointer-events-auto mt-3 max-h-[38vh] w-full overflow-y-auto rounded-2xl bg-[rgba(12,28,52,0.62)] p-3 text-left text-sm ring-1 ring-white/40 backdrop-blur-md">
            {!summary && (
              <p>
                Loading accepted answers…{" "}
                <button className="underline" onClick={onRetry}>
                  Retry
                </button>
              </p>
            )}
            <ol className="space-y-1.5">
              {results.map((r) => {
                const d = summary?.rounds[r.index];
                return (
                  <li key={r.index}>
                    <details>
                      <summary className="cursor-pointer">
                        <b>{r.index + 1}.</b> {r.outcome === "accepted" ? r.label : r.outcome === "timeout" ? "Time ran out" : "Skipped"}
                        <span className="float-right font-mono">{r.points}</span>
                      </summary>
                      {d && (
                        <div className="mt-1 pl-4 text-xs opacity-95">
                          <p className="italic">{d.prompt}</p>
                          <p className="mt-1">Accepted answers ({d.accepted.length}):</p>
                          <ul className="mt-0.5 columns-2">
                            {d.accepted.map((a) => (
                              <li key={a.label}>
                                {a.label} · <span style={{ color: TIER_VAR[a.tier] }}>{TIER_LABEL[a.tier]}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </details>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
