"use client";

import { useTranslations } from "next-intl";
import {
  Columns3,
  Link2,
  MessageSquareText,
  Rows3,
  Table2,
} from "lucide-react";
import { useRouter } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Datasource, SchemaSnapshot, TableInfo } from "@/lib/api/types";
import { saveDraft } from "@/lib/draft";
import {
  formatCompact,
  formatDateTime,
  formatNumber,
  isNumericType,
  isTemporalType,
  percent,
} from "@/lib/format";
import { useSchema } from "@/lib/queries";

import { CategoryBar, SEGMENT, Stat, Summary } from "./summary";

const rows = (t: TableInfo) => Math.max(0, t.row_estimate);

function summary(snapshot: SchemaSnapshot) {
  const tables = snapshot.tables;
  const all = tables.flatMap((t) => t.columns);
  return {
    tables: tables.length,
    described: tables.filter((t) => t.comment).length,
    rows: tables.reduce((n, t) => n + rows(t), 0),
    columns: all.length,
    numeric: all.filter((c) => isNumericType(c.data_type)).length,
    temporal: all.filter((c) => isTemporalType(c.data_type)).length,
    links: all.filter((c) => c.fk).length,
    linked: tables.filter((t) => t.columns.some((c) => c.fk)).length,
  };
}

const TOP = SEGMENT.length;

