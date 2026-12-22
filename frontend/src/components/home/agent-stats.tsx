"use client";

import { useTranslations } from "next-intl";
import { ActivityChart } from "@/components/dashboard/activity-chart";
import { GettingStarted } from "@/components/dashboard/getting-started";
import { Outcomes, Quality } from "@/components/dashboard/outcomes";
import { StatCards } from "@/components/dashboard/stat-cards";
import { ValidationSummary } from "@/components/dashboard/validation-summary";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { useStats } from "@/lib/queries";

/** Работа агента по всей команде — для администратора БД. */
export function AgentStats({ days }: { days: number }) {
  const t = useTranslations("home");
  const stats = useStats(days, "team");
  // вдвое больше дней: первая половина — предыдущий период для сравнения
  const twice = useStats(days * 2, "team");
  const previous = twice.data?.activity.slice(0, days);
  const current = twice.data?.activity.slice(days);

  return (
    <div className="flex flex-col gap-3">
      {stats.isError && (
        <Alert variant="destructive">
          <AlertTitle>{t("loadFailed")}</AlertTitle>
          <AlertDescription>{stats.error.message}</AlertDescription>
        </Alert>
      )}
      {stats.data?.questions === 0 && <GettingStarted />}
      <StatCards stats={stats.data} previous={previous} days={days} />
      <div className="grid gap-3 xl:grid-cols-2">
        <ActivityChart current={current} previous={previous} />
        {stats.data ? (
          <ValidationSummary stats={stats.data} />
        ) : (
          <Skeleton className="h-96 rounded-2xl" />
        )}
      </div>
      {stats.data && (
        <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
          <Outcomes stats={stats.data} />
          <Quality stats={stats.data} />
        </div>
      )}
    </div>
  );
}
