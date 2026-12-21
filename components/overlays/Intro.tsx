import Panel, { Button } from "./Panel";
import { MAX_SCORE, ROUNDS, ROUND_MS } from "@/lib/game/config";

export default function Intro({
  onStart,
  error,
}: {
  onStart: () => void;
  error: string | null;
}) {
  return (
    <Panel label="Welcome">
      <h1 className="text-3xl font-black tracking-tight">Mavrillion</h1>
      <p className="mt-2 text-sm">
        {ROUNDS} campus questions, {ROUND_MS / 1000} seconds each, retries allowed until time runs
        out. The rarer your answer, the farther the car drives through the lot (max {MAX_SCORE}).
      </p>
      <div className="mt-4">
        <Button onClick={onStart} autoFocus>
          Start development challenge
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-bold text-red-700">
          {error}
        </p>
      )}
      <p className="mt-3 text-[10px] text-slate-500">
        Development build. Independent student project; not an official UTA service.
      </p>
    </Panel>
  );
}
