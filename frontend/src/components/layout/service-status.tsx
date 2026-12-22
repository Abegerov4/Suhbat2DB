"use client";

import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";

import { cn } from "@/lib/utils";

/** Доступность бэкенда: точка + подпись (цвет — не единственный признак). */
export function ServiceStatus({ className }: { className?: string }) {
  const t = useTranslations("service");
  const health = useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const r = await fetch("/api/health", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      return true;
    },
    refetchInterval: 30_000,
    retry: false,
  });
  const ok = health.isSuccess;
  if (health.isPending) return null;
  return (
    <span
      role="status"
      className={cn(
        "h-8 items-center gap-2 rounded-[10px] bg-card px-3 text-xs font-medium",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full",
          ok ? "bg-status-good" : "bg-status-critical",
        )}
      />
      {ok ? t("ok") : t("down")}
    </span>
  );
}
