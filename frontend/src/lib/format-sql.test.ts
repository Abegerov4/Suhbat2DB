import { describe, expect, it } from "vitest";

import { formatSql } from "./format-sql";

const lines = (...l: string[]) => l.join("\n");

describe("formatSql", () => {
  it("разбивает однострочный запрос по предложениям и колонкам", () => {
    const sql =
      "SELECT r.name AS region, sum(o.total_amount) AS revenue FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.status <> 'cancelled' AND o.created_at >= '2025-01-01' GROUP BY r.name ORDER BY revenue DESC LIMIT 5";
    expect(formatSql(sql)).toBe(
      lines(
        "SELECT",
        "  r.name AS region,",
        "  sum(o.total_amount) AS revenue",
        "FROM orders o",
        "  JOIN customers c ON c.id = o.customer_id",
        "WHERE o.status <> 'cancelled'",
        "  AND o.created_at >= '2025-01-01'",
        "GROUP BY r.name",
        "ORDER BY revenue DESC",
        "LIMIT 5",
      ),
    );
  });

  it("не трогает функции, FILTER, окна, литералы и BETWEEN", () => {
    const sql =
      "SELECT extract(YEAR FROM o.created_at) AS y, sum(o.total) FILTER (WHERE o.channel = 'online' AND o.total > 0) AS online, avg(o.total) OVER (ORDER BY o.id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS ma, 'from where' AS t FROM orders o WHERE o.total BETWEEN 1 AND 10 OR o.id = 1";
    expect(formatSql(sql)).toBe(
      lines(
        "SELECT",
        "  extract(YEAR FROM o.created_at) AS y,",
        "  sum(o.total) FILTER (WHERE o.channel = 'online' AND o.total > 0) AS online,",
        "  avg(o.total) OVER (ORDER BY o.id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS ma,",
        "  'from where' AS t",
        "FROM orders o",
        "WHERE o.total BETWEEN 1 AND 10",
        "  OR o.id = 1",
      ),
    );
  });

  it("выносит CTE и подзапросы в блоки с отступом", () => {
    const sql =
      "WITH sales AS (SELECT m.region_id, sum(o.total_amount) AS revenue FROM orders o JOIN managers m ON m.id = o.manager_id GROUP BY m.region_id), refunds AS (SELECT o.manager_id, sum(rt.amount) AS refunded FROM returns rt JOIN orders o ON o.id = rt.order_id WHERE NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id) GROUP BY o.manager_id) SELECT r.name, s.revenue FROM regions r LEFT JOIN sales s ON s.region_id = r.id";
    expect(formatSql(sql)).toBe(
      lines(
        "WITH sales AS (",
        "  SELECT",
        "    m.region_id,",
        "    sum(o.total_amount) AS revenue",
        "  FROM orders o",
        "    JOIN managers m ON m.id = o.manager_id",
        "  GROUP BY m.region_id",
        "),",
        "refunds AS (",
        "  SELECT",
        "    o.manager_id,",
        "    sum(rt.amount) AS refunded",
        "  FROM returns rt",
        "    JOIN orders o ON o.id = rt.order_id",
        "  WHERE NOT EXISTS (",
        "    SELECT 1",
        "    FROM payments p",
        "    WHERE p.order_id = o.id",
        "  )",
        "  GROUP BY o.manager_id",
        ")",
        "SELECT",
        "  r.name,",
        "  s.revenue",
        "FROM regions r",
        "  LEFT JOIN sales s ON s.region_id = r.id",
      ),
    );
  });

  it("сдвигает подзапрос среди колонок глубже колонок", () => {
    const sql =
      "SELECT o.id, EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id) AS paid FROM orders o";
    expect(formatSql(sql)).toBe(
      lines(
        "SELECT",
        "  o.id,",
        "  EXISTS (",
        "    SELECT 1",
        "    FROM payments p",
        "    WHERE p.order_id = o.id",
        "  ) AS paid",
        "FROM orders o",
      ),
    );
  });

  it("оставляет короткие и уже отформатированные запросы", () => {
    expect(formatSql("SELECT 1")).toBe("SELECT 1");
    const multi = "SELECT a\nFROM t WHERE x = 1";
    expect(formatSql(multi)).toBe(multi);
  });
});
