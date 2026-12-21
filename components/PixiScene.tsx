"use client";

import { useEffect, useRef } from "react";
import type { SceneController } from "@/lib/scene/scene";

/**
 * Mounts the PixiJS scene once and keeps it for the whole session.
 * Game state changes never remount this component (it is rendered outside
 * any conditional UI in <Game />).
 */
export default function PixiScene({ onReady }: { onReady: (c: SceneController) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let controller: SceneController | null = null;

    // Dynamic import keeps pixi.js out of the server render.
    import("@/lib/scene/scene").then(async ({ createScene }) => {
      const c = await createScene(host);
      if (cancelled) {
        c.destroy();
        return;
      }
      controller = c;
      onReadyRef.current(c);
    });

    return () => {
      cancelled = true;
      controller?.destroy();
    };
  }, []);

  return <div ref={hostRef} className="fixed inset-0 -z-0 overflow-hidden" aria-hidden />;
}
