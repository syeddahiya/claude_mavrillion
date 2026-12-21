"use client";

import { useState } from "react";
import { TIER_LABEL } from "@/lib/game/config";
import { shareText } from "@/lib/game/share";
import type { ResultsResponse, RoundResult } from "@/lib/game/types";
import Panel, { Button } from "./Panel";

export default function Results({
  score,
  max,
  results,
  summary,
  onRetry,
  onAgain,
}: {
  score: number;
  max: number;
  results: RoundResult[];
  summary: ResultsResponse | null;
  onRetry: () => void;
  onAgain: () => void;
}) {
  const [copied, setCopied] = useState(false);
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
    <Panel scroll label="Results">
      <p className="text-xs font-bold uppercase text-slate-500">Parked</p>
      <p className="text-3xl font-black">
        {score} / {max}
      </p>
      <ol className="mt-2 space-y-1 text-sm">
        {results.map((r) => {
          const detail = summary?.rounds[r.index];
          return (
            <li key={r.index} className="border-2 border-slate-900 p-1.5">
              <div className="flex justify-between gap-2">
                <span>
                  <b>{r.index + 1}.</b>{" "}
                  {r.outcome === "accepted"
                    ? r.label
                    : r.outcome === "timeout"
                      ? "Time ran out"
                      : "Skipped"}
                </span>
                <span className="whitespace-nowrap font-bold">
                  {r.tier ? `${TIER_LABEL[r.tier]} · ` : ""}
                  {r.points}
                </span>
              </div>
              {detail && (
                <details className="mt-1 text-xs">
                  <summary className="cursor-pointer underline">
                    Accepted answers ({detail.accepted.length})
                  </summary>
                  <p className="mt-1 italic">{detail.prompt}</p>
                  <ul className="mt-1">
                    {detail.accepted.map((a) => (
                      <li key={a.label}>
                        {a.label} · {TIER_LABEL[a.tier]} ({a.points})
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          );
        })}
      </ol>
      {!summary && (
        <p className="mt-2 text-xs">
          Loading accepted answers…{" "}
          <button className="underline" onClick={onRetry}>
            Retry
          </button>
        </p>
      )}
      <pre className="mt-3 whitespace-pre-wrap border-2 border-dashed border-slate-400 p-2 text-xs">
        {share}
      </pre>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button onClick={copy} aria-label="Copy result to clipboard">
          {copied ? "Copied" : "Copy result"}
        </Button>
        {process.env.NODE_ENV !== "production" && (
          <Button onClick={onAgain} aria-label="Replay (development only)">
            Replay (dev)
          </Button>
        )}
      </div>
    </Panel>
  );
}
