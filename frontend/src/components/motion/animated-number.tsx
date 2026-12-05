"use client";

import { useCountUp } from "@/hooks/use-count-up";

/**
 * Число со счётчиком в заданном формате. Цифры табличные, поэтому ширина не
 * прыгает; скринридер получает итоговое значение сразу.
 */
export function AnimatedNumber({
  value,
  format,
  duration,
}: {
  value: number;
  format: (v: number) => string;
  duration?: number;
}) {
  const shown = useCountUp(value, duration);
  return (
    <>
      <span aria-hidden className="tabular-nums">
        {format(shown)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}
