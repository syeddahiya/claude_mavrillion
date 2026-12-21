import { TIER_LABEL } from "@/lib/game/config";
import type { RoundResult } from "@/lib/game/types";
import Panel, { Button } from "./Panel";

export default function Reveal({
  result,
  score,
  moveDone,
  last,
  onContinue,
}: {
  result: RoundResult;
  score: number;
  moveDone: boolean;
  last: boolean;
  onContinue: () => void;
}) {
  return (
    <Panel label="Answer result">
      <div role="status" aria-live="polite">
        {result.outcome === "accepted" && result.tier ? (
          <>
            <p className="text-xs font-bold uppercase text-slate-500">Accepted</p>
            <p className="text-2xl font-black">{result.label}</p>
            <p className="mt-1 text-sm">
              <b>{TIER_LABEL[result.tier]}</b> · <b>+{result.points}</b> points · total{" "}
              <b>{score}</b>
            </p>
          </>
        ) : (
          <>
            <p className="text-2xl font-black">
              {result.outcome === "timeout" ? "Time's up" : "Skipped"}
            </p>
            <p className="mt-1 text-sm">No points this round · total {score}</p>
          </>
        )}
      </div>
      <div className="mt-3">
        <Button onClick={onContinue} disabled={!moveDone}>
          {!moveDone ? "Driving…" : last ? "Park the car" : "Next question"}
        </Button>
      </div>
    </Panel>
  );
}
