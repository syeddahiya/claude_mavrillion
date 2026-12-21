import Panel, { Button } from "./Panel";

export default function Results({
  points,
  max,
  onAgain,
}: {
  points: number;
  max: number;
  onAgain: () => void;
}) {
  return (
    <Panel>
      <p className="text-xs font-bold uppercase text-slate-500">Parked</p>
      <p className="text-3xl font-black">
        {points} / {max}
      </p>
      <p className="mt-1 text-sm">Sample round complete.</p>
      <div className="mt-3">
        <Button onClick={onAgain}>Play again (dev)</Button>
      </div>
    </Panel>
  );
}
