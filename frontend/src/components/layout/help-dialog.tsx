"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Справка: как задать вопрос и проверить ответ. */
export function HelpDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Как работает Suhbat2DB</DialogTitle>
          <DialogDescription>
            Агент отвечает на вопросы к подключённой базе и не меняет данные.
          </DialogDescription>
        </DialogHeader>
        <ol className="grid list-decimal gap-3 pl-5 text-[13px]">
          <li>
            Задайте вопрос словами
            <span className="block text-xs text-muted-foreground">
              Например, о выручке по регионам за год.
            </span>
          </li>
          <li>
            Уточните, если вопрос неоднозначный
            <span className="block text-xs text-muted-foreground">
              Агент предложит варианты из схемы базы.
            </span>
          </li>
          <li>
            Проверьте ответ
            <span className="block text-xs text-muted-foreground">
              SQL проходит пять уровней проверки, отчёт открывается в панели
              анализа.
            </span>
          </li>
        </ol>
      </DialogContent>
    </Dialog>
  );
}
