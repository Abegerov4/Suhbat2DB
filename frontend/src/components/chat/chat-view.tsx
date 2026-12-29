"use client";

import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "motion/react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { AnalysisPanel } from "@/components/analysis/analysis-panel";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useAgentStream } from "@/hooks/use-agent-stream";
import { useIsMobile } from "@/hooks/use-mobile";
import type { Message } from "@/lib/api/types";
import {
  loadChatSplit,
  noSubscribe,
  saveChatSplit,
  saveLastSession,
} from "@/lib/draft";
import { takePendingQuestion } from "@/lib/pending-question";
import { useDatasources, useMessages, useSessions } from "@/lib/queries";
import { hasAnalysis, turnFromMessage, type Turn } from "@/lib/turn";
import { cssEase, DUR, EASE_OUT } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";

import { AnswerCard } from "./answer-card";
import { Composer } from "./composer";
import { DEFAULT_SPLIT, SplitHandle } from "./split-handle";

const CLARIFICATION_PREFIX = "Уточнение: ";

type Row =
  | { kind: "user"; key: string; text: string }
  | {
      kind: "assistant";
      key: string;
      turn: Turn;
      question?: string;
      live: boolean;
    };

/** Исходный вопрос хода: ответ на уточнение продолжает предыдущий вопрос. */
function originalQuestion(texts: string[]): string | undefined {
  return (
    texts.findLast((t) => !t.startsWith(CLARIFICATION_PREFIX)) ?? texts.at(-1)
  );
}

function buildRows(
  messages: Message[],
  finished: Record<string, Turn>,
  live: ReturnType<typeof useAgentStream>["live"],
): Row[] {
  const rows: Row[] = [];
  const asked: string[] = [];
  messages.forEach((m, i) => {
    if (m.role === "user") {
      asked.push(m.content);
      rows.push({ kind: "user", key: m.id, text: m.content });
    } else {
      const isLast = i === messages.length - 1 && !live;
      const done = finished[m.id];
      // уточнение активно, только пока оно последнее сообщение диалога
      const turn = done
        ? {
            ...done,
            awaitingClarification: done.awaitingClarification && isLast,
          }
        : turnFromMessage(m, isLast);
      rows.push({
        kind: "assistant",
        key: turn.key, // тот же ключ, что был у живого хода: выбор в панели сохраняется
        turn,
        question: originalQuestion(asked),
        live: false,
      });
    }
  });
  if (live) {
    asked.push(live.question);
    rows.push({ kind: "user", key: "live-question", text: live.question });
    rows.push({
      kind: "assistant",
      key: live.turn.key,
      turn: live.turn,
      question: originalQuestion(asked),
      live: true,
    });
  }
  return rows;
}

/**
 * study — экран участника исследования: заголовок и отметка «Без уточнений» скрыты
 * (она раскрыла бы условие), высоту задаёт страница; closed — задание завершено.
 */
