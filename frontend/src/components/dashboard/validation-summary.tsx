"use client";

import { useTranslations } from "next-intl";
import { motion } from "motion/react";
import type { LevelName, Stats } from "@/lib/api/types";
import { formatNumber, percent } from "@/lib/format";
import { DUR, EASE_OUT, STAGGER } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";

/**
 * Путь запроса через пять уровней валидатора, как воронка продаж: сколько SQL
 * дошло до каждого уровня и сколько выполнено.
 */
export function ValidationSummary({ stats }: { stats: Stats }) {
  const t = useTranslations("validation");
  const total = stats.queries_ok + stats.queries_blocked + stats.queries_failed;
  // до уровня k доходят все запросы, кроме остановленных на уровнях раньше него
  const stages = [
    { label: t("generated"), count: total },
    ...stats.blocked_by_level.map((b, i) => ({
      label: t.has(`levels.${b.name}`)
        ? t(`levels.${b.name as LevelName}`)
        : b.name,
      count:
        total -
        stats.blocked_by_level.slice(0, i + 1).reduce((t, x) => t + x.count, 0),
    })),
  ];
  // последний уровень — выполнение: прошедшие его запросы и есть выполненные
  const passed = total ? percent(stats.queries_ok, total) : 0;

  return (
    <section
      aria-labelledby="validation-title"
      className="rounded-2xl bg-card p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2
            id="validation-title"
            className="text-[15px] text-muted-foreground"
          >
            Путь запроса
          </h2>
          <p className="mt-4 text-[13px]">
            Пять уровней проверки SQL до выполнения в базе
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs">Выполнено</p>
          <p className="mt-1 font-mono text-[32px] leading-none font-medium tabular-nums">
            {passed}%
          </p>
        </div>
      </div>

      <ol className="mt-6 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-6">
        {stages.map((s, i) => {
          const share = total ? s.count / total : 0;
          return (
            <li key={s.label} className="flex min-w-0 flex-col">
              <span className="text-xs font-medium tabular-nums">
                {total ? `${percent(s.count, total)}%` : "—"}
              </span>
              <span aria-hidden className="mt-2 flex h-28 items-end">
                {/* столбики растут снизу вверх слева направо, акцент — у выполненных */}
                <motion.span
                  className={cn(
                    "w-full max-w-10 origin-bottom rounded-t-md rounded-b-sm",
                    i === stages.length - 1 ? "bg-brand" : "bg-chart-muted",
                  )}
                  style={{ height: `${Math.max(4, share * 100)}%` }}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{
                    duration: DUR.page,
                    ease: EASE_OUT,
                    delay: i * STAGGER.bars * 4,
                  }}
                />
              </span>
              <span className="mt-2 truncate text-xs text-muted-foreground">
                {s.label}
              </span>
              <span className="text-[13px] tabular-nums">
                {formatNumber(s.count)}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
