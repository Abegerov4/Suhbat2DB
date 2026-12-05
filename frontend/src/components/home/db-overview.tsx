"use client";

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
  plural,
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
          {datasource.status === "indexing"
            ? "База индексируется"
            : "Не удалось проиндексировать базу"}
        </AlertTitle>
        <AlertDescription>
          {datasource.error ??
            "Обзор появится, когда система прочитает схему базы."}
        </AlertDescription>
      </Alert>
    );
  if (schema.isError)
    return (
      <Alert variant="destructive">
        <AlertTitle>Не удалось загрузить схему</AlertTitle>
        <AlertDescription>{schema.error.message}</AlertDescription>
      </Alert>
    );

  const snapshot = schema.data!;
  const s = summary(snapshot);
  const largest = [...snapshot.tables].sort((a, b) => rows(b) - rows(a));

  return (
    <div className="flex flex-col gap-3">
      <Summary label="Сводка по базе">
        <Stat
          label="Таблиц"
          period="доступно ассистенту"
          value={s.tables}
          format={formatNumber}
          badge={{ icon: Table2, text: "проиндексированы" }}
          note={[`${s.described} из ${s.tables}`, "с описанием"]}
        />
        <Stat
          label="Строк"
          period="оценка PostgreSQL"
          value={s.rows}
          format={formatCompact}
          badge={{
            icon: Rows3,
            text: `${percent(rows(largest[0]), s.rows)}% в одной`,
          }}
          note={[largest[0]?.name ?? "—", "— самая большая", true]}
        />
        <Stat
          label="Столбцов"
          period="во всех таблицах"
          value={s.columns}
          format={formatNumber}
          badge={{
            icon: Columns3,
            text: `≈${Math.round(s.columns / Math.max(1, s.tables))} на таблицу`,
          }}
          note={[`${s.numeric} числовых`, `и ${s.temporal} с датой`]}
        />
        <Stat
          label="Связей"
          period="внешних ключей"
          value={s.links}
          format={formatNumber}
          badge={{
            icon: Link2,
            text: `${s.linked} ${plural(s.linked, ["таблица", "таблицы", "таблиц"])}`,
          }}
          note={[
            `${s.tables - s.linked}`,
            plural(s.tables - s.linked, [
              "таблица без ссылок",
              "таблицы без ссылок",
              "таблиц без ссылок",
            ]),
          ]}
        />
      </Summary>

      <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
        <section
          aria-labelledby="largest-title"
          className="rounded-2xl bg-card p-5"
        >
          <h2 id="largest-title" className="text-[15px] text-muted-foreground">
            Крупнейшие таблицы
          </h2>
          <p className="mt-4 text-[13px]">
            Больше всего строк в таблице{" "}
            <span className="font-mono">{largest[0]?.name}</span> —{" "}
            {percent(rows(largest[0]), s.rows)}% всех данных
          </p>
          <div className="mt-5 flex justify-between text-xs text-muted-foreground">
            <span>0</span>
            <span className="tabular-nums">{formatCompact(s.rows)} строк</span>
          </div>
          <div className="mt-2">
            <CategoryBar
              label="Доли таблиц в общем числе строк"
              total={s.rows}
              format={formatCompact}
              items={segments(largest, s.rows).map((seg) => ({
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
            Об источнике
          </h2>
          <dl className="mt-4 flex flex-col text-[13px]">
            {(
              [
                ["Название", datasource.name],
                ["СУБД", "PostgreSQL"],
                ["Доступ", "только чтение"],
                ["Часовой пояс", snapshot.timezone ?? "не указан"],
                [
                  "Схема прочитана",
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
          Что есть в базе
        </h2>
        <p className="mt-1 text-[13px]">
          {s.tables} {plural(s.tables, ["таблица", "таблицы", "таблиц"])}.
          Спросите ассистента о любой из них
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
function segments(largest: TableInfo[], total: number) {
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
          name: `Остальные ${largest.length - TOP}`,
          rows: rest,
          color: "bg-chart-muted",
          other: true,
        },
      ]
    : head;
}

function TableCard({ table }: { table: TableInfo }) {
  const router = useRouter();
  function ask() {
    saveDraft("new", `Покажи 10 строк из таблицы ${table.name}`);
    router.push("/chat");
  }
  return (
    <li className="flex flex-col gap-2 rounded-xl p-4 ring-1 ring-border">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate font-mono text-sm font-medium">
          {table.name}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {formatCompact(rows(table))} строк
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
        Спросить
      </Button>
    </li>
  );
}
