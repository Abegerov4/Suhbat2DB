"use client";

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
import { plural } from "@/lib/format";
import { STEP_LABELS, type StepState } from "@/lib/turn";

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
const PHASE: Record<NodeName, string> = {
  guard_input: "Ищу нужные данные",
  schema_linking: "Ищу нужные данные",
  detect_ambiguity: "Ищу нужные данные",
  clarify: "Готовлю уточнение",
  generate_sql: "Проверяю запрос",
  validate_sql: "Проверяю запрос",
  self_correct: "Проверяю запрос",
  execute: "Готовлю ответ",
  explain_and_visualize: "Готовлю ответ",
  refuse: "Готовлю ответ",
};

/** «Думаю» в ленте чата, пока ответ не начал приходить; ниже — текущий этап. */
export function AgentThinking({ steps }: { steps: StepState[] }) {
  const current = steps.at(-1);
  return (
    <p
      role="status"
      className="inline-flex w-fit items-center gap-2 text-[13px]"
    >
      <span className="flex size-6 items-center justify-center rounded-md ring-1 ring-border">
        <Sparkles className="size-3.5" strokeWidth={1.5} aria-hidden />
      </span>
      <span className="text-shimmer font-medium">Думаю</span>
      <span className="text-muted-foreground">
        · {current ? PHASE[current.node] : "Ищу нужные данные"}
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
  if (steps.length === 0) return null;
  return (
    <ChainOfThought defaultOpen={defaultOpen}>
      <ChainOfThoughtHeader>
        Ход работы агента · {steps.length}{" "}
        {plural(steps.length, ["шаг", "шага", "шагов"])}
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
              label={STEP_LABELS[step.node]}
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