/** Обзор базы для всей команды: что в ней есть и о чём можно спросить ассистента. */
export function DbOverview({ datasource }: { datasource?: Datasource }) {
  const t = useTranslations("db");
  const tc = useTranslations("common");
  const ready = datasource?.status === "ready";
  const schema = useSchema(datasource?.id ?? "", ready);

  if (!datasource || (ready && schema.isPending))
    return (
      <div className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    );
  if (!ready)
    return (
      <Alert>
        <AlertTitle>
          {datasource.status === "indexing" ? t("indexing") : t("indexFailed")}
        </AlertTitle>
        <AlertDescription>
          {datasource.error ?? t("indexingText")}
        </AlertDescription>
      </Alert>
    );
  if (schema.isError)
    return (
      <Alert variant="destructive">
        <AlertTitle>{t("schemaFailed")}</AlertTitle>
        <AlertDescription>{schema.error.message}</AlertDescription>
      </Alert>
    );

  const snapshot = schema.data!;
  const s = summary(snapshot);
  const largest = [...snapshot.tables].sort((a, b) => rows(b) - rows(a));

  return (
    <div className="flex flex-col gap-3">
      <Summary label={t("summary")}>
        <Stat
          label={t("tables")}
          period={t("tablesPeriod")}
          value={s.tables}
          format={formatNumber}
          badge={{ icon: Table2, text: t("indexed") }}
          note={[
            t("ofTotal", { n: s.described, total: s.tables }),
            t("described"),
          ]}
        />
        <Stat
          label={t("rows")}
          period={t("rowsPeriod")}
          value={s.rows}
          format={formatCompact}
          badge={{
            icon: Rows3,
            text: t("inOne", { value: percent(rows(largest[0]), s.rows) }),
          }}
          note={[largest[0]?.name ?? "—", t("largest"), true]}
        />
        <Stat
          label={t("columns")}
          period={t("columnsPeriod")}
          value={s.columns}
          format={formatNumber}
          badge={{
            icon: Columns3,
            text: t("perTable", {
              n: Math.round(s.columns / Math.max(1, s.tables)),
            }),
          }}
          note={[
            t("numeric", { count: s.numeric }),
            t("temporal", { count: s.temporal }),
          ]}
        />
        <Stat
          label={t("links")}
          period={t("linksPeriod")}
          value={s.links}
          format={formatNumber}
          badge={{
            icon: Link2,
            text: tc("tables", { count: s.linked }),
          }}
          note={[
            `${s.tables - s.linked}`,
            t("unlinked", { count: s.tables - s.linked }),
          ]}
        />
      </Summary>

      <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
        <section
          aria-labelledby="largest-title"
          className="rounded-2xl bg-card p-5"
        >
          <h2 id="largest-title" className="text-[15px] text-muted-foreground">
            {t("largestTitle")}
          </h2>
          <p className="mt-4 text-[13px]">
            {t.rich("largestText", {
              name: largest[0]?.name ?? "",
              value: percent(rows(largest[0]), s.rows),
              mono: (chunks) => <span className="font-mono">{chunks}</span>,
            })}
          </p>
          <div className="mt-5 flex justify-between text-xs text-muted-foreground">
            <span>0</span>
            <span className="tabular-nums">
              {t("rowsCount", { value: formatCompact(s.rows) })}
            </span>
          </div>
          <div className="mt-2">
            <CategoryBar
              label={t("rowsShare")}
              total={s.rows}
              format={formatCompact}
              items={segments(largest, s.rows, (count) =>
                t("others", { count }),
              ).map((seg) => ({
                name: seg.name,
                value: seg.rows,
                color: seg.color,
                mono: !seg.other,
              }))}
            />
          </div>
        </section>

        <section
          aria-labelledby="source-title"
          className="rounded-2xl bg-card p-5"
        >
          <h2 id="source-title" className="text-[15px] text-muted-foreground">
            {t("source")}
          </h2>
          <dl className="mt-4 flex flex-col text-[13px]">
            {(
              [
                [t("name"), datasource.name],
                [t("dbms"), "PostgreSQL"],
                [t("access"), t("readOnly")],
                [t("timezone"), snapshot.timezone ?? t("notSet")],
                [
                  t("schemaRead"),
                  datasource.indexed_at
                    ? formatDateTime(datasource.indexed_at)
                    : "—",
                ],
              ] as const
            ).map(([label, value]) => (
              <div
                key={label}
                className="flex justify-between gap-3 border-t border-dashed py-2.5 first:border-t-0"
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="truncate text-right">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section
        aria-labelledby="tables-title"
        className="rounded-2xl bg-card p-5"
      >
        <h2 id="tables-title" className="text-[15px] text-muted-foreground">
          {t("whatInside")}
        </h2>
        <p className="mt-1 text-[13px]">
          {t("whatInsideText", { count: s.tables })}
        </p>
        <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {snapshot.tables.map((t) => (
            <TableCard key={`${t.schema_name}.${t.name}`} table={t} />
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Таблицы по убыванию строк: шесть крупнейших отдельно, остальные одним сегментом. */
function segments(
  largest: TableInfo[],
  total: number,
  othersLabel: (count: number) => string,
) {
  const head = largest.slice(0, TOP).map((t, i) => ({
    name: t.name,
    rows: rows(t),
    color: SEGMENT[i],
    other: false,
  }));
  const rest = total - head.reduce((n, x) => n + x.rows, 0);
  return rest > 0
    ? [
        ...head,
        {
          name: othersLabel(largest.length - TOP),
          rows: rest,
          color: "bg-chart-muted",
          other: true,
        },
      ]
    : head;
}

function TableCard({ table }: { table: TableInfo }) {
  const t = useTranslations("db");
  const router = useRouter();
  function ask() {
    saveDraft("new", t("askDraft", { name: table.name }));
    router.push("/chat");
  }
  return (
    <li className="flex flex-col gap-2 rounded-xl p-4 ring-1 ring-border">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate font-mono text-sm font-medium">
          {table.name}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {t("rowsCount", { value: formatCompact(rows(table)) })}
        </span>
      </div>
      {table.comment && (
        <p className="line-clamp-2 text-[13px] text-muted-foreground">
          {table.comment}
        </p>
      )}
      <p className="flex flex-wrap gap-1">
        {table.columns.slice(0, 5).map((c) => (
          <span
            key={c.name}
            className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]"
          >
            {c.name}
          </span>
        ))}
        {table.columns.length > 5 && (
          <span className="px-1 text-[11px] text-muted-foreground">
            +{table.columns.length - 5}
          </span>
        )}
      </p>
      <Button
        variant="secondary"
        size="sm"
        className="mt-auto w-fit rounded-full"
        onClick={ask}
      >
        <MessageSquareText aria-hidden />
        {t("ask")}
      </Button>
    </li>
  );
}
