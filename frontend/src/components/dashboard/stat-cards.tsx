import { ArrowDown, ArrowUp } from "lucide-react";

import { AnimatedNumber } from "@/components/motion/animated-number";
import { Skeleton } from "@/components/ui/skeleton";
import type { DailyActivity, Stats } from "@/lib/api/types";
import { formatNumber, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

type Metric = "questions" | "answered" | "clarifications";

type Stat = {
  label: string;
  value: number;
  hint: string;
  /** с чем сравнивать: сумма за предыдущий период той же длины */
  metric?: Metric;
};

function toStats(s: Stats): Stat[] {
  const turns = s.answered + s.clarifications + s.refused;
  const queries = s.queries_ok + s.queries_blocked + s.queries_failed;
  return [
    {
      label: "Вопросов задано",
      value: s.questions,
      hint: `в ${s.sessions} ${plural(s.sessions, ["диалоге", "диалогах", "диалогах"])}`,
      metric: "questions",
    },
    {
      label: "Ответов с данными",
      value: s.answered,
      hint: `${percent(s.answered, turns)}% ходов агента`,
      metric: "answered",
    },
    {
      label: "Уточнений",
      value: s.clarifications,
      hint: "агент переспросил неоднозначный вопрос",
      metric: "clarifications",
    },
    {
      label: "SQL заблокировано",
      value: s.queries_blocked,
      hint: `из ${formatNumber(queries)} проверенных запросов`,
    },
  ];
}

export function Delta({ value }: { value: number | null }) {
  if (value === null) return null;
  const up = value >= 0;
  return (
    <span
      className={cn(
        "rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums",
        up
          ? "bg-status-good/12 text-status-good"
          : "bg-status-critical/12 text-status-critical",
      )}
    >
      {up ? "+" : "−"}
      {Math.abs(value)}%
    </span>
  );
}

/** Изменение к предыдущему периоду той же длины; null, если сравнивать не с чем. */
export function change(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function StatCards({
  stats,
  previous,
  days,
}: {
  stats?: Stats;
  previous?: DailyActivity[];
  days: number;
}) {
  if (!stats) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {toStats(stats).map((stat) => {
        const before =
          stat.metric && previous
            ? previous.reduce((t, d) => t + d[stat.metric!], 0)
            : 0;
        const delta = stat.metric ? change(stat.value, before) : null;
        return (
          <section
            key={stat.label}
            aria-label={stat.label}
            className="rounded-2xl bg-card p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[15px] text-muted-foreground">
                {stat.label}
              </h2>
              <Delta value={delta} />
            </div>
            <p className="mt-4 flex items-center gap-2">
              <span className="font-mono text-[28px] leading-none font-medium tabular-nums">
                <AnimatedNumber value={stat.value} format={formatNumber} />
              </span>
              {delta !== null && (
                <span
                  aria-hidden
                  className={cn(
                    "flex size-4 items-center justify-center rounded-full",
                    delta >= 0
                      ? "bg-status-good/12 text-status-good"
                      : "bg-status-critical/12 text-status-critical",
                  )}
                >
                  {delta >= 0 ? (
                    <ArrowUp className="size-2.5" />
                  ) : (
                    <ArrowDown className="size-2.5" />
                  )}
                </span>
              )}
            </p>
            <p className="mt-4 text-[13px]">
              {delta !== null
                ? `${delta >= 0 ? "Больше" : "Меньше"} на ${Math.abs(delta)}% за ${days} ${plural(days, ["день", "дня", "дней"])}`
                : stat.hint}
            </p>
          </section>
        );
      })}
    </div>
  );
}
