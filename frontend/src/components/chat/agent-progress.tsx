"use client";

import { useTranslations } from "next-intl";
import {
  Ban,
  ChartColumn,
  Code,
  Database,
  MessageCircleQuestion,
  Search,
  ShieldCheck,
  Sparkles,
  SplitSquareHorizontal,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtSearchResult,
  ChainOfThoughtSearchResults,
  ChainOfThoughtStep,
} from "@/components/ai-elements/chain-of-thought";
import type { NodeName } from "@/lib/api/types";
import type { StepState } from "@/lib/turn";

const NODE_ICONS: Record<NodeName, LucideIcon> = {
  guard_input: ShieldCheck,
  schema_linking: Search,
  detect_ambiguity: SplitSquareHorizontal,
  clarify: MessageCircleQuestion,
  generate_sql: Code,
  validate_sql: ShieldCheck,
  self_correct: Wrench,
  execute: Database,
  explain_and_visualize: ChartColumn,
  refuse: Ban,
};

const TABLES_PREFIX = "Таблицы: ";

/** Короткие статусы для ленты: подробный ход работы — в панели анализа. */
/** Крупный этап для строки «Думаю»: шаги графа сгруппированы по смыслу. */
const PHASE: Record<NodeName, "search" | "clarify" | "check" | "answer"> = {
  guard_input: "search",
  schema_linking: "search",
  detect_ambiguity: "search",
  clarify: "clarify",
  generate_sql: "check",
  validate_sql: "check",
  self_correct: "check",
  execute: "answer",
  explain_and_visualize: "answer",
  refuse: "answer",
};

/** «Думаю» в ленте чата, пока ответ не начал приходить; ниже — текущий этап. */
export function AgentThinking({ steps }: { steps: StepState[] }) {
  const t = useTranslations("agent");
  const current = steps.at(-1);
  return (
    <p
      role="status"
      className="inline-flex w-fit items-center gap-2 text-[13px]"
    >
      <span className="flex size-6 items-center justify-center rounded-md ring-1 ring-border">
        <Sparkles className="size-3.5" strokeWidth={1.5} aria-hidden />
      </span>
      <span className="text-shimmer font-medium">{t("thinking")}</span>
      <span className="text-muted-foreground">
        · {t(`phases.${current ? PHASE[current.node] : "search"}`)}
      </span>
    </p>
  );
}

/**
 * Полный ход работы агента (панель анализа): шаги графа с иконками,
 * найденные таблицы — бейджами, причины решений — подписями.
 */
export function AgentTrace({
  steps,
  defaultOpen,
}: {
  steps: StepState[];
  defaultOpen: boolean;
}) {
  const t = useTranslations("agent");
  if (steps.length === 0) return null;
  return (
    <ChainOfThought defaultOpen={defaultOpen}>
      <ChainOfThoughtHeader>
        {t("trace", { count: steps.length })}
      </ChainOfThoughtHeader>
      <ChainOfThoughtContent>
        {steps.map((step, i) => {
          const tables = step.detail?.startsWith(TABLES_PREFIX)
            ? step.detail.slice(TABLES_PREFIX.length).split(", ")
            : null;
          return (
            <ChainOfThoughtStep
              key={`${step.node}-${i}`}
              icon={NODE_ICONS[step.node]}
              label={t(`steps.${step.node}`)}
              status={step.status === "running" ? "active" : "complete"}
              description={tables ? undefined : step.detail}
            >
              {tables && (
                <ChainOfThoughtSearchResults>
                  {tables.map((t) => (
                    <ChainOfThoughtSearchResult key={t} className="font-mono">
                      {t}
                    </ChainOfThoughtSearchResult>
                  ))}
                </ChainOfThoughtSearchResults>
              )}
            </ChainOfThoughtStep>
          );
        })}
      </ChainOfThoughtContent>
    </ChainOfThought>
  );
}
