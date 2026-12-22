"use client";

import { useTranslations } from "next-intl";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import type { DailyActivity } from "@/lib/api/types";
import { formatDay, formatNumber } from "@/lib/format";

import { change, Delta } from "./stat-cards";

const sum = (days: DailyActivity[], key: "questions" | "answered") =>
  days.reduce((total, d) => total + d[key], 0);

function ActivityTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { payload?: DailyActivity }[];
  label?: string;
}) {
  const t = useTranslations("activity");
  const day = payload?.[0]?.payload;
  if (!active || !day) return null;
  return (
    <div className="min-w-40 rounded-xl bg-popover p-3 text-xs shadow-[0_8px_24px_rgb(0_0_0/8%)] ring-1 ring-border">
      <p className="mb-1 text-muted-foreground">{label}</p>
      <p className="font-medium tabular-nums">
        {t("questionsCount", { count: day.questions })}
      </p>
      <p className="text-muted-foreground tabular-nums">
        {t("answeredCount", { count: day.answered })}
      </p>
    </div>
  );
}

type Translate = ReturnType<typeof useTranslations<"activity">>;

/** «Вопросов больше на 12%»: направление и величина изменения к прошлому периоду. */
function verb(
  t: Translate,
  delta: number | null,
  what: "questions" | "answered",
) {
  const mode =
    delta === null
      ? "none"
      : delta === 0
        ? "same"
        : delta > 0
          ? "more"
          : "less";
  return t(`change.${what}.${mode}`, { value: Math.abs(delta ?? 0) });
}

/** Вопросы и ответы с данными по дням, как график «продажи и возвраты». */
export function ActivityChart({
  current,
  previous,
}: {
  current?: DailyActivity[];
  previous?: DailyActivity[];
}) {
  const t = useTranslations("activity");
  if (!current || !previous) return <Skeleton className="h-96 rounded-2xl" />;
  const config = {
    questions: { label: t("questions"), color: "var(--brand)" },
    answered: { label: t("answered"), color: "var(--muted-foreground)" },
  } satisfies ChartConfig;
  const questions = sum(current, "questions");
  const answered = sum(current, "answered");
  const dq = change(questions, sum(previous, "questions"));
  const da = change(answered, sum(previous, "answered"));

  return (
    <section
      aria-labelledby="activity-title"
      className="rounded-2xl bg-card p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="activity-title" className="text-[15px] text-muted-foreground">
            {t("title")}
          </h2>
          <p className="mt-4 text-[13px]">
            {dq === null && da === null
              ? t("noActivity", { count: current.length })
              : `${verb(t, dq, "questions")}, ${verb(t, da, "answered")}`}
          </p>
        </div>
        <dl className="flex gap-8">
          {(
            [
              [t("questions"), questions, dq, "bg-brand"],
              [t("answered"), answered, da, "bg-muted-foreground"],
            ] as const
          ).map(([label, value, delta, dot]) => (
            <div key={label} className="flex flex-col-reverse">
              <dd className="mt-1 flex items-center gap-2">
                <span className="font-mono text-[32px] leading-none font-medium tabular-nums">
                  {formatNumber(value)}
                </span>
                <Delta value={delta} />
              </dd>
              <dt className="flex items-center gap-1.5 text-xs">
                <span aria-hidden className={`size-1.5 rounded-full ${dot}`} />
                {label}
              </dt>
            </div>
          ))}
        </dl>
      </div>

      <ChartContainer config={config} className="mt-4 aspect-auto h-64 w-full">
        <AreaChart
          data={current.map((d) => ({ ...d, label: formatDay(d.date) }))}
          margin={{ left: 4, right: 8, top: 8 }}
          accessibilityLayer
        >
          <defs>
            <linearGradient id="fill-questions" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.12} />
              <stop offset="100%" stopColor="var(--brand)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="4 4" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            minTickGap={24}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={32}
            allowDecimals={false}
          />
          <ChartTooltip
            cursor={{ stroke: "var(--border)" }}
            content={<ActivityTooltip />}
          />
          <Area
            dataKey="answered"
            type="monotone"
            fill="transparent"
            stroke="var(--color-answered)"
            strokeOpacity={0.5}
            strokeWidth={1.5}
            dot={false}
            animationDuration={1000}
            animationEasing="ease-out"
          />
          <Area
            dataKey="questions"
            type="monotone"
            fill="url(#fill-questions)"
            stroke="var(--color-questions)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }}
            animationDuration={1000}
            animationEasing="ease-out"
          />
        </AreaChart>
      </ChartContainer>
    </section>
  );
}
