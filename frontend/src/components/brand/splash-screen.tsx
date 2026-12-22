"use client";

import { useEffect, useState } from "react";

import { BrandLoader } from "./brand-loader";

/** Логотип успевает собраться целиком (≈42 % цикла 4.4 s), затем заставка уходит. */
const MIN_VISIBLE_MS = 1900;
const FADE_MS = 300;

/**
 * Заставка при полной загрузке или перезагрузке страницы. Рендерится на сервере,
 * поэтому видна сразу, ещё до JS. Живёт в корневом layout и при переходах
 * между страницами не перемонтируется, то есть показывается только один раз.
 */
export function SplashScreen() {
  const [phase, setPhase] = useState<"shown" | "leaving" | "gone">("shown");

  useEffect(() => {
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const elapsed = performance.now();
    const wait = reduce ? 0 : Math.max(0, MIN_VISIBLE_MS - elapsed);
    const t1 = window.setTimeout(() => setPhase("leaving"), wait);
    const t2 = window.setTimeout(() => setPhase("gone"), wait + FADE_MS);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (phase === "gone") return null;
  return (
    <div
      aria-hidden={phase === "leaving"}
      className="fixed inset-0 z-[100] grid place-items-center bg-background transition-opacity ease-out"
      style={{
        opacity: phase === "leaving" ? 0 : 1,
        transitionDuration: `${FADE_MS}ms`,
      }}
    >
      <BrandLoader label="" clipId="s2-clip-splash" />
    </div>
  );
}
