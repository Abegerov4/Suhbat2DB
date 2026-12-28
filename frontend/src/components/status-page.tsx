"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Экран «не найдено» или «ошибка»: что случилось и куда идти дальше. */
export function StatusPage({
  kind,
  digest,
  onRetry,
  className,
}: {
  kind: "notFound" | "crash";
  digest?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const t = useTranslations("statusPage");
  return (
    <div
      role={kind === "crash" ? "alert" : undefined}
      className={cn(
        "flex flex-col items-center justify-center gap-6 px-6 py-16 text-center",
        className,
      )}
    >
      <Logo className="size-14" />
      <div className="flex max-w-md flex-col gap-2">
        {kind === "notFound" && (
          <p className="text-sm font-medium text-muted-foreground">404</p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          {t(`${kind}Title`)}
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          {t(`${kind}Text`)}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {onRetry && <Button onClick={onRetry}>{t("retry")}</Button>}
        <Button asChild variant={onRetry ? "outline" : "default"}>
          <Link href="/">{t("home")}</Link>
        </Button>
      </div>
      {digest && (
        <p className="font-mono text-xs text-muted-foreground">
          {t("code", { code: digest })}
        </p>
      )}
    </div>
  );
}
