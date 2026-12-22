"use client";

import { useTranslations } from "next-intl";
import { Calendar, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  DatasourcePicker,
  useChosenDatasource,
} from "@/components/datasources/datasource-picker";
import { SiteHeader } from "@/components/layout/site-header";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme } from "next-themes";

import { useInsights, useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";

import { AgentStats } from "./agent-stats";
import { DbOverview } from "./db-overview";
import { SalesOverview } from "./sales-overview";

const PERIODS = [7, 14, 30] as const;
const SALES_PERIODS = [30, 90, 180] as const;
type Tab = "sales" | "db" | "agent";

const TABS: Tab[] = ["sales", "db", "agent"];

/**
 * Главная: вся команда видит продажи из самих данных. Устройство базы и работа
 * агента — отдельные вкладки только для администратора БД.
 */
export function HomePage() {
  const t = useTranslations("home");
  const me = useMe();
  const isAdmin = me.data?.role === "admin";
  const { resolvedTheme } = useTheme();
  const [tab, setTab] = useState<Tab>("sales");
  const [days, setDays] = useState(14);
  const [salesDays, setSalesDays] = useState(90);
  const { all, datasource, loaded, choose } = useChosenDatasource();
  const insights = useInsights(
    datasource?.id ?? "",
    salesDays,
    datasource?.status === "ready",
  );
  // схема не похожа на продажи — вместо них показывается обзор базы
  const noSales = insights.data?.supported === false || insights.isError;
  const active = isAdmin ? tab : "sales";

  if (loaded && all.length === 0)
    return (
      <>
        <SiteHeader title={t("title")} />
        <div className="mx-auto mt-[7vh] flex max-w-sm flex-col items-start gap-2 rounded-2xl bg-card p-5">
          <h2 className="text-lg font-semibold">{t("firstDb")}</h2>
          <p className="mb-2 text-[13px] text-muted-foreground">
            {t("firstDbText")}
          </p>
          <Button asChild>
            <Link href="/datasources">{t("connect")}</Link>
          </Button>
        </div>
      </>
    );

  return (
    <>
      <SiteHeader
        title={t("title")}
        description={
          active === "agent"
            ? t("descriptions.agent")
            : active === "db" || noSales
              ? t("descriptions.db")
              : t("descriptions.sales")
        }
      >
        {active === "sales" && !noSales && (
          <PeriodPicker
            days={salesDays}
            onChange={setSalesDays}
            periods={SALES_PERIODS}
          />
        )}
        {active === "agent" ? (
          <PeriodPicker days={days} onChange={setDays} periods={PERIODS} />
        ) : (
          <DatasourcePicker
            all={all}
            datasource={datasource}
            onChoose={choose}
          />
        )}
      </SiteHeader>

      {isAdmin && (
        <div
          role="tablist"
          aria-label={t("tabsLabel")}
          className="mb-4 inline-flex rounded-full bg-card p-1"
        >
          {TABS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active === key}
              onClick={() => setTab(key)}
              className={cn(
                "h-8 rounded-full px-4 text-[13px] font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active === key && "bg-primary text-primary-foreground",
              )}
            >
              {t(`tabs.${key}`)}
            </button>
          ))}
        </div>
      )}

      {/* ключ перезапускает анимации появления при смене периода, базы и темы */}
      {active === "agent" ? (
        <AgentStats key={`agent-${days}-${resolvedTheme}`} days={days} />
      ) : active === "db" || noSales ? (
        <DbOverview
          key={`db-${datasource?.id}-${resolvedTheme}`}
          datasource={datasource}
        />
      ) : (
        <SalesOverview
          key={`sales-${datasource?.id}-${salesDays}-${resolvedTheme}-${Boolean(insights.data)}`}
          data={insights.data}
        />
      )}
    </>
  );
}

function PeriodPicker({
  days,
  onChange,
  periods,
}: {
  days: number;
  onChange: (days: number) => void;
  periods: readonly number[];
}) {
  const t = useTranslations("home");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="group inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={t("periodLabel", { count: days })}
      >
        <Calendar className="size-4" strokeWidth={1.5} aria-hidden />
        {t("period", { count: days })}
        <ChevronDown
          className="size-4 transition-transform group-data-[state=open]:rotate-180"
          strokeWidth={1.5}
          aria-hidden
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={String(days)}
          onValueChange={(v) => onChange(Number(v))}
        >
          {periods.map((p) => (
            <DropdownMenuRadioItem key={p} value={String(p)}>
              {t("period", { count: p })}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
