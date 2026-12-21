import Panel, { Button } from "./Panel";

export default function Intro({ onStart, loading }: { onStart: () => void; loading: boolean }) {
  return (
    <Panel>
      <h1 className="text-3xl font-black tracking-tight">Mavrillion</h1>
      <p className="mt-2 text-sm">
        Answer the campus question. The rarer your answer, the farther the car drives through the
        lot. You get 25 seconds and unlimited retries until time runs out.
      </p>
      <div className="mt-4">
        <Button onClick={onStart} disabled={loading}>
          {loading ? "Loading…" : "Start sample round"}
        </Button>
      </div>
      <p className="mt-3 text-[10px] text-slate-500">
        Vertical slice. Independent student project; not an official UTA service.
      </p>
    </Panel>
  );
}
