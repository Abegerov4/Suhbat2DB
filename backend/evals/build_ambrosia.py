"""Сборка набора ambrosia из тестовой части AMBROSIA (Saparina, Lapata, NeurIPS 2024), DIP-45.

Внешняя проверка уточнений: вопросы, разметка и базы написаны не автором диплома.

1. Неоднозначный вопрос AMBROSIA (scope / attachment / vague) → вопрос в формате
   ambiguous_ru: трактовки — однозначные переформулировки из того же CSV с их эталонным SQL,
   answer_to_clarification — сама переформулировка (что «имел в виду» пользователь),
   задуманная трактовка (target) выбирается случайно с фиксированным seed.
2. Однозначные переформулировки берутся и как отдельные ясные вопросы — для доли
   лишних уточнений (over-clarification).
3. Базы SQLite переносятся в PostgreSQL (evals.benchdb), эталон переводится sqlglot-ом;
   вопрос остаётся, только если КАЖДЫЙ его эталон даёт в SQLite и PostgreSQL одинаковый
   результат (как в evals.build_benchmarks).

Авторы просят не выкладывать AMBROSIA на GitHub, поэтому и исходные данные, и собранный
набор лежат в evals/data/ambrosia (не в git). Скачивание — см. EVALS.md, раздел DIP-45.

    cd backend && uv run python -m evals.build_ambrosia --ambiguous 12 --clear 5
"""

import argparse
import asyncio
import csv
import functools
import hashlib
import json
import random
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import asyncpg
from dotenv import load_dotenv
from sqlglot import exp, parse_one

from evals.benchdb import load_file
from evals.build_benchmarks import to_postgres
from evals.metrics import has_order_by, results_equal
from evals.paths import AMBROSIA, ROOT, target_url

SEED = 2026
TYPES = ("scope", "attachment", "vague")
OUT = {"test": "ambrosia_subset.jsonl", "few_shot_examples": "ambrosia_dev.jsonl"}


def database_for(db_file: str) -> str:
    """Имена баз AMBROSIA повторяются в разных доменах — имя БД по хэшу пути."""
    return "amb_" + hashlib.sha1(db_file.encode()).hexdigest()[:12]


def sqlite_file(db_file: str) -> Path:
    return AMBROSIA / db_file  # db_file в CSV: data/<тип>/<домен>/<база>/<база>.sqlite


def read_rows(split: str = "test") -> list[dict[str, str]]:
    csv.field_size_limit(10**9)
    with (AMBROSIA / "data" / "ambrosia.csv").open(encoding="utf-8") as f:
        return [r for r in csv.DictReader(f) if r["split"] == split]


def group(rows: list[dict[str, str]]) -> list[dict[str, Any]]:
    """Неоднозначный вопрос + его однозначные переформулировки."""
    interp: dict[tuple[str, str], list[dict[str, str]]] = defaultdict(list)
    for r in rows:
        if r["is_ambiguous"] == "False":
            interp[(r["ambig_question"], r["db_file"])].append(r)
    groups = []
    for r in rows:
        if r["is_ambiguous"] != "True":
            continue
        parts = sorted(interp[(r["question"], r["db_file"])], key=lambda x: x["question"])
        if len(parts) >= 2:
            groups.append({"ambig": r, "interpretations": parts})
    return groups


@functools.cache
def schema_names(db_file: str) -> set[str]:
    con = sqlite3.connect(f"file:{sqlite_file(db_file)}?mode=ro", uri=True)
    try:
        tables = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")]
        names = {t.lower() for t in tables}
        for t in tables:
            names |= {c[1].lower() for c in con.execute(f'PRAGMA table_info("{t}")')}
        return names
    finally:
        con.close()


async def check(db_file: str, sql: str, conn: asyncpg.Connection) -> str | None:
    """Эталон в PostgreSQL или None, если перевод не дал тот же результат."""
    con = sqlite3.connect(f"file:{sqlite_file(db_file)}?mode=ro", uri=True)
    try:
        expected = con.execute(sql).fetchall()
    except sqlite3.Error:
        return None
    finally:
        con.close()
    try:
        pg_sql = to_postgres(sql, schema_names(db_file))
        try:
            actual = [tuple(r.values()) for r in await conn.fetch(pg_sql)]
        except asyncpg.GroupingError:
            pg_sql = widen_group_by(pg_sql)
            actual = [tuple(r.values()) for r in await conn.fetch(pg_sql)]
    except Exception:
        return None
    return pg_sql if results_equal(expected, actual, has_order_by(pg_sql)) else None


