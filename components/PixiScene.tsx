"use client";

import { useEffect, useRef } from "react";
import type { SceneController } from "@/lib/scene/scene";

/**
 * Mounts the PixiJS scene once and keeps it for the whole session.
 * Game state changes never remount this component (it is rendered outside
 * any conditional UI in <Game />). Strict-Mode safe: an abort signal makes a
 * superseded async init destroy itself instead of appending a second canvas.
 */
export default function PixiScene({ onReady }: { onReady: (c: SceneController) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const ctl = new AbortController();
    let controller: SceneController | null = null;

    // Dynamic import keeps pixi.js out of the server render.
    import("@/lib/scene/scene").then(async ({ createScene }) => {
      const c = await createScene(host, ctl.signal);
      if (!c) return;
      if (ctl.signal.aborted) {
        c.destroy();
        return;
      }
      controller = c;
      onReadyRef.current(c);
    });

    return () => {
      ctl.abort();
      controller?.destroy();
    };
  }, []);

  return <div ref={hostRef} id="scene-host" className="fixed inset-0 overflow-hidden" aria-hidden />;
}
