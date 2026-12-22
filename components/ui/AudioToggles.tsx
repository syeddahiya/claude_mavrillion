"use client";

import { MusicIcon, SoundIcon } from "./icons";

export interface AudioState {
  music: boolean;
  sfx: boolean;
}

/** Two discreet, separately mutable audio controls (music + ambience, sound effects). */
export default function AudioToggles({ state, onChange }: { state: AudioState; onChange: (s: Partial<AudioState>) => void }) {
  const btn =
    "grid h-10 w-10 place-items-center rounded-[4px] bg-[rgba(7,17,36,0.55)] text-[var(--ink)] ring-1 ring-white/50 backdrop-blur-sm transition hover:bg-[rgba(12,28,52,0.6)]";
  return (
    <div className="pointer-events-auto flex flex-col gap-1.5 sm:flex-row sm:gap-2">
      <button className={btn} aria-pressed={state.music} aria-label={state.music ? "Music on" : "Music off"} title="Music" onClick={() => onChange({ music: !state.music })}>
        <MusicIcon off={!state.music} />
      </button>
      <button className={btn} aria-pressed={state.sfx} aria-label={state.sfx ? "Sound effects on" : "Sound effects off"} title="Sound effects" onClick={() => onChange({ sfx: !state.sfx })}>
        <SoundIcon off={!state.sfx} />
      </button>
    </div>
  );
}