def widen_group_by(sql: str) -> str:
    """SQLite разрешает в SELECT столбцы вне GROUP BY (эталоны collective в scope:
    GROUP BY link.style_id, SELECT styles.name). PostgreSQL — нет: такие столбцы
    добавляются в GROUP BY. Что группировка от этого не изменилась, проверяет сравнение
    с результатом в SQLite."""
    tree = parse_one(sql, dialect="postgres")
    for select in tree.find_all(exp.Select):
        group = select.args.get("group")
        if not group:
            continue
        present = {e.sql() for e in group.expressions}
        for e in select.expressions:
            col = e.this if isinstance(e, exp.Alias) else e
            if isinstance(col, exp.Column) and col.sql() not in present:
                group.append("expressions", col.copy())
                present.add(col.sql())
    return tree.sql(dialect="postgres")


class Loader:
    """База загружается в PostgreSQL один раз за сборку; соединение — только на проверку
    (у роли только для чтения лимит 20 соединений, а баз сотни)."""

    def __init__(self) -> None:
        self.loaded: set[str] = set()

    async def connect(self, db_file: str) -> asyncpg.Connection:
        name = database_for(db_file)
        if db_file not in self.loaded:
            await load_file(sqlite_file(db_file), name)
            self.loaded.add(db_file)
        return await asyncpg.connect(target_url(name), server_settings={"statement_timeout": "30s"})


async def build(per_type_ambiguous: int, per_type_clear: int, split: str = "test") -> None:
    rng = random.Random(SEED)
    groups = group(read_rows(split))
    rng.shuffle(groups)
    loader = Loader()
    picked: dict[str, list[dict[str, Any]]] = defaultdict(list)
    clear: dict[str, list[dict[str, Any]]] = defaultdict(list)
    rejected: Counter[str] = Counter()
    for g in groups:
        kind = g["ambig"]["ambig_type"]
        need_amb = len(picked[kind]) < per_type_ambiguous
        need_clear = len(clear[kind]) < per_type_clear
        if not (need_amb or need_clear):
            continue
        db_file = g["ambig"]["db_file"]
        conn = await loader.connect(db_file)
        try:
            golds = [await check(db_file, p["gold_queries"], conn) for p in g["interpretations"]]
        finally:
            await conn.close()
        if any(s is None for s in golds):
            rejected[kind] += 1
            continue
        interpretations = [
            {
                "answer_to_clarification": p["question"],
                "interpretation_type": p["interpretation_type"],
                "gold_sql": s,
            }
            for p, s in zip(g["interpretations"], golds, strict=True)
        ]
        base = {
            "database": database_for(db_file),
            "db_file": db_file,
            "domain": g["ambig"]["domain"],
        }
        if need_amb:
            picked[kind].append(
                {
                    **base,
                    "question": g["ambig"]["question"],
                    "is_ambiguous": True,
                    "ambiguity_types": [kind],
                    "target": rng.randrange(len(interpretations)),
                    "interpretations": interpretations,
                }
            )
        else:
            # ясный вопрос — одна из переформулировок группы, не попавшей в неоднозначные
            i = rng.randrange(len(interpretations))
            clear[kind].append(
                {
                    **base,
                    "question": interpretations[i]["answer_to_clarification"],
                    "is_ambiguous": False,
                    "ambiguity_types": [],
                    "target": 0,
                    "interpretations": [{**interpretations[i], "answer_to_clarification": None}],
                }
            )
        if all(
            len(picked[t]) >= per_type_ambiguous and len(clear[t]) >= per_type_clear for t in TYPES
        ):
            break

    prefix = "ambrosia" if split == "test" else "ambrosia_dev"
    rows = []
    for kind in TYPES:
        for i, r in enumerate(picked[kind]):
            rows.append({"id": f"{prefix}-{kind}-amb-{i + 1:03d}", **r})
        for i, r in enumerate(clear[kind]):
            rows.append({"id": f"{prefix}-{kind}-clear-{i + 1:03d}", **r})
    out = AMBROSIA / OUT[split]
    out.write_text(
        "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8"
    )
    print(
        json.dumps(
            {
                "ambiguous": {t: len(picked[t]) for t in TYPES},
                "clear": {t: len(clear[t]) for t in TYPES},
                "rejected_groups": dict(rejected),
                "databases": len(loader.loaded),
                "out": str(out.relative_to(ROOT)),
            },
            ensure_ascii=False,
        )
    )


async def main() -> None:
    load_dotenv(ROOT / ".env")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ambiguous", type=int, default=12, help="неоднозначных на тип")
    parser.add_argument("--clear", type=int, default=5, help="ясных на тип")
    parser.add_argument(
        "--split",
        choices=list(OUT),
        default="test",
        help="few_shot_examples — набор ambrosia_dev для отладки промпта",
    )
    args = parser.parse_args()
    await build(args.ambiguous, args.clear, args.split)


if __name__ == "__main__":
    asyncio.run(main())
