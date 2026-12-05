import { describe, expect, it } from "vitest";

import {
  secondarySeries,
  splitAxes,
  shortCategory,
  truncateLabel,
  type ChartData,
} from "./chart";

describe("подписи категорий", () => {
  it("сокращает ФИО до инициалов", () => {
    expect(shortCategory("Вишнякова Наталья Эдуардовна")).toBe(
      "Вишнякова Н. Э.",
    );
    expect(shortCategory("Ибраев Арман")).toBe("Ибраев Арман");
    expect(shortCategory("Северо-Казахстанская область")).toBe(
      "Северо-Казахстанская область",
    );
    expect(shortCategory("Товары для дома")).toBe("Товары для дома");
  });

  it("обрезает длинные подписи", () => {
    expect(truncateLabel("Карагандинская область", 12)).toBe("Карагандинс…");
    expect(truncateLabel("Алматы", 12)).toBe("Алматы");
  });
});

describe("secondarySeries", () => {
  const data = (rows: Record<string, number>[]): ChartData => ({
    rows: rows.map((r) => ({ x: "a", ...r })),
    config: {},
    x: "x",
    y: Object.keys(rows[0]),
    units: {},
  });

  it("выносит на вторую ось серию другого масштаба", () => {
    expect(secondarySeries(data([{ s0: 120, s1: 8e8 }]))).toEqual(["s0"]);
  });

  it("не смешивает на второй оси разные единицы", () => {
    const d = data([{ s0: 1.3e10, s1: 6.6e5, s2: 5.1 }]);
    d.units = { s0: "money", s1: "money", s2: "percent" };
    expect(splitAxes(d)).toEqual({ secondary: ["s1"], hidden: ["s2"] });
  });

  it("оставляет сопоставимые серии на одной оси", () => {
    expect(secondarySeries(data([{ s0: 100, s1: 900 }]))).toEqual([]);
  });
});
