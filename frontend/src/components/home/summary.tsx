"use client";

import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";

import { useCountUp } from "@/hooks/use-count-up";
import { BADGE_DELAY, DUR, EASE_OUT, STAGGER } from "@/lib/motion-tokens";

import { formatOneDecimal } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Цвета сегментов категориальной полосы: по порядку палитры графиков. */
export const SEGMENT = [
  "bg-chart-1",
  "bg-chart-3",
  "bg-chart-7",
  "bg-chart-2",
  "bg-chart-4",
  "bg-chart-5",
];

/** Сводная карточка: несколько показателей с тонкими разделителями. */
export function Summary({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="grid gap-px overflow-hidden rounded-2xl bg-border sm:grid-cols-2 xl:grid-cols-4"
    >
      {children}
    </section>
  );
}

type Tone = "brand" | "good" | "bad";

const TONE: Record<Tone, string> = {
  brand: "bg-brand/10 text-brand-text",
  good: "bg-status-good/12 text-status-good",
  bad: "bg-status-critical/12 text-status-critical",
};

/** Изменение к прошлому периоду: тон бейджа по знаку, null — сравнивать не с чем. */
export function delta(current: number, previous: number) {
  if (!previous) return null;
  const pct = ((current - previous) / previous) * 100;
  return {
    tone: (pct >= 0 ? "good" : "bad") as Tone,
    icon: pct >= 0 ? ArrowUpRight : ArrowDownRight,
    text: `${pct >= 0 ? "+" : "−"}${formatOneDecimal(Math.abs(pct))}%`,
  };
}

export function Stat({
  label,
  period,
  value,
  format,
  badge,
  note,
}: {
  label: string;
  period: string;
  /** число «добегает» до значения в заданном формате */
  value: number;
  format: (v: number) => string;
  badge?: { icon: LucideIcon; text: string; tone?: Tone } | null;
  /** выделенная часть, пояснение, моноширинное имя и тон выделенной части */
  note: [string, string, boolean?, Tone?];
}) {
  const shown = useCountUp(value);
  const text = format(shown);
  // «422,5 тыс.»: крупно только цифры, единица — мельче
  const [, figure, unit] = text.match(/^(.*?\d)(?:\s+(\D+))?$/) ?? [null, text];
  return (
    <div className="flex flex-col bg-card p-5">
      <h2 className="text-[15px] font-semibold">{label}</h2>
      <p className="text-[13px] text-muted-foreground">{period}</p>
      <p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="sr-only">{format(value)}</span>
        <span
          aria-hidden
          className="text-[34px] leading-none font-semibold tracking-[-0.02em] tabular-nums"
        >
          {figure}
          {unit && (
            <span className="ml-1 text-lg font-medium text-muted-foreground">
              {unit}
            </span>
          )}
        </span>
        {badge && (
          <motion.span
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{
              duration: DUR.enter,
              ease: EASE_OUT,
              delay: BADGE_DELAY,
            }}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
              TONE[badge.tone ?? "brand"],
            )}
          >
            <badge.icon className="size-3.5" strokeWidth={1.75} aria-hidden />
            {badge.text}
          </motion.span>
        )}
      </p>
      <p className="mt-3 text-[13px] text-muted-foreground">
        <span
          className={cn(
            "font-medium text-foreground tabular-nums",
            note[2] && "font-mono text-xs",
            note[3] === "good" && "text-status-good",
            note[3] === "bad" && "text-status-critical",
          )}
        >
          {note[0]}
        </span>{" "}
        {note[1]}
      </p>
    </div>
  );
}

/** Одна полоса из цветных сегментов и легенда с долями. */
export function CategoryBar({
  items,
  total,
  format,
  label,
  narrow = false,
}: {
  items: { name: string; value: number; color: string; mono?: boolean }[];
  total: number;
  format: (v: number) => string;
  label: string;
  /** узкая карточка: легенда в одну колонку */
  narrow?: boolean;
}) {
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);
  return (
    <>
      <div
        className="flex h-12 gap-1"
        role="img"
        aria-label={`${label}: ${items.map((i) => `${i.name} ${pct(i.value)}%`).join(", ")}`}
      >
        {/* сегменты растут слева направо один за другим */}
        {items.map((i, n) => (
          <motion.span
            key={i.name}
            title={`${i.name}: ${format(i.value)}`}
            className={cn("min-w-1.5 origin-left rounded-lg", i.color)}
            style={{ flexGrow: i.value }}
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={{
              duration: DUR.enter,
              ease: EASE_OUT,
              delay: n * STAGGER.segments,
            }}
          />
        ))}
      </div>
      <ul
        className={cn(
          "mt-5 grid gap-x-6 gap-y-2 border-t pt-4 text-[13px]",
          !narrow && "sm:grid-cols-2",
        )}
      >
        {items.map((i) => (
          <li key={i.name} className="flex items-center gap-2">
            <span
              aria-hidden
              className={cn("size-2 shrink-0 rounded-full", i.color)}
            />
            <span
              className={cn(
                "min-w-0 flex-1 truncate",
                i.mono && "font-mono text-xs",
              )}
            >
              {i.name}
            </span>
            <span className="tabular-nums">{format(i.value)}</span>
            <span className="w-10 text-right text-muted-foreground tabular-nums">
              {pct(i.value)}%
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
