"use client";

import { useTranslations } from "next-intl";
import {
  BarChart3,
  Check,
  Code2,
  Copy,
  Download,
  RefreshCw,
  ShieldCheck,
  Table2,
  Wrench,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AgentTrace } from "@/components/chat/agent-progress";
import { ACTION, FeedbackButtons } from "@/components/chat/feedback-buttons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDuration } from "@/lib/format";
import { toCsv, toTsv } from "@/lib/chart";
import { lastAttempt, type Turn } from "@/lib/turn";

import { ChartView } from "./chart-view";
import { isSingleRow, ResultTiles } from "./result-tiles";
import { SqlPanel } from "./sql-panel";
import { Spreadsheet } from "./spreadsheet";
import { ValidationReport } from "./validation-report";

type Tab = "chart" | "table" | "sql" | "validation";

const hasPlot = (turn: Turn) =>
  Boolean(turn.result && turn.chart && turn.chart.type !== "none");

function defaultTab(turn: Turn): Tab {
  if (turn.result) return "table";
  if (turn.attempts.length) return "validation";
  return "sql";
}

/**
 * Аналитическая панель: подробности выбранного ответа — график, таблица,
 * SQL с историей самокоррекции и отчёт пяти уровней проверки.
 */
type PanelProps = {
  turn: Turn;
  question?: string;
  onClose?: () => void;
  onRegenerate?: () => void;
};

export function AnalysisPanel({
  turn,
  ...rest
}: Omit<PanelProps, "turn"> & { turn: Turn | null }) {
  const t = useTranslations("analysis");
  if (!turn) {
    return (
      <Empty className="h-full">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BarChart3 aria-hidden />
          </EmptyMedia>
          <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
          <EmptyDescription>{t("emptyText")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  // key: при выборе другого ответа вкладка выбирается заново
  return <PanelBody key={turn.key} turn={turn} {...rest} />;
}

function PanelBody({ turn, question, onClose, onRegenerate }: PanelProps) {
  const t = useTranslations("analysis");
  const tc = useTranslations("common");
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<Tab | null>(null);
  const active = tab ?? defaultTab(turn);
  const attempt = lastAttempt(turn);
  const streaming = turn.phase === "streaming";
  const hasChart = hasPlot(turn);
  const single = !hasChart && isSingleRow(turn.result);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3 sm:px-5">
        {onClose && (
          <Button
            variant="ghost"
            size="icon-sm"
            className={ACTION}
            onClick={onClose}
            aria-label={t("close")}
          >
            <X aria-hidden />
          </Button>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">
            {turn.chart?.title || question || t("result")}
          </h2>
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {turn.result && (
              <>
                <span>{tc("rows", { count: turn.result.row_count })}</span>
                <span aria-hidden>·</span>
                <span>{formatDuration(turn.result.duration_ms)}</span>
              </>
            )}
            {turn.attempts.length > 1 && (
              <Badge variant="secondary" className="gap-1">
                <Wrench className="size-3" aria-hidden />
                {t("selfCorrection", { count: turn.attempts.length })}
              </Badge>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-1">
          {turn.result && (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                className={ACTION}
                aria-label={t("copyTable")}
                onClick={() => {
                  navigator.clipboard
                    .writeText(toTsv(turn.result!))
                    .then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    })
                    .catch(() => toast.error(t("copyFailed")));
                }}
              >
                {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className={ACTION}
                aria-label={t("csv")}
                onClick={() => downloadCsv(turn)}
              >
                <Download aria-hidden />
              </Button>
            </>
          )}
          {turn.id && turn.phase === "done" && (
            <FeedbackButtons messageId={turn.id} />
          )}
          {onRegenerate && turn.phase === "done" && (
            <Button
              variant="ghost"
              size="icon-sm"
              className={ACTION}
              aria-label={t("regenerate")}
              onClick={onRegenerate}
            >
              <RefreshCw aria-hidden />
            </Button>
          )}
        </div>
      </div>

      {/* шаги известны у ходов этой вкладки; у истории из БД их нет */}
      {turn.steps.length > 0 && (
        <div className="border-b px-4 py-3 sm:px-6">
          <AgentTrace steps={turn.steps} defaultOpen={false} />
        </div>
      )}

      <Tabs
        value={active}
        onValueChange={(v) => setTab(v as Tab)}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <div className="overflow-x-auto px-4 pt-3 sm:px-6">
          <TabsList>
            <TabsTrigger value="table" disabled={!turn.result}>
              <Table2 aria-hidden />
              {t("tabs.table")}
            </TabsTrigger>
            <TabsTrigger value="chart" disabled={!hasChart && !single}>
              <BarChart3 aria-hidden />
              {single ? t("tabs.total") : t("tabs.chart")}
            </TabsTrigger>
            <TabsTrigger value="sql" disabled={!attempt}>
              <Code2 aria-hidden />
              SQL
            </TabsTrigger>
            <TabsTrigger value="validation" disabled={!attempt}>
              <ShieldCheck aria-hidden />
              {t("tabs.check")}
            </TabsTrigger>
          </TabsList>
        </div>
        <ScrollArea className="min-h-0 flex-1">
          <div className="px-4 py-4 sm:px-6">
            <TabsContent value="chart">
              {hasChart && (
                <figure className="flex flex-col gap-2">
                  {turn.chart!.title && (
                    <figcaption className="text-sm font-medium">
                      {turn.chart!.title}
                    </figcaption>
                  )}
                  <ChartView result={turn.result!} spec={turn.chart!} />
                </figure>
              )}
              {single && <ResultTiles result={turn.result!} />}
            </TabsContent>
            <TabsContent value="table">
              {turn.result && <Spreadsheet result={turn.result} />}
            </TabsContent>
            <TabsContent value="sql">
              <SqlPanel attempts={turn.attempts} />
            </TabsContent>
            <TabsContent value="validation">
              {attempt && (
                <ValidationReport levels={attempt.levels} pending={streaming} />
              )}
            </TabsContent>
          </div>
        </ScrollArea>
      </Tabs>
    </div>
  );
}

function downloadCsv(turn: Turn) {
  const blob = new Blob([toCsv(turn.result!)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), {
    href: url,
    download: "suhbat2db.csv",
  }).click();
  URL.revokeObjectURL(url);
}
