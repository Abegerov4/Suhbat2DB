"use client";

import { useTranslations } from "next-intl";
import {
  Download,
  ExternalLink,
  MoreHorizontal,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { SiteHeader } from "@/components/layout/site-header";
import { StudyTaskDialog } from "@/components/study/task-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { StudyTask } from "@/lib/api/types";
import {
  useDeleteStudyTask,
  useMarkStudyTask,
  useMe,
  useStudyTasks,
} from "@/lib/queries";

const nameOf = (task: StudyTask) =>
  `${task.participant_code} · ${task.task_code}`;

/** Страница ведущего пилотного исследования: задания, отметка успеха, выгрузка. */
export default function StudyPage() {
  const t = useTranslations("study");
  const me = useMe();
  const isAdmin = me.data?.role === "admin";
  const tasks = useStudyTasks(isAdmin);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<StudyTask | null>(null);
  const list = tasks.data ?? [];

  if (me.isSuccess && !isAdmin)
    return <SiteHeader title={t("title")} description={t("adminOnly")} />;

  return (
    <>
      <SiteHeader title={t("title")} description={t("description")}>
        {list.length > 0 && (
          <Button
            asChild
            variant="secondary"
            className="h-10 rounded-full bg-card px-4"
          >
            <a href="/api/study/export" download="pilot_results.csv">
              <Download aria-hidden />
              {t("export")}
            </a>
          </Button>
        )}
        <Button
          className="h-10 rounded-full px-4"
          disabled={!tasks.isSuccess}
          onClick={() => setAdding(true)}
        >
          <Plus aria-hidden />
          {t("add")}
        </Button>
      </SiteHeader>

      {tasks.isError ? (
        <Alert variant="destructive">
          <AlertTitle>{t("loadFailed")}</AlertTitle>
          <AlertDescription>{tasks.error.message}</AlertDescription>
        </Alert>
      ) : tasks.isPending ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : list.length === 0 ? (
        <div className="rounded-2xl bg-card px-5 py-12 text-center">
          <p className="font-semibold">{t("empty")}</p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {t("emptyText")}
          </p>
        </div>
      ) : (
        <section
          aria-label={t("tasks")}
          className="overflow-hidden rounded-2xl bg-card"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-xs whitespace-nowrap text-muted-foreground [&>th]:px-3 [&>th]:py-3 [&>th]:font-medium">
                  <th className="pl-5!">{t("columns.participant")}</th>
                  <th className="w-full">{t("columns.task")}</th>
                  <th>{t("columns.condition")}</th>
                  <th>{t("columns.state")}</th>
                  <th className="text-right">{t("columns.turns")}</th>
                  <th className="text-right">{t("columns.time")}</th>
                  <th>{t("columns.success")}</th>
                  <th>
                    <span className="sr-only">{t("columns.actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    onRemove={() => setRemoving(task)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {adding && (
        <StudyTaskDialog tasks={list} onClose={() => setAdding(false)} />
      )}
      {removing && (
        <RemoveDialog task={removing} onClose={() => setRemoving(null)} />
      )}
    </>
  );
}

function TaskRow({
  task,
  onRemove,
}: {
  task: StudyTask;
  onRemove: () => void;
}) {
  const t = useTranslations("study");
  const mark = useMarkStudyTask();
  const name = nameOf(task);
  const state = task.finished_at ? "done" : task.started_at ? "running" : "new";
  const seconds = task.time_seconds;
  const success = task.success === null ? "unset" : task.success ? "yes" : "no";

  return (
    <tr className="border-t [&>td]:px-3 [&>td]:py-3">
      <td className="pl-5! font-semibold tabular-nums">
        {task.participant_code}
      </td>
      <td className="min-w-56">
        <span className="font-medium">{task.task_code}</span>
        <span className="block text-muted-foreground">{task.task_text}</span>
      </td>
      <td className="whitespace-nowrap">{t(`conditions.${task.condition}`)}</td>
      <td className="whitespace-nowrap">{t(`states.${state}`)}</td>
      <td className="text-right tabular-nums">{task.turns}</td>
      <td className="text-right whitespace-nowrap tabular-nums">
        {seconds === null
          ? "—"
          : seconds < 60
            ? t("seconds", { value: seconds })
            : t("minutes", {
                min: Math.floor(seconds / 60),
                sec: seconds % 60,
              })}
      </td>
      <td>
        <Select
          value={success}
          disabled={state !== "done" || mark.isPending}
          onValueChange={(v) =>
            mark.mutate(
              { id: task.id, success: v === "unset" ? null : v === "yes" },
              { onError: (e) => toast.error(e.message) },
            )
          }
        >
          <SelectTrigger
            aria-label={t("successFor", { name })}
            className="w-36"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(["unset", "yes", "no"] as const).map((v) => (
              <SelectItem key={v} value={v}>
                {t(`success.${v}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </td>
      <td className="pr-4!">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("actionsFor", { name })}
            className="flex size-8 items-center justify-center rounded-lg text-muted-foreground ring-1 ring-border outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuItem asChild>
              {/* отдельная вкладка: на экране участника не должно быть таблицы с условиями */}
              <Link href={`/study/${task.session_id}`} target="_blank">
                <ExternalLink aria-hidden />
                {state === "done" ? t("review") : t("open")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={onRemove}>
              <Trash2 aria-hidden />
              {t("remove")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  );
}

function RemoveDialog({
  task,
  onClose,
}: {
  task: StudyTask;
  onClose: () => void;
}) {
  const t = useTranslations("study");
  const remove = useDeleteStudyTask();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("removeTitle", { name: nameOf(task) })}</DialogTitle>
          <DialogDescription>{t("removeText")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            {t("form.cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(task.id, {
                onSuccess: () => {
                  toast.success(t("removed"));
                  onClose();
                },
                onError: (e) => toast.error(e.message),
              })
            }
          >
            {t("remove")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
