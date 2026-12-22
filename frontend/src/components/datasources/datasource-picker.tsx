"use client";

import { useTranslations } from "next-intl";
import { Check, ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import type { Datasource } from "@/lib/api/types";
import { loadDatasource, noSubscribe, saveDatasource } from "@/lib/draft";
import { useDatasources } from "@/lib/queries";
import { cn } from "@/lib/utils";

/** Выбранный источник данных; выбор запоминается между визитами и экранами. */
export function useChosenDatasource() {
  const datasources = useDatasources();
  const [picked, setPicked] = useState<string | null>(null);
  const remembered = useSyncExternalStore(
    noSubscribe,
    loadDatasource,
    () => null,
  );
  const chosen = picked ?? remembered;
  const all = datasources.data ?? [];
  const datasource =
    all.find((d) => d.id === chosen) ??
    all.find((d) => d.status === "ready") ??
    all[0];
  return {
    all,
    datasource,
    ready: datasource?.status === "ready",
    loaded: datasources.isSuccess,
    choose(id: string) {
      setPicked(id);
      saveDatasource(id);
    },
  };
}

/** Переключатель источника в правом верхнем углу страницы. */
export function DatasourcePicker({
  all,
  datasource,
  onChoose,
}: {
  all: Datasource[];
  datasource?: Datasource;
  onChoose: (id: string) => void;
}) {
  const t = useTranslations("datasources");
  if (!datasource) return <Skeleton className="h-10 w-56 rounded-full" />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="group inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={t("pickerLabel", { name: datasource.name })}
      >
        <span
          aria-hidden
          className={cn(
            "size-1.5 rounded-full",
            datasource.status === "ready"
              ? "bg-status-good"
              : datasource.status === "error"
                ? "bg-status-critical"
                : "bg-muted-foreground",
          )}
        />
        {datasource.name}
        <ChevronDown
          className="size-4 transition-transform group-data-[state=open]:rotate-180"
          strokeWidth={1.5}
          aria-hidden
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-60">
        {all.map((d) => (
          <DropdownMenuItem
            key={d.id}
            disabled={d.status !== "ready"}
            onSelect={() => onChoose(d.id)}
            className="justify-between"
          >
            {d.name}
            {d.id === datasource.id && (
              <Check className="text-brand-text" aria-hidden />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/datasources">
            <Plus aria-hidden />
            {t("connectDb")}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
