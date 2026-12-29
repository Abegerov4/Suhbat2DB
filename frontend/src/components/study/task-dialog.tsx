"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { StudyTask } from "@/lib/api/types";
import { useCreateStudyTask, useDatasources } from "@/lib/queries";

/** Форма нового задания. Текст уже созданного T1 подставляется следующему участнику. */
export function StudyTaskDialog({
  tasks,
  onClose,
}: {
  tasks: StudyTask[];
  onClose: () => void;
}) {
  const t = useTranslations("study.form");
  const tStudy = useTranslations("study");
  const create = useCreateStudyTask();
  const datasources = useDatasources();
  const ready = datasources.data?.filter((d) => d.status === "ready") ?? [];
  const [participant, setParticipant] = useState("");
  const [code, setCode] = useState("");
  const [condition, setCondition] = useState<"A" | "B">("A");
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const datasource = picked ?? ready[0]?.id;

  function changeCode(value: string) {
    const next = value.toUpperCase();
    const textOf = (c: string) =>
      tasks.find((task) => task.task_code === c)?.task_text;
    // вписанный вручную текст не затирается
    if (!text || text === textOf(code)) setText(textOf(next) ?? "");
    setCode(next);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!datasource) return;
    create.mutate(
      {
        datasource_id: datasource,
        participant_code: participant,
        task_code: code,
        task_text: text.trim(),
        condition,
      },
      {
        onSuccess: () => {
          toast.success(t("created"));
          onClose();
        },
        onError: (err) => toast.error(err.message),
      },
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid content-start gap-1.5">
              <Label htmlFor="s-participant">{t("participant")}</Label>
              <Input
                id="s-participant"
                required
                autoComplete="off"
                pattern="P[0-9]{2}"
                maxLength={3}
                placeholder="P01"
                title={t("participantHint")}
                value={participant}
                onChange={(e) => setParticipant(e.target.value.toUpperCase())}
              />
            </div>
            <div className="grid content-start gap-1.5">
              <Label htmlFor="s-task">{t("task")}</Label>
              <Input
                id="s-task"
                required
                autoComplete="off"
                pattern="T[1-9][0-9]?"
                maxLength={3}
                placeholder="T1"
                title={t("taskHint")}
                value={code}
                onChange={(e) => changeCode(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="s-condition">{t("condition")}</Label>
            <Select
              value={condition}
              onValueChange={(v) => setCondition(v as "A" | "B")}
            >
              <SelectTrigger id="s-condition" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="A">{tStudy("conditions.A")}</SelectItem>
                <SelectItem value="B">{tStudy("conditions.B")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="s-text">{t("text")}</Label>
            <Textarea
              id="s-text"
              required
              maxLength={1000}
              placeholder={t("textPlaceholder")}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="s-datasource">{t("datasource")}</Label>
            <Select value={datasource ?? ""} onValueChange={setPicked}>
              <SelectTrigger id="s-datasource" className="w-full">
                <SelectValue placeholder={t("noDatasource")} />
              </SelectTrigger>
              <SelectContent>
                {ready.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={create.isPending || !datasource}>
              {t("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
