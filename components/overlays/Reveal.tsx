import type { AnswerResponse } from "@/lib/game/types";
import Panel, { Button } from "./Panel";

const TIER_LABEL: Record<string, string> = {
  common: "Common",
  familiar: "Familiar",
  uncommon: "Uncommon",
  rare: "Rare",
  exceptional: "Exceptional",
  mavrillion: "MAVRILLION",
};

export type RevealData =
  | Extract<AnswerResponse, { status: "accepted" }>
  | { status: "none"; reason: "timeout" | "skip" };

export default function Reveal({
  data,
  driving,
  onContinue,
}: {
  data: RevealData;
  driving: boolean;
  onContinue: () => void;
}) {
  return (
    <Panel>
      {data.status === "accepted" ? (
        <>
          <p className="text-xs font-bold uppercase text-slate-500">Accepted</p>
          <p className="text-2xl font-black">{data.label}</p>
          <p className="mt-1 text-sm">
            Rarity: <b>{TIER_LABEL[data.tier]}</b> · <b>+{data.points}</b> points
          </p>
        </>
      ) : (
        <>
          <p className="text-2xl font-black">
            {data.reason === "timeout" ? "Time's up" : "Skipped"}
          </p>
          <p className="mt-1 text-sm">No points this round.</p>
        </>
      )}
      <div className="mt-3">
        <Button onClick={onContinue} disabled={driving}>
          {driving ? "Driving…" : "Park the car"}
        </Button>
      </div>
    </Panel>
  );
}
