"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { toast } from "sonner";

import { ChatView } from "@/components/chat/chat-view";
import { LanguageSwitch } from "@/components/language-switch";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStudySession, useStudyStep } from "@/lib/queries";

/**
 * Экран участника: только задание и диалог. Боковой панели и условия A/B здесь нет,
 * чтобы участник не знал, включены ли уточнения.
 */
export function ParticipantView({ sessionId }: { sessionId: string }) {
  const t = useTranslations("study.participantView");
  const task = useStudySession(sessionId);
  const step = useStudyStep(sessionId);
  const run = (name: "start" | "finish") =>
    step.mutate(name, { onError: (e) => toast.error(e.message) });

  if (task.isPending)
    return (
      <main className="min-h-svh bg-background p-6">
        <Skeleton className="mx-auto h-28 max-w-3xl rounded-2xl" />
      </main>
    );
  if (task.isError)
    return (
      <main className="flex min-h-svh items-center justify-center bg-background p-6">
        <p role="alert">{task.error.message || t("notFound")}</p>
      </main>
    );

  const { data } = task;
  const started = Boolean(data.started_at);
  const finished = Boolean(data.finished_at);

  return (
    <main className="flex h-svh flex-col gap-3 bg-background p-4">
      <header className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-4 rounded-2xl bg-card p-5">
        <div className="min-w-0 flex-[1_1_280px]">
          <p className="text-xs text-muted-foreground">
            {t("code", { code: data.participant_code })}
          </p>
          <h1 className="mt-0.5 text-lg font-semibold">
            {t("heading", { task: data.task_code })}
          </h1>
          <p className="mt-1 text-sm whitespace-pre-wrap">{data.task_text}</p>
        </div>
        {!started && (
          <Button
            size="lg"
            disabled={step.isPending}
            onClick={() => run("start")}
          >
            {t("start")}
          </Button>
        )}
        {started && !finished && (
          <Button
            size="lg"
            disabled={step.isPending}
            onClick={() => run("finish")}
          >
            {t("finish")}
          </Button>
        )}
        {finished && (
          <div className="flex flex-col items-start gap-2" role="status">
            <p className="text-sm font-medium">{t("finished")}</p>
            {data.next_session_id ? (
              <Button asChild size="lg">
                <Link href={`/study/${data.next_session_id}`}>{t("next")}</Link>
              </Button>
            ) : (
              <p className="text-[13px] text-muted-foreground">
                {t("allDone")}
              </p>
            )}
          </div>
        )}
      </header>
      {started ? (
        <ChatView sessionId={sessionId} study={{ closed: finished }} />
      ) : (
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-5">
          <p className="text-[13px] text-muted-foreground">{t("intro")}</p>
          <LanguageSwitch />
        </div>
      )}
    </main>
  );
}
