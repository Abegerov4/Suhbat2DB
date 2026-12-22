"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";

import {
  DatasourcePicker,
  useChosenDatasource,
} from "@/components/datasources/datasource-picker";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { Datasource } from "@/lib/api/types";
import { setPendingQuestion } from "@/lib/pending-question";
import { useCreateSession } from "@/lib/queries";

import { Stagger, StaggerItem } from "@/components/motion/fade-in";
import { STAGGER } from "@/lib/motion-tokens";

import { Composer } from "./composer";
import { EXAMPLES } from "./example-questions";

const READINESS: Record<Datasource["status"], string> = {
  ready: "Готов к вопросам",
  indexing: "Индексируется",
  error: "Ошибка индексации",
};

/** Подсказки над полем ввода: что покажет агент. */
const SUGGESTIONS = [
  { title: "Выручка по регионам", question: EXAMPLES[0] },
  { title: "Динамика продаж", question: EXAMPLES[1] },
  { title: "Вопрос с уточнением", question: EXAMPLES[2] },
];

const CLARIFY_KEY = "suhbat2db:clarify-enabled";

/**
 * Уточняющие вопросы для новых диалогов (DIP-50). Выбор запоминается в браузере:
 * в пилотном исследовании участник проходит серию задач в одном условии.
 */
function useClarifyPreference() {
  const enabled = useSyncExternalStore(
    subscribeClarify,
    () => localStorage.getItem(CLARIFY_KEY) !== "off",
    () => true,
  );
  function change(value: boolean) {
    localStorage.setItem(CLARIFY_KEY, value ? "on" : "off");
    window.dispatchEvent(new Event(CLARIFY_KEY));
  }
  return [enabled, change] as const;
}

function subscribeClarify(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(CLARIFY_KEY, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(CLARIFY_KEY, notify);
  };
}

/** Главный экран «Диалогов»: выбрать источник и задать вопрос. */
export function ChatHome() {
  const router = useRouter();
  const createSession = useCreateSession();
  const { all, datasource, ready, loaded, choose } = useChosenDatasource();
  const [clarify, setClarify] = useClarifyPreference();

  function start(question: string) {
    if (!datasource || !ready) return;
    createSession.mutate(
      { datasource_id: datasource.id, clarify_enabled: clarify },
      {
        onSuccess: (session) => {
          setPendingQuestion(session.id, question);
          router.push(`/chat/${session.id}`);
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  if (loaded && all.length === 0) return <Onboarding />;

  return (
    <div className="flex min-h-[calc(100svh-120px)] flex-col md:min-h-[calc(100svh-72px)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] leading-tight font-medium tracking-[-0.02em] md:text-[32px]">
          AI-ассистент
        </h1>
        <DatasourcePicker all={all} datasource={datasource} onChoose={choose} />
      </div>

      <div className="flex flex-1 flex-col items-center justify-center py-10 text-center animate-in fade-in duration-500">
        <p className="text-xl font-medium tracking-[-0.01em] md:text-2xl">
          Что хотите узнать о ваших данных?
        </p>
        <p className="mt-2 max-w-md text-[13px] text-muted-foreground">
          {datasource
            ? `${datasource.name} · ${READINESS[datasource.status].toLowerCase()}. ${clarify ? "Если вопрос можно понять по-разному, агент уточнит." : "Агент отвечает сразу, без уточняющих вопросов."}`
            : "Загрузка источников данных"}
        </p>
      </div>

      <Stagger className="mx-auto w-full max-w-236" step={STAGGER.cards}>
        <div className="mb-3 grid gap-3 sm:grid-cols-3">
          {SUGGESTIONS.map((s) => (
            <StaggerItem key={s.question} y={16}>
              <button
                type="button"
                disabled={!ready}
                onClick={() => start(s.question)}
                className="h-full w-full rounded-2xl bg-card p-4 text-left ring-1 ring-border transition-[transform,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:-translate-y-0.5 hover:bg-muted/50 hover:ring-muted-foreground/40 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 disabled:hover:translate-y-0"
              >
                <span className="block text-sm font-medium">{s.title}</span>
                <span className="mt-1 block text-[13px] text-muted-foreground">
                  {s.question}
                </span>
              </button>
            </StaggerItem>
          ))}
        </div>
        <StaggerItem y={16}>
          <Composer
            hero
            draftKey="new"
            onSend={start}
            busy={createSession.isPending}
            disabled={!ready}
            placeholder={ready ? "Чем помочь?" : "Источник ещё не готов"}
          />
        </StaggerItem>
        <StaggerItem y={16}>
          <label className="mt-3 flex w-fit cursor-pointer items-center gap-2.5 text-[13px] text-muted-foreground">
            <Switch checked={clarify} onCheckedChange={setClarify} />
            Уточняющие вопросы
          </label>
        </StaggerItem>
      </Stagger>
    </div>
  );
}

/** Первое посещение без источников: главный путь — подключить базу. */
function Onboarding() {
  return (
    <section className="mx-auto mt-[7vh] max-w-195 text-center">
      <h1 className="mb-2 text-[28px] leading-tight font-medium tracking-[-0.02em] md:text-[32px]">
        Что хотите узнать о ваших данных?
      </h1>
      <p className="mb-6 text-muted-foreground">
        Чтобы задать первый вопрос, нужен источник данных.
      </p>
      <div className="mx-auto flex max-w-sm flex-col items-start gap-2 rounded-2xl bg-card p-5 text-left">
        <h2 className="text-lg font-semibold">Подключить свою базу</h2>
        <p className="mb-2 text-[13px] text-muted-foreground">
          PostgreSQL и учётная запись только для чтения. Система проверяет
          каждый запрос до выполнения.
        </p>
        <Button asChild>
          <Link href="/datasources">Подключить базу</Link>
        </Button>
      </div>
    </section>
  );
}
