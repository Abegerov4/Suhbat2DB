import { describe, expect, it } from "vitest";

import { columnTitle, formatValue, isNumericColumn } from "./format";

const NBSP = " ";

describe("подписи и единицы столбцов", () => {
  it("берёт подпись агента и убирает из неё знак единицы", () => {
    expect(
      columnTitle({
        name: "avg_check",
        type: "numeric",
        label: "Средний чек, ₸",
        unit: "money",
      }),
    ).toBe("Средний чек");
    expect(
      columnTitle({
        name: "orders",
        type: "int8",
        label: "Заказов",
        unit: "count",
      }),
    ).toBe("Заказов");
    expect(columnTitle({ name: "revenue", type: "numeric" })).toBe("revenue");
  });

  it("добавляет ₸ и % к значениям", () => {
    expect(
      formatValue("1234.5", { name: "r", type: "numeric", unit: "money" }),
    ).toBe(`1${NBSP}234,5${NBSP}₸`);
    expect(
      formatValue(38.5, { name: "p", type: "numeric", unit: "percent" }),
    ).toBe(`38,5${NBSP}%`);
    expect(formatValue(42, { name: "n", type: "int8", unit: "count" })).toBe(
      "42",
    );
    expect(formatValue(null, { name: "n", type: "int8", unit: "money" })).toBe(
      "—",
    );
  });

  it("без единицы работает как раньше", () => {
    expect(formatValue("Алматы", { name: "region", type: "text" })).toBe(
      "Алматы",
    );
    expect(isNumericColumn({ name: "x", type: "text", unit: "money" })).toBe(
      true,
    );
  });
});
