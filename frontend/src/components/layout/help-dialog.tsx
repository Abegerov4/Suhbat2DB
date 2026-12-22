"use client";

import { useTranslations } from "next-intl";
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
  const t = useTranslations("help");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("intro")}</DialogDescription>
        </DialogHeader>
        <ol className="grid list-decimal gap-3 pl-5 text-[13px]">
          <li>
            {t("step1")}
            <span className="block text-xs text-muted-foreground">
              {t("step1Text")}
            </span>
          </li>
          <li>
            {t("step2")}
            <span className="block text-xs text-muted-foreground">
              {t("step2Text")}
            </span>
          </li>
          <li>
            {t("step3")}
            <span className="block text-xs text-muted-foreground">
              {t("step3Text")}
            </span>
          </li>
        </ol>
      </DialogContent>
    </Dialog>
  );
}
