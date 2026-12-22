"use client";

import { useTranslations } from "next-intl";
import {
  BarChart3,
  ChartLine,
  ChartPie,
  ChartScatter,
  PanelRight,
  Table2,
} from "lucide-react";

import { motion } from "motion/react";

import { ValidationBadges } from "@/components/analysis/validation-report";
import type { ClarificationAnswer } from "@/lib/api/types";
import { Markdown } from "@/lib/markdown";
import { DUR, EASE_OUT } from "@/lib/motion-tokens";
import { hasAnalysis, lastAttempt, type Turn } from "@/lib/turn";
import { cn } from "@/lib/utils";

import { AgentThinking } from "./agent-progress";
import { ClarificationCard } from "./clarification-card";
import { ErrorCard } from "./error-card";
import { AnswerActions } from "./answer-actions";

const CHART_ICON = {
  bar: BarChart3,
  line: ChartLine,
  pie: ChartPie,
  scatter: ChartScatter,
  none: Table2,
};

/** Ход ассистента в ленте чата: текст, уточнение или отказ и ссылка на панель анализа. */
export function AnswerCard({
  turn,
  selected,
  onSelect,
  onClarify,
  onRetry,
  onRegenerate,
}: {
  turn: Turn;
  selected: boolean;
  onSelect?: () => void;
  onClarify: (answers: ClarificationAnswer[], summary: string) => void;
  onRetry?: () => void;
  onRegenerate?: () => void;
}) {
  const t = useTranslations("answer");
  const tc = useTranslations("common");
  const streaming = turn.phase === "streaming";
  const attempt = lastAttempt(turn);
  const Icon = CHART_ICON[turn.chart?.type ?? "none"];

  return (
    <div className="flex flex-col gap-3">
      {streaming && !turn.answer && !turn.clarification && !turn.error && (
        <AgentThinking steps={turn.steps} />
      )}

      {turn.answer && (
        // только жирный и списки: ссылки, картинки и HTML не рендерятся (ai_security §8)
        <motion.div
          className="flex flex-col gap-2 text-sm leading-relaxed"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: DUR.micro, ease: EASE_OUT }}
        >
          <Markdown text={turn.answer} />
          {streaming && (
            <span className="inline-block h-4 w-1.5 animate-pulse bg-foreground/60" />
          )}
        </motion.div>
      )}

      {turn.clarification && (
        <ClarificationCard
          request={turn.clarification}
          active={turn.awaitingClarification && !streaming}
          onSubmit={onClarify}
        />
      )}

      {turn.error && <ErrorCard error={turn.error} onRetry={onRetry} />}

      {hasAnalysis(turn) && onSelect && (
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          className={cn(
            "flex w-full max-w-sm items-center gap-3 rounded-xl bg-card px-3 py-2 text-left text-sm ring-1 ring-border transition-colors outline-none hover:ring-muted-foreground focus-visible:ring-2 focus-visible:ring-ring",
            selected && "ring-2 ring-brand hover:ring-brand",
          )}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
            <Icon className="size-4 text-muted-foreground" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs text-muted-foreground">
              {t("openTable")}
            </span>
            <span className="block truncate font-medium">
              {turn.result
                ? tc("rows", { count: turn.result.row_count })
                : streaming
                  ? t("checkingSql")
                  : t("sqlNotRun")}
            </span>
            {attempt && <ValidationBadges levels={attempt.levels} />}
          </span>
          <PanelRight
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden
          />
          <span className="sr-only">{t("openInPanel")}</span>
        </button>
      )}

      {turn.phase === "done" && turn.id && !turn.clarification && (
        <AnswerActions
          text={turn.answer}
          messageId={turn.id}
          onRegenerate={onRegenerate}
        />
      )}
    </div>
  );
}
