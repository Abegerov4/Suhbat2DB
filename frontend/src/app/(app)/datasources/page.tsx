"use client";

import { useTranslations } from "next-intl";
import {
  Database,
  MoreHorizontal,
  RefreshCw,
  TableProperties,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { ConnectDialog } from "@/components/datasources/connect-dialog";
import { SiteHeader } from "@/components/layout/site-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import type { Datasource } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  useDatasources,
  useDeleteDatasource,
  useMe,
  useReindex,
} from "@/lib/queries";

export default function DatasourcesPage() {
  const t = useTranslations("datasources");
  const me = useMe();
  const datasources = useDatasources();
  const isAdmin = me.data?.role === "admin";

  return (
    <>
      <SiteHeader title={t("title")} description={t("description")}>
        {isAdmin && <ConnectDialog />}
      </SiteHeader>
      <div className="flex flex-1 flex-col gap-4">
        {datasources.isError && (
          <Alert variant="destructive">
            <AlertDescription>{datasources.error.message}</AlertDescription>
          </Alert>
        )}
        {datasources.isPending ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-40 rounded-xl" />
            ))}
          </div>
        ) : datasources.data?.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Database aria-hidden />
              </EmptyMedia>
              <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
              <EmptyDescription>
                {isAdmin ? t("emptyAdmin") : t("emptyAnalyst")}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {datasources.data?.map((d) => (
              <DatasourceCard key={d.id} datasource={d} isAdmin={isAdmin} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function DatasourceCard({
  datasource: d,
  isAdmin,
}: {
  datasource: Datasource;
  isAdmin: boolean;
}) {
  const t = useTranslations("datasources");
  const tc = useTranslations("common");
  const reindex = useReindex();
  const remove = useDeleteDatasource();

  return (
    <Card className="gap-4 rounded-2xl py-5 ring-0">
      <CardHeader className="px-5">
        <CardTitle className="flex items-center gap-2">
          <Database className="size-4 text-muted-foreground" aria-hidden />
          <span className="truncate">{d.name}</span>
        </CardTitle>
        <CardDescription>
          PostgreSQL ·{" "}
          {d.tables_count === null || d.tables_count === undefined
            ? "—"
            : tc("tables", { count: d.tables_count })}
        </CardDescription>
        {isAdmin && (
          <CardAction>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("actions", { name: d.name })}
                >
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  disabled={d.status === "indexing"}
                  onSelect={() =>
                    reindex.mutate(d.id, {
                      onSuccess: () => toast.success(t("reindexStarted")),
                      onError: (e) => toast.error(e.message),
                    })
                  }
                >
                  <RefreshCw aria-hidden />
                  {t("reindex")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => {
                    if (window.confirm(t("confirmDelete", { name: d.name }))) {
                      remove.mutate(d.id, {
                        onSuccess: () => toast.success(t("deleted")),
                        onError: (e) => toast.error(e.message),
                      });
                    }
                  }}
                >
                  <Trash2 aria-hidden />
                  {t("delete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-5">
        <dl className="flex flex-col text-[13px]">
          <div className="flex justify-between gap-3 py-1.5">
            <dt className="text-muted-foreground">{t("status")}</dt>
            <dd className="flex items-center gap-2">
              <span
                aria-hidden
                className={cn(
                  "size-1.5 rounded-full",
                  d.status === "ready"
                    ? "bg-status-good"
                    : d.status === "error"
                      ? "bg-status-critical"
                      : "bg-muted-foreground",
                )}
              />
              {t(`statuses.${d.status}`)}
            </dd>
          </div>
          {d.indexed_at && (
            <div className="flex justify-between gap-3 border-t border-dashed py-1.5">
              <dt className="text-muted-foreground">{t("schemaRead")}</dt>
              <dd className="tabular-nums">{formatDateTime(d.indexed_at)}</dd>
            </div>
          )}
        </dl>
        {d.status === "error" && d.error && (
          <p className="line-clamp-3 text-xs break-words text-status-critical">
            {d.error}
          </p>
        )}
        <Button
          variant="secondary"
          size="sm"
          className="w-fit rounded-full px-3"
          asChild
          disabled={d.status !== "ready"}
        >
          <Link href={`/datasources/${d.id}`}>
            <TableProperties aria-hidden />
            {t("schema")}
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
