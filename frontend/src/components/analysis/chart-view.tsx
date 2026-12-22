"use client";

import { useTranslations } from "next-intl";
import { useId, useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
} from "recharts";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { ChartSpec, QueryResult } from "@/lib/api/types";
import {
  pieData,
  splitAxes,
  SERIES_COLORS,
  shortCategory,
  toChartData,
  truncateLabel,
} from "@/lib/chart";
import {
  formatCompact,
  formatNumber,
  withUnit,
  type ColumnUnit,
} from "@/lib/format";

const axis = { tickLine: false, axisLine: false, tickMargin: 8 } as const;

/** Подписи оси категорий не шире этого: остальное место — столбцам. */
const MAX_CATEGORY_AXIS = 200;

let canvas: HTMLCanvasElement | null = null;
/** Ширина текста подписи оси (12px шрифтом страницы); на сервере — оценка. */
function textWidth(text: string): number {
  if (typeof document === "undefined") return text.length * 7;
  canvas ??= document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return text.length * 7;
  ctx.font = `12px ${getComputedStyle(document.body).fontFamily}`;
  return ctx.measureText(text).width;
}

/**
 * Подписи категорий для горизонтальных столбцов: ФИО сокращаются до
 * инициалов, слишком длинные обрезаются, ширина оси — по самой длинной
 * подписи. Раньше ось была 140px, и длинные имена срезались с обеих сторон.
 */
function categoryAxis(labels: string[]) {
  const short = new Map<string, string>();
  for (const label of labels) {
    let text = shortCategory(label);
    while (textWidth(text) > MAX_CATEGORY_AXIS && text.length > 4)
      text = truncateLabel(text, text.length - 1);
    short.set(label, text);
  }
  const widest = Math.max(0, ...[...short.values()].map(textWidth));
  return {
    width: Math.ceil(widest) + axis.tickMargin + 4,
    format: (v: string) => short.get(v) ?? v,
  };
}