export function ChatView({
  sessionId,
  study,
}: {
  sessionId: string;
  study?: { closed: boolean };
}) {
  const t = useTranslations("chat");
  const messages = useMessages(sessionId);
  const sessions = useSessions();
  const datasources = useDatasources();
  const stream = useAgentStream(sessionId);
  const isMobile = useIsMobile();

  const [selected, setSelected] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  // доля ширины чата рядом с панелью: запоминается между визитами
  const storedSplit = useSyncExternalStore(
    noSubscribe,
    loadChatSplit,
    () => null,
  );
  const [liveSplit, setLiveSplit] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const ratio = liveSplit ?? storedSplit ?? DEFAULT_SPLIT;

  const session = sessions.data?.find((s) => s.id === sessionId);
  const datasource = datasources.data?.find(
    (d) => d.id === session?.datasource_id,
  );
  const closed = study?.closed ?? false;
  const rows = useMemo(() => {
    const all = buildRows(messages.data ?? [], stream.finished, stream.live);
    if (!closed) return all;
    return all.map((r) =>
      r.kind === "assistant"
        ? { ...r, turn: { ...r.turn, awaitingClarification: false } }
        : r,
    );
  }, [messages.data, stream.finished, stream.live, closed]);
  const assistantRows = rows.filter((r) => r.kind === "assistant");
  const awaiting = assistantRows.at(-1)?.turn.awaitingClarification ?? false;

  // без явного выбора панель следует за последним ответом с SQL или данными;
  // пока такого ответа нет, панели нет и диалог занимает одну колонку
  const auto = assistantRows.findLast((r) => hasAnalysis(r.turn));
  const current =
    (selected && assistantRows.find((r) => r.key === selected)) || auto || null;

  // автопрокрутка, только если пользователь у нижнего края ленты
  const liveTurn = stream.live?.turn;
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 160) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [rows.length, liveTurn]);

  useEffect(() => {
    const el = scroller.current;
    if (messages.isSuccess && el) el.scrollTo({ top: el.scrollHeight });
  }, [messages.isSuccess, sessionId]);

  const inStudy = Boolean(study);
  useEffect(() => {
    if (!inStudy) saveLastSession(sessionId);
  }, [sessionId, inStudy]);

  // первый вопрос, заданный на главном экране до создания сессии
  const { send: sendQuestion } = stream;
  useEffect(() => {
    const question = takePendingQuestion(sessionId);
    if (question) void sendQuestion(question);
  }, [sessionId, sendQuestion]);

  function select(key: string) {
    setSelected(key);
    if (isMobile) setSheetOpen(true);
    else setPanelOpen(true);
  }

  function send(text: string) {
    setSelected(null);
    void stream.send(text);
  }

  const notReady = datasource && datasource.status !== "ready";
  const empty = messages.isSuccess && rows.length === 0;

  const split = Boolean(current) && !isMobile && panelOpen;
  const regenerate = (question?: string) =>
    question && !stream.busy && !closed ? () => send(question) : undefined;

  const chat = (
    <div
      className={cn(
        "flex h-full min-h-0 flex-col",
        split && "rounded-2xl bg-card px-4 pb-4",
      )}
    >
      <section
        ref={scroller}
        aria-label={t("conversation")}
        // запас по бокам: рамка выбранной карточки и фокус кнопок рисуются
        // снаружи элемента, а прокручиваемая лента обрезает всё за своим краем
        className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2"
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 py-4">
          {messages.isPending && (
            <div className="flex flex-col gap-4">
              <Skeleton className="ml-auto h-10 w-2/3" />
              <Skeleton className="h-24 w-full" />
            </div>
          )}
          {messages.isError && (
            <Alert variant="destructive">
              <AlertDescription>{messages.error.message}</AlertDescription>
            </Alert>
          )}
          {empty && (
            <p className="py-4 text-[13px] text-muted-foreground">
              {study ? t("emptyStudy") : t("empty")}
            </p>
          )}
          {rows.map((row) =>
            row.kind === "user" ? (
              <motion.div
                key={row.key}
                className="flex justify-end"
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: DUR.enter, ease: EASE_OUT }}
              >
                <p className="max-w-[86%] rounded-2xl bg-card px-4 py-3 text-sm whitespace-pre-wrap shadow-[0_1px_2px_rgb(0_0_0/4%)]">
                  {row.text}
                </p>
              </motion.div>
            ) : (
              <AnswerCard
                key={row.key}
                turn={row.turn}
                selected={current?.key === row.key}
                onSelect={() => select(row.key)}
                onClarify={(answers, summary) => {
                  setSelected(null);
                  void stream.clarify(answers, CLARIFICATION_PREFIX + summary);
                }}
                onRetry={
                  row.live && row.turn.phase === "interrupted" && !closed
                    ? stream.retry
                    : undefined
                }
                onRegenerate={regenerate(row.question)}
              />
            ),
          )}
        </div>
      </section>
      {!closed && (
        <div className="pt-2">
          <div className="mx-auto w-full max-w-3xl">
            <Composer
              draftKey={sessionId}
              onSend={send}
              onStop={stream.stop}
              busy={stream.busy}
              disabled={awaiting || Boolean(notReady)}
              placeholder={
                awaiting
                  ? t("answerClarificationFirst")
                  : notReady
                    ? t("notReady")
                    : undefined
              }
            />
          </div>
        </div>
      )}
    </div>
  );

  const panel = (
    <AnalysisPanel
      turn={current?.turn ?? null}
      question={current?.question}
      onClose={() => {
        setPanelOpen(false);
        setSheetOpen(false);
      }}
      onRegenerate={regenerate(current?.question)}
    />
  );

  return (
    <div className={cn(study && "flex min-h-0 flex-1 flex-col")}>
      {!study && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-[1_1_280px]">
            <h1 className="text-[28px] leading-tight font-medium tracking-[-0.02em] md:text-[32px]">
              {t("title")}
            </h1>
            <p className="mt-1 truncate text-[13px] text-muted-foreground">
              {session?.title ?? t("dialogue")}
            </p>
          </div>
          {session?.clarify_enabled === false && (
            <span className="inline-flex h-10 items-center rounded-full px-4 text-[13px] font-medium text-muted-foreground ring-1 ring-border">
              {t("noClarify")}
            </span>
          )}
          {datasource && (
            <span className="inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-medium">
              <span
                aria-hidden
                className="size-1.5 rounded-full bg-status-good"
              />
              {datasource.name}
            </span>
          )}
        </div>
      )}

      {/*
        Чат сужается до левой колонки, таблица выезжает справа. Анимируется сама
        сетка (grid-template-columns), а не scale через layout-анимацию: при scale
        текст чата растягивался по горизонтали, а при настоящем изменении ширины
        он просто переносится по-новому. Колонка панели есть всегда, поэтому
        закрывающаяся панель не уходит на новую строку.
      */}
      <div
        ref={grid}
        className={cn(
          "grid",
          study
            ? "min-h-0 flex-1"
            : "h-[calc(100svh-200px)] min-h-120 md:h-[calc(100svh-148px)]",
          // пока тянут разделитель, колонка идёт за курсором без задержки
          !dragging && "transition-[grid-template-columns]",
        )}
        style={{
          // чат | разделитель | панель; по умолчанию поровну, ширину можно потянуть
          gridTemplateColumns: split
            ? `${ratio}fr 12px ${1 - ratio}fr`
            : "1fr 0px 0fr",
          transitionDuration: `${DUR.page * 1000}ms`,
          transitionTimingFunction: cssEase(EASE_OUT),
        }}
      >
        <div className="min-h-0 min-w-0">{chat}</div>
        <div className="min-h-0 min-w-0 overflow-hidden">
          {split && (
            <SplitHandle
              ratio={ratio}
              container={grid}
              onChange={setLiveSplit}
              onCommit={saveChatSplit}
              onDragChange={setDragging}
            />
          )}
        </div>
        <div className="min-h-0 min-w-0 overflow-hidden">
          <AnimatePresence>
            {split && (
              <motion.section
                key="panel"
                aria-label={t("analysisPanel")}
                className="h-full overflow-hidden rounded-2xl bg-card"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 24 }}
                transition={{ duration: DUR.enter + 0.05, ease: EASE_OUT }}
              >
                {panel}
              </motion.section>
            )}
          </AnimatePresence>
        </div>
      </div>

      {isMobile && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          {/* крестик — в шапке панели (onClose закрывает и шторку), второй не нужен */}
          <SheetContent
            side="bottom"
            showCloseButton={false}
            className="gap-0 p-0 data-[side=bottom]:h-svh"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>{t("analysisTitle")}</SheetTitle>
              <SheetDescription>{t("analysisDescription")}</SheetDescription>
            </SheetHeader>
            {panel}
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
