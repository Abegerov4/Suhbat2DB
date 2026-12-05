from typing import Any

import pytest

from app.agent.charts import choose_chart
from app.agent.nodes import ungrounded_numbers
from app.schemas.agent import ColumnMeta, QueryResult


def result(columns: list[tuple[str, str]], rows: list[list[Any]]) -> QueryResult:
    return QueryResult(
        columns=[ColumnMeta(name=n, type=t) for n, t in columns],
        rows=rows,
        row_count=len(rows),
        truncated=False,
        duration_ms=1,
    )


@pytest.mark.parametrize(
    ("columns", "rows", "expected"),
    [
        ([("n", "int8")], [[1]], None),  # одно число
        (
            [("month", "date"), ("revenue", "numeric")],
            [["2026-01-01", 1], ["2026-02-01", 2]],
            "line",
        ),
        ([("region", "text"), ("revenue", "numeric")], [["A", 1], ["B", 2], ["C", 3]], "bar"),
        ([("region", "text"), ("revenue", "numeric")], [[str(i), i] for i in range(1, 10)], "bar"),
        ([("region", "text"), ("delta", "numeric")], [["A", -1], ["B", 2]], "bar"),
        ([("region", "text"), ("revenue", "numeric")], [[str(i), i] for i in range(40)], None),
        ([("name", "text"), ("city", "text")], [["a", "b"], ["c", "d"]], None),
        ([("price", "numeric"), ("cost", "numeric")], [[1, 2], [3, 4]], "scatter"),
        ([("x", "int4")], [[1], [2]], None),
    ],
)
def test_choose_chart(
    columns: list[tuple[str, str]], rows: list[list[Any]], expected: str | None
) -> None:
    chart = choose_chart(result(columns, rows))
    assert (chart.type if chart else None) == expected


THREE = [["A", 1], ["B", 2], ["C", 3]]


@pytest.mark.parametrize(
    ("sql", "expected"),
    [
        ("SELECT r.name AS region, sum(o.total) AS revenue FROM o GROUP BY 1", "pie"),
        ("SELECT channel AS region, count(*) AS revenue FROM o GROUP BY 1", "pie"),
        # средний чек и доля — не части целого
        ("SELECT channel AS region, avg(total) AS revenue FROM o GROUP BY 1", "bar"),
        ("SELECT channel AS region, 100.0 * sum(a) / sum(b) AS revenue FROM o GROUP BY 1", "bar"),
        # сумма, посчитанная в CTE
        (
            "WITH t AS (SELECT c, sum(total) AS s FROM o GROUP BY c) "
            "SELECT t.c AS region, t.s AS revenue FROM t",
            "pie",
        ),
        ("SELECT a AS region, sum(x) AS revenue FROM o UNION SELECT b, 1 FROM p", "bar"),
        ("not sql at all (", "bar"),
        (None, "bar"),
    ],
)
def test_pie_only_for_parts_of_a_whole(sql: str | None, expected: str) -> None:
    columns = [("region", "text"), ("revenue", "numeric")]
    chart = choose_chart(result(columns, THREE), sql=sql)
    assert chart is not None and chart.type == expected


def test_ungrounded_numbers() -> None:
    r = result([("region", "text"), ("revenue", "numeric")], [["A", 1489214330], ["B", 12.5]])
    assert ungrounded_numbers("Выручка 1 489 214 330 ₸", r) == []
    assert ungrounded_numbers("Выручка 9 999 999 ₸", r) == ["9999999"]


def test_ungrounded_numbers_accepts_totals_counts_and_rounding() -> None:
    r = result(
        [("region", "text"), ("revenue", "numeric")],
        [["A", 1489214330], ["B", 510785670], ["C", True]],
    )
    assert ungrounded_numbers("Всего 2 000 000 000 ₸", r) == []  # сумма по столбцу
    assert ungrounded_numbers("Около 1 489 000 000 ₸", r) == []  # округление
    assert ungrounded_numbers("Лидер — 1 600 000 000 ₸", r) == ["1600000000"]
    assert ungrounded_numbers("В 2025 году заказов 12", r) == []  # короткие числа не проверяются
    many = result([("name", "text")], [["x"] for _ in range(12345)])
    assert ungrounded_numbers("Найдено 12 345 строк", many) == []  # число строк
