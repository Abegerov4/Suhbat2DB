/**
 * QueryResult + ChartSpec → данные для Recharts. Тип графика выбирает бэкенд
 * (agent/charts.py); здесь только приведение типов и цвета серий.
 */
import type { ChartConfig } from "@/components/ui/chart";

import type { ChartSpec, QueryResult } from "./api/types";
import {
  currentIntlLocale,
  columnTitle,
  isNumericType,
  isTemporalType,
  type ColumnUnit,
} from "./format";

/** Порядок цветов фиксирован: цвет следует за серией, а не за её рангом. */
export const SERIES_COLORS = Array.from(
  { length: 8 },
  (_, i) => `var(--chart-${i + 1})`,
);

export type ChartData = {
  rows: Record<string, string | number | null>[];
  config: ChartConfig;
  x: string;
  y: string[];
  /** Смысл значений серии (деньги, проценты) — для подписей осей и подсказки. */
  units: Record<string, ColumnUnit | null | undefined>;
  /** Смысл значений оси X (для scatter). */
  xUnit?: ColumnUnit | null;
};

/** Ключ серии для CSS-переменной --color-<key>: имена столбцов бывают кириллическими. */
export const seriesKey = (index: number) => `s${index}`;

export function toChartData(
  result: QueryResult,
  spec: ChartSpec,
): ChartData | null {
  const index = new Map(result.columns.map((c, i) => [c.name, i]));
  const xi = index.get(spec.x);
  const ys = spec.y.filter((name) => {
    const i = index.get(name);
    return i !== undefined && isNumericType(result.columns[i].type);
  });
  if (xi === undefined || ys.length === 0 || spec.type === "none") return null;

  const xType = result.columns[xi].type;
  const rows = result.rows.map((row) => {
    const point: Record<string, string | number | null> = {
      // у scatter ось X числовая, у остальных — подписи категорий или дат
      x: spec.type === "scatter" ? Number(row[xi]) : formatX(row[xi], xType),
    };
    ys.forEach((name, k) => {
      const v = row[index.get(name)!];
      point[seriesKey(k)] = v === null ? null : Number(v);
    });
    return point;
  });

  const config: ChartConfig = {};
  const units: ChartData["units"] = {};
  ys.forEach((name, k) => {
    const column = result.columns[index.get(name)!];
    config[seriesKey(k)] = {
      label: columnTitle(column),
      color: SERIES_COLORS[k % SERIES_COLORS.length],
    };
    units[seriesKey(k)] = column.unit;
  });
  return {
    rows,
    config,
    x: "x",
    y: ys.map((_, k) => seriesKey(k)),
    units,
    xUnit: result.columns[xi].unit,
  };
}

function formatX(value: unknown, type: string): string {
  if (value === null || value === undefined) return "—";
  if (isTemporalType(type) && typeof value === "string") {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      const monthStart = d.getUTCDate() === 1 && d.getUTCHours() === 0;
      return d.toLocaleDateString(currentIntlLocale(), {
        timeZone: "UTC",
        ...(monthStart
          ? { month: "short", year: "numeric" }
          : { day: "numeric", month: "short", year: "2-digit" }),
      });
    }
  }
  return String(value);
}

/** Для pie: каждый сектор — отдельная категория со своим цветом слота. */
export function pieData(data: ChartData) {
  const key = data.y[0];
  return data.rows.map((row, i) => ({
    name: String(row.x),
    value: Number(row[key] ?? 0),
    fill: SERIES_COLORS[i % SERIES_COLORS.length],
  }));
}

/** CSV с BOM: Excel корректно открывает кириллицу. */
export function toCsv(result: QueryResult): string {
  const escape = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    result.columns.map((c) => escape(c.name)).join(","),
    ...result.rows.map((r) => r.map(escape).join(",")),
  ];
  return "﻿" + lines.join("\n");
}

/** Таблица как TSV: вставляется в Excel и Google Sheets по ячейкам. */
export function toTsv(result: QueryResult): string {
  const cell = (v: unknown) =>
    v === null || v === undefined
      ? ""
      : (typeof v === "object" ? JSON.stringify(v) : String(v)).replace(
          /[\t\n]/g,
          " ",
        );
  return [
    result.columns.map((c) => cell(c.name)).join("\t"),
    ...result.rows.map((r) => r.map(cell).join("\t")),
  ].join("\n");
}

/**
 * Короткая подпись категории для оси: ФИО из трёх слов → «Фамилия И. О.».
 * Полное значение остаётся в подсказке при наведении.
 */
export function shortCategory(label: string): string {
  const words = label.trim().split(/\s+/);
  const isName =
    words.length === 3 &&
    words.every((w) => /^[А-ЯЁӘҒҚҢӨҰҮҺІ][а-яёәғқңөұүһі-]+$/u.test(w));
  return isName ? `${words[0]} ${words[1][0]}. ${words[2][0]}.` : label;
}

/** Обрезка подписи до max символов с многоточием. */
export function truncateLabel(label: string, max: number): string {
  return label.length > max ? label.slice(0, max - 1).trimEnd() + "…" : label;
}

/**
 * Серии в разных масштабах (заказы в штуках и выручка в миллионах) на одной
 * шкале: меньшая превращается в невидимую полоску. Такие серии уходят на вторую
 * ось — если максимумы различаются больше чем в 20 раз. На второй оси остаются
 * только серии одной единицы (иначе у оси не было бы смысла: «тыс. ₸» и «%»);
 * серии с третьей шкалой не рисуются (hidden) — их значения есть в таблице.
 */
export function splitAxes(data: ChartData): {
  secondary: string[];
  hidden: string[];
} {
  if (data.y.length < 2) return { secondary: [], hidden: [] };
  const peak = (key: string) =>
    Math.max(0, ...data.rows.map((r) => Math.abs(Number(r[key] ?? 0))));
  const top = Math.max(...data.y.map(peak));
  if (top === 0) return { secondary: [], hidden: [] };
  const small = data.y
    .filter((key) => peak(key) * 20 < top)
    .sort((a, b) => peak(b) - peak(a));
  if (!small.length) return { secondary: [], hidden: [] };
  const unit = data.units[small[0]] ?? null;
  const tallest = peak(small[0]);
  // одна шкала на второй оси: та же единица и сопоставимый масштаб
  const fits = (key: string) =>
    (data.units[key] ?? null) === unit && peak(key) * 20 >= tallest;
  return {
    secondary: small.filter(fits),
    hidden: small.filter((key) => !fits(key)),
  };
}

/** Ключи серий для второй оси (см. splitAxes). */
export const secondarySeries = (data: ChartData): string[] =>
  splitAxes(data).secondary;
