"use client";

import { motion } from "motion/react";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import type { Insights } from "@/lib/api/types";
import { formatCompact, formatNumber, plural } from "@/lib/format";
import { DUR, EASE_OUT, STAGGER } from "@/lib/motion-tokens";

import { CategoryBar, delta, SEGMENT, Stat, Summary } from "./summary";

const tenge = (v: number) => `${formatCompact(v)} ₸`;

const CHANNEL: Record<string, string> = { online: "Онлайн", store: "Магазин" };
const PAYMENT: Record<string, string> = {
  card: "Карта",
  kaspi_qr: "Kaspi QR",
  cash: "Наличные",
  bank_transfer: "Перевод",
};

const MONTHS = [
  "янв",
  "фев",
  "мар",
  "апр",
  "май",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
];
const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-");
  return `${MONTHS[Number(m) - 1]} ${y.slice(2)}`;
};

const chartConfig = {
  value: { label: "Выручка", color: "var(--chart-muted)" },
} satisfies ChartConfig;

/** Изменение в штуках или тенге к прошлому периоду: «+1 245», «−3,2 млн ₸». */
function diff(current: number, previous: number, fmt: (v: number) => string) {
  const d = current - previous;
  return [
    `${d >= 0 ? "+" : "−"}${fmt(Math.abs(d))}`,
    d >= 0 ? "good" : "bad",
  ] as const;
}

