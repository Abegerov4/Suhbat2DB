"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { DUR, easeOutExpo } from "@/lib/motion-tokens";

/**
 * Число «добегает» до value: при первом показе от 0, при изменении — от
 * прежнего значения. При «уменьшить движение» сразу показывает итог.
 */
export function useCountUp(
  value: number,
  duration: number = DUR.count,
): number {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  const from = useRef(reduced ? value : 0);

  useEffect(() => {
    if (reduced) {
      from.current = value;
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    const start = performance.now();
    const origin = from.current;
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - start) / (duration * 1000));
      const current = origin + (value - origin) * easeOutExpo(t);
      from.current = current;
      setShown(current);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduced]);

  // целое число (заказы, клиенты) не показывает дробных шагов по пути
  return Number.isInteger(value) ? Math.round(shown) : shown;
}
