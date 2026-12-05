import type { Stats } from "@/lib/api/types";
import { formatDuration, formatNumber, percent } from "@/lib/format";

/** Чем закончились ходы агента: одна полоса долей и подписи под ней. */
export function Outcomes({ stats }: { stats: Stats }) {
  const parts = [
    { label: "Ответы с данными", value: stats.answered, color: "bg-brand" },
    { label: "Уточнения", value: stats.clarifications, color: "bg-chart-4" },
    { label: "Отказы", value: stats.refused, color: "bg-chart-8" },
  ];
  const total = parts.reduce((t, p) => t + p.value, 0);
  return (
    <section
      aria-labelledby="outcomes-title"
      className="rounded-2xl bg-card p-5"
    >
      <h2 id="outcomes-title" className="text-[15px] text-muted-foreground">
        Исходы ответов
      </h2>
      <div className="mt-5 flex h-2 gap-1" aria-hidden>
        {total ? (
          parts
            .filter((p) => p.value)
            .map((p) => (
              <span
                key={p.label}
                className={`rounded-full ${p.color}`}
                style={{ flexGrow: p.value }}
              />
            ))
        ) : (
          <span className="flex-1 rounded-full bg-muted" />
        )}
      </div>
      <dl className="mt-4 grid gap-2 sm:grid-cols-3">
        {parts.map((p) => (
          <div
            key={p.label}
            className="flex items-center justify-between gap-3 text-[13px] sm:block"
          >
            <dt className="flex items-center gap-2 text-muted-foreground">
              <span
                aria-hidden
                className={`size-1.5 rounded-full ${p.color}`}
              />
              {p.label}
            </dt>
            <dd className="tabular-nums sm:mt-1">
              {formatNumber(p.value)}
              {total > 0 && (
                <span className="ml-1 text-muted-foreground">
                  · {percent(p.value, total)}%
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Отзывы пользователей и скорость выполнения запросов. */
export function Quality({ stats }: { stats: Stats }) {
  const votes = stats.feedback_up + stats.feedback_down;
  return (
    <section
      aria-labelledby="quality-title"
      className="rounded-2xl bg-card p-5"
    >
      <h2 id="quality-title" className="text-[15px] text-muted-foreground">
        Качество ответов
      </h2>
      <dl className="mt-4 flex flex-col text-[13px]">
        {(
          [
            [
              "Полезные ответы",
              votes ? `${percent(stats.feedback_up, votes)}%` : "—",
            ],
            ["Отзывов", formatNumber(votes)],
            [
              "Среднее время запроса",
              stats.avg_duration_ms === null
                ? "—"
                : formatDuration(stats.avg_duration_ms),
            ],
            [
              "Готовых источников",
              `${stats.datasources_ready} из ${stats.datasources}`,
            ],
          ] as const
        ).map(([label, value]) => (
          <div
            key={label}
            className="flex justify-between gap-3 border-t border-dashed py-2.5 first:border-t-0"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