/** Продажи для всей команды: выручка, заказы, товары и регионы из самих данных. */
export function SalesOverview({ data }: { data?: Insights }) {
  if (!data?.kpi)
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    );
  const k = data.kpi;
  const days = data.period_days;
  const vs = `к прошлым ${days} ${plural(days, ["дню", "дням", "дням"])}`;
  const revenueDiff = diff(k.revenue, k.revenue_prev, tenge);
  const ordersDiff = diff(k.orders, k.orders_prev, formatNumber);
  const checkDiff = diff(k.avg_check, k.avg_check_prev, tenge);
  const customersDiff = diff(
    k.new_customers,
    k.new_customers_prev,
    formatNumber,
  );
  const channelsTotal = data.channels.reduce((n, c) => n + c.value, 0);
  const paymentsTotal = data.payments.reduce((n, c) => n + c.value, 0);
  const categoriesTotal = data.categories.reduce((n, c) => n + c.value, 0);
  const topCategories = data.categories.slice(0, SEGMENT.length);
  const restCategories =
    categoriesTotal - topCategories.reduce((n, c) => n + c.value, 0);
  const regionMax = Math.max(1, ...data.regions.map((r) => r.value));

  return (
    <div className="flex flex-col gap-3">
      <Summary label="Сводка продаж">
        <Stat
          label="Выручка"
          period={`последние ${days} ${plural(days, ["день", "дня", "дней"])}`}
          value={k.revenue}
          format={tenge}
          badge={delta(k.revenue, k.revenue_prev)}
          note={[revenueDiff[0], vs, false, revenueDiff[1]]}
        />
        <Stat
          label="Заказы"
          period="без отменённых"
          value={k.orders}
          format={formatNumber}
          badge={delta(k.orders, k.orders_prev)}
          note={[ordersDiff[0], vs, false, ordersDiff[1]]}
        />
        <Stat
          label="Средний чек"
          period="выручка на заказ"
          value={k.avg_check}
          format={tenge}
          badge={delta(k.avg_check, k.avg_check_prev)}
          note={[checkDiff[0], vs, false, checkDiff[1]]}
        />
        <Stat
          label="Новые клиенты"
          period="зарегистрировались"
          value={k.new_customers}
          format={formatNumber}
          badge={delta(k.new_customers, k.new_customers_prev)}
          note={[customersDiff[0], vs, false, customersDiff[1]]}
        />
      </Summary>

      <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
        <section
          aria-labelledby="monthly-title"
          className="rounded-2xl bg-card p-5"
        >
          <h2 id="monthly-title" className="text-[15px] text-muted-foreground">
            Выручка по месяцам
          </h2>
          <p className="mt-4 text-[13px]">
            За последний месяц —{" "}
            <span className="font-medium">
              {tenge(data.monthly.at(-1)?.value ?? 0)}
            </span>
            {data.monthly.at(-1) && data.data_until && (
              <span className="text-muted-foreground">
                {" "}
                · данные до{" "}
                {new Date(data.data_until).toLocaleDateString("ru-RU")}
              </span>
            )}
          </p>
          <ChartContainer
            config={chartConfig}
            className="mt-4 aspect-auto h-64 w-full"
          >
            <BarChart
              data={data.monthly.map((m) => ({
                ...m,
                label: monthLabel(m.name),
              }))}
              margin={{ left: 4, right: 8, top: 8 }}
              accessibilityLayer
            >
              <CartesianGrid vertical={false} strokeDasharray="4 4" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={10}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={56}
                tickFormatter={(v: number) => formatCompact(v)}
              />
              <ChartTooltip
                cursor={{ fill: "var(--muted)" }}
                content={({ active, payload }) => {
                  const m = payload?.[0]?.payload as
                    { label: string; value: number } | undefined;
                  if (!active || !m) return null;
                  return (
                    <div className="rounded-lg bg-popover p-2.5 text-xs shadow-[0_8px_24px_rgb(0_0_0/8%)] ring-1 ring-border">
                      <p className="text-muted-foreground">{m.label}</p>
                      <p className="font-medium tabular-nums">
                        {tenge(m.value)}
                      </p>
                    </div>
                  );
                }}
              />
              {/* последний месяц — акцентом, остальные нейтральные */}
              <Bar
                dataKey="value"
                radius={[6, 6, 2, 2]}
                maxBarSize={36}
                animationDuration={900}
                animationEasing="ease-out"
              >
                {data.monthly.map((m, i) => (
                  <Cell
                    key={m.name}
                    fill={
                      i === data.monthly.length - 1
                        ? "var(--brand)"
                        : "var(--chart-muted)"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        </section>

        <section
          aria-labelledby="channels-title"
          className="flex flex-col gap-5 rounded-2xl bg-card p-5"
        >
          <div>
            <h2
              id="channels-title"
              className="text-[15px] text-muted-foreground"
            >
              Каналы продаж
            </h2>
            <div className="mt-4">
              <CategoryBar
                narrow
                label="Доли каналов в выручке"
                total={channelsTotal}
                format={tenge}
                items={data.channels.map((c, i) => ({
                  name: CHANNEL[c.name] ?? c.name,
                  value: c.value,
                  color: SEGMENT[i],
                }))}
              />
            </div>
          </div>
          <div>
            <h3 className="text-[15px] text-muted-foreground">
              Способы оплаты
            </h3>
            <div className="mt-4">
              <CategoryBar
                narrow
                label="Доли способов оплаты"
                total={paymentsTotal}
                format={tenge}
                items={data.payments.map((p, i) => ({
                  name: PAYMENT[p.name] ?? p.name,
                  value: p.value,
                  color: SEGMENT[(i + 2) % SEGMENT.length],
                }))}
              />
            </div>
          </div>
          <p className="mt-auto border-t border-dashed pt-3 text-[13px] text-muted-foreground">
            Возвраты:{" "}
            <span className="font-medium text-foreground">
              {tenge(k.returns)}
            </span>{" "}
            ·{" "}
            {k.revenue
              ? ((k.returns / k.revenue) * 100).toFixed(1).replace(".", ",")
              : 0}
            % выручки
          </p>
        </section>
      </div>

      <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
        <section
          aria-labelledby="categories-title"
          className="rounded-2xl bg-card p-5"
        >
          <h2
            id="categories-title"
            className="text-[15px] text-muted-foreground"
          >
            Категории товаров
          </h2>
          <p className="mt-4 text-[13px]">
            Больше всего выручки даёт категория «
            <span className="font-medium">{data.categories[0]?.name}</span>»
          </p>
          <div className="mt-5">
            <CategoryBar
              label="Доли категорий в выручке"
              total={categoriesTotal}
              format={tenge}
              items={[
                ...topCategories.map((c, i) => ({
                  name: c.name,
                  value: c.value,
                  color: SEGMENT[i],
                })),
                ...(restCategories > 0
                  ? [
                      {
                        name: `Остальные ${data.categories.length - topCategories.length}`,
                        value: restCategories,
                        color: "bg-chart-muted",
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </section>

        <section
          aria-labelledby="regions-title"
          className="rounded-2xl bg-card p-5"
        >
          <h2 id="regions-title" className="text-[15px] text-muted-foreground">
            Регионы
          </h2>
          <p className="mt-4 text-[13px] text-muted-foreground">
            по адресу клиента
          </p>
          <ol className="mt-4 flex flex-col gap-3">
            {data.regions.map((r, i) => (
              <li key={r.name} className="text-[13px]">
                <div className="flex justify-between gap-3">
                  <span className="truncate">{r.name}</span>
                  <span className="tabular-nums">{tenge(r.value)}</span>
                </div>
                <span className="mt-1.5 block h-1 overflow-hidden rounded-sm bg-muted">
                  <motion.span
                    className={
                      i === 0
                        ? "block h-full origin-left rounded-sm bg-brand"
                        : "block h-full origin-left rounded-sm bg-chart-muted"
                    }
                    style={{ width: `${(r.value / regionMax) * 100}%` }}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{
                      duration: DUR.page,
                      ease: EASE_OUT,
                      delay: i * STAGGER.rows,
                    }}
                  />
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section
        aria-labelledby="products-title"
        className="overflow-hidden rounded-2xl bg-card"
      >
        <div className="p-5 pb-3">
          <h2 id="products-title" className="text-[15px] text-muted-foreground">
            Топ-5 товаров
          </h2>
          <p className="mt-4 text-[13px]">
            По выручке за последние {days}{" "}
            {plural(days, ["день", "дня", "дней"])}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="w-full px-5 py-2.5 font-medium">Товар</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap max-sm:hidden">
                  Категория
                </th>
                <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                  Продано, шт.
                </th>
                <th className="px-5 py-2.5 text-right font-medium">Выручка</th>
              </tr>
            </thead>
            <tbody>
              {data.top_products.map((p, i) => (
                <motion.tr
                  key={p.name}
                  className="border-t"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: DUR.enter,
                    ease: EASE_OUT,
                    delay: 0.2 + i * STAGGER.rows,
                  }}
                >
                  <td className="max-w-0 px-5 py-3">
                    <span className="flex items-center gap-3">
                      <span className="w-4 shrink-0 font-mono text-xs text-muted-foreground">
                        {i + 1}
                      </span>
                      <span className="truncate font-medium">{p.name}</span>
                    </span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-muted-foreground max-sm:hidden">
                    {p.group}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {formatNumber(p.count ?? 0)}
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap tabular-nums">
                    {tenge(p.value)}
                    <span className="ml-2 text-xs text-muted-foreground">
                      {categoriesTotal
                        ? Math.round((p.value / categoriesTotal) * 100)
                        : 0}
                      %
                    </span>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