/** График по спецификации бэкенда; null — график не уместен (например, одно число). */
export function ChartView({
  result,
  spec,
  className = "aspect-auto h-80 w-full",
}: {
  result: QueryResult;
  spec: ChartSpec;
  className?: string;
}) {
  const t = useTranslations("chart");
  const data = useMemo(() => toChartData(result, spec), [result, spec]);
  const gradientId = `fill-${useId().replace(/:/g, "")}`;
  if (!data) return null;
  const multi = data.y.length > 1;
  // единицы от агента: «1,2 млрд ₸» на оси, «1 234 567 ₸» в подсказке
  const unitOf = (keys: string[]) =>
    keys.map((k) => data.units[k]).find(Boolean) ?? null;
  const tick = (unit: ColumnUnit | null | undefined) => (v: number) =>
    withUnit(formatCompact(v), unit);
  const tooltipValue = (v: number, key: string) =>
    withUnit(formatNumber(v), key === "x" ? data.xUnit : data.units[key]);
  const valueAxis = (
    <YAxis {...axis} width={72} tickFormatter={tick(unitOf(data.y))} />
  );

  if (spec.type === "pie") {
    const slices = pieData(data);
    const config: ChartConfig = Object.fromEntries(
      slices.map((s, i) => [
        s.name,
        { label: s.name, color: SERIES_COLORS[i % 8] },
      ]),
    );
    return (
      <ChartContainer config={config} className={className}>
        <PieChart accessibilityLayer>
          <ChartTooltip
            content={
              <ChartTooltipContent
                nameKey="name"
                hideLabel
                valueFormatter={(v) =>
                  withUnit(formatNumber(v), data.units[data.y[0]])
                }
              />
            }
          />
          <Pie
            isAnimationActive={false}
            data={slices}
            dataKey="value"
            nameKey="name"
            innerRadius="45%"
            strokeWidth={2}
            stroke="var(--card)" // 2px зазор между секторами цвета поверхности
          >
            {slices.map((s) => (
              <Cell key={s.name} fill={s.fill} />
            ))}
          </Pie>
          <ChartLegend
            itemSorter={null} // порядок легенды = порядок секторов и цветов
            content={<ChartLegendContent nameKey="name" />}
            className="flex-wrap gap-2"
          />
        </PieChart>
      </ChartContainer>
    );
  }

  if (spec.type === "line") {
    // одна серия — площадь с градиентом; несколько — линии без заливки, чтобы не перекрывались
    return (
      <ChartContainer config={data.config} className={className}>
        <AreaChart
          data={data.rows}
          margin={{ left: 4, right: 12, top: 8 }}
          accessibilityLayer
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="var(--color-s0)"
                stopOpacity={0.25}
              />
              <stop
                offset="100%"
                stopColor="var(--color-s0)"
                stopOpacity={0.02}
              />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="x" {...axis} minTickGap={24} />
          {valueAxis}
          <ChartTooltip
            content={
              <ChartTooltipContent
                indicator="line"
                valueFormatter={tooltipValue}
              />
            }
          />
          {multi && (
            <ChartLegend
              itemSorter={null}
              content={
                <ChartLegendContent className="flex-wrap gap-x-4 gap-y-1" />
              }
            />
          )}
          {data.y.map((key) => (
            <Area
              isAnimationActive={false}
              key={key}
              dataKey={key}
              type="monotone"
              stroke={`var(--color-${key})`}
              fill={multi ? "none" : `url(#${gradientId})`}
              strokeWidth={2}
              dot={
                data.rows.length <= 24 ? { r: 3, fill: "var(--card)" } : false
              }
              activeDot={{ r: 5 }}
              connectNulls
            />
          ))}
        </AreaChart>
      </ChartContainer>
    );
  }

  if (spec.type === "scatter") {
    const key = data.y[0];
    return (
      <ChartContainer config={data.config} className={className}>
        <ScatterChart
          margin={{ left: 4, right: 12, top: 8 }}
          accessibilityLayer
        >
          <CartesianGrid />
          <XAxis
            dataKey="x"
            type="number"
            name={spec.x}
            {...axis}
            tickFormatter={tick(data.xUnit)}
          />
          <YAxis
            dataKey={key}
            type="number"
            name={String(data.config[key].label)}
            {...axis}
            width={72}
            tickFormatter={tick(data.units[key])}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent hideLabel valueFormatter={tooltipValue} />
            }
          />
          <Scatter
            isAnimationActive={false}
            data={data.rows}
            fill={`var(--color-${key})`}
          />
        </ScatterChart>
      </ChartContainer>
    );
  }

  // bar: длинные подписи категорий — горизонтальные столбцы
  const horizontal =
    data.rows.length > 6 || data.rows.some((r) => String(r.x).length > 14);
  const categories = categoryAxis(data.rows.map((r) => String(r.x)));
  // серия другого масштаба (штуки рядом с миллионами) — на своей оси;
  // третья шкала не рисуется, чтобы её столбцы не выглядели нулевыми
  const { secondary, hidden } = splitAxes(data);
  const drawn = data.y.filter((k) => !hidden.includes(k));
  const axisOf = (key: string) =>
    secondary.includes(key) ? "secondary" : "primary";
  const primaryTick = tick(unitOf(drawn.filter((k) => !secondary.includes(k))));
  const secondaryTick = tick(unitOf(secondary));
  const chart = (
    <ChartContainer
      config={data.config}
      className={horizontal ? "aspect-auto w-full" : className}
      style={
        horizontal
          ? {
              height: Math.max(
                240,
                data.rows.length * (multi ? 40 : 28) +
                  (secondary.length ? 72 : 48),
              ),
            }
          : undefined
      }
    >
      <BarChart
        data={data.rows}
        layout={horizontal ? "vertical" : "horizontal"}
        margin={{ left: 4, right: 12, top: 8 }}
        barCategoryGap={horizontal ? 4 : "20%"}
        accessibilityLayer
      >
        <CartesianGrid vertical={horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis
              xAxisId="primary"
              type="number"
              {...axis}
              tickFormatter={primaryTick}
            />
            {secondary.length > 0 && (
              <XAxis
                xAxisId="secondary"
                orientation="top"
                type="number"
                {...axis}
                tickFormatter={secondaryTick}
              />
            )}
            <YAxis
              type="category"
              dataKey="x"
              {...axis}
              interval={0} // иначе Recharts прячет каждую вторую подпись
              width={categories.width}
              // своя подпись: штатная Recharts переносит «Калиева Меруерт»
              // на две строки, хотя ширина оси посчитана под одну
              tick={({ x, y, payload }) => (
                <text
                  x={x}
                  y={y}
                  dy={4}
                  textAnchor="end"
                  className="fill-muted-foreground text-xs"
                >
                  {categories.format(String(payload.value))}
                </text>
              )}
            />
          </>
        ) : (
          <>
            <XAxis dataKey="x" {...axis} interval={0} />
            <YAxis
              yAxisId="primary"
              {...axis}
              width={72}
              tickFormatter={primaryTick}
            />
            {secondary.length > 0 && (
              <YAxis
                yAxisId="secondary"
                orientation="right"
                {...axis}
                width={72} // «800 тыс. ₸» не обрезается
                tickFormatter={secondaryTick}
              />
            )}
          </>
        )}
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent valueFormatter={tooltipValue} />}
        />
        {multi && (
          <ChartLegend
            itemSorter={null}
            content={
              <ChartLegendContent className="flex-wrap gap-x-4 gap-y-1" />
            }
          />
        )}
        {drawn.map((key) => (
          <Bar
            isAnimationActive={false}
            key={key}
            dataKey={key}
            {...(horizontal
              ? { xAxisId: axisOf(key) }
              : { yAxisId: axisOf(key) })}
            fill={`var(--color-${key})`}
            radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]}
            maxBarSize={48}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
  if (!hidden.length) return chart;
  return (
    <div>
      {chart}
      <p className="mt-2 text-center text-xs text-muted-foreground">
        {t("hidden", {
          names: hidden.map((k) => String(data.config[k].label)).join(", "),
        })}
      </p>
    </div>
  );
}
