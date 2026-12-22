"""PoC DIP-49: расширение schema linking по внешним ключам.

Вопрос: поднимает ли добавление таблиц на один внешний ключ от отобранных долю вопросов,
для которых найдены ВСЕ нужные таблицы, и насколько вырастает схема в промпте?

Критерий успеха зафиксирован до прогона (DIP-49, docs/poc/fk_expansion.md): на объединённых
development-наборах один из вариантов даёт full recall ≥ +3 п. п. к текущему линкеру,
а средний размер схемы в промпте растёт не больше чем на 50%.

Только development-наборы (те же подвыборки, что в протоколе этапа 2):
spider_subset LIMIT=100, bird_subset LIMIT=60, schema_linking/demo.jsonl (40).
Held-out вопросы не загружаются. LLM не вызывается: нужны только эмбеддинги вопросов.

    cd backend && uv run python -m scripts.poc_fk_expansion
"""

import asyncio
import json
import time
from datetime import date
from pathlib import Path
from typing import Any

import sqlglot
from dotenv import load_dotenv
from qdrant_client import AsyncQdrantClient
from sqlglot import exp

from app.agent.retrieval.linker import FkExpansion, SchemaLinker
from app.agent.retrieval.store import Hit, SchemaStore, SearchMode
from app.core.config import Settings
from evals.datasets import load_suite, stratified
from evals.paths import local_env_defaults
from evals.run import _store, eval_settings
from evals.runtime import Resources

ROOT = Path(__file__).resolve().parents[2]
DEMO_SET = ROOT / "evals/datasets/schema_linking/demo.jsonl"
REPORTS = ROOT / "evals/reports"
DEV_LIMITS = {"spider_subset": 100, "bird_subset": 60}  # как в протоколе этапа 2
VARIANTS: tuple[FkExpansion, ...] = ("none", "out", "both")


class CachedSearch:
    """Один поиск на вопрос для всех вариантов: варианты отличаются только отбором таблиц."""

    def __init__(self, store: SchemaStore) -> None:
        self.store = store
        self.client = store.client
        self.memo: dict[tuple[str, str], list[Hit]] = {}

    async def search(self, datasource: str, question: str, k: int, mode: SearchMode) -> list[Hit]:
        key = (datasource, question)
        if key not in self.memo:
            self.memo[key] = await self.store.search(datasource, question, k, mode)
        return self.memo[key]


def gold_tables(sql: str) -> set[str]:
    tree = sqlglot.parse_one(sql, read="postgres")
    ctes = {c.alias_or_name.lower() for c in tree.find_all(exp.CTE)}
    return {t.name.lower() for t in tree.find_all(exp.Table) if t.name.lower() not in ctes}


def load_cases() -> list[dict[str, Any]]:
    cases: list[dict[str, Any]] = []
    for suite, limit in DEV_LIMITS.items():
        for c in stratified(load_suite(suite), limit, seed=0):
            assert c.gold_sql
            cases.append(
                {
                    "id": c.id,
                    "set": suite,
                    "database": c.database,
                    "question": c.question,
                    "gold": gold_tables(c.gold_sql),
                }
            )
    for line in DEMO_SET.read_text(encoding="utf-8").splitlines():
        r = json.loads(line)
        cases.append(
            {
                "id": r["id"],
                "set": "schema_linking_demo",
                "database": "demo",
                "question": r["question"],
                "gold": set(r["gold_tables"]),
            }
        )
    return cases


def summarise(rows: list[dict[str, Any]]) -> dict[str, Any]:
    n = len(rows)
    return {
        "questions": n,
        "full_recall": round(sum(r["full"] for r in rows) / n, 3),
        "table_recall": round(sum(r["found"] for r in rows) / sum(r["gold_n"] for r in rows), 3),
        "avg_tables": round(sum(r["tables"] for r in rows) / n, 2),
        "avg_schema_chars": round(sum(r["chars"] for r in rows) / n),
        "avg_link_ms": round(sum(r["ms"] for r in rows) / n, 2),
    }


async def main() -> None:
    load_dotenv(ROOT / ".env")
    local_env_defaults()
    settings: Settings = eval_settings()
    client = AsyncQdrantClient(url=settings.qdrant_url)
    resources = Resources(store=_store(client, settings))
    search = CachedSearch(resources.store)
    linkers = {
        v: SchemaLinker(
            search,  # type: ignore[arg-type]
            settings.link_top_tables,
            settings.link_candidates,
            settings.link_mode,
            v,
        )
        for v in VARIANTS
    }

    cases = load_cases()
    rows: dict[str, list[dict[str, Any]]] = {v: [] for v in VARIANTS}
    for case in cases:
        db = await resources.database(case["database"])
        # поиск (эмбеддинг вопроса + Qdrant) заранее: время ниже — только отбор таблиц
        await search.search(
            db.snapshot.datasource_id,
            case["question"],
            settings.link_candidates,
            settings.link_mode,
        )
        for v in VARIANTS:
            started = time.perf_counter()
            linked = await linkers[v].link(case["question"], db.snapshot)
            ms = (time.perf_counter() - started) * 1000
            got = {t.lower() for t in linked.table_names}
            gold = case["gold"]
            rows[v].append(
                {
                    "id": case["id"],
                    "set": case["set"],
                    "full": gold <= got,
                    "found": len(gold & got),
                    "gold_n": len(gold),
                    "tables": len(got),
                    "chars": len(linked.render()),
                    "ms": ms,
                    "missing": sorted(gold - got),
                    "added_by_fk": linked.added_by_fk,
                }
            )

    report: dict[str, Any] = {
        "date": str(date.today()),
        "embedder": settings.embedding_model,
        "top_tables": settings.link_top_tables,
        "variants": {},
    }
    sets = ["spider_subset", "bird_subset", "schema_linking_demo"]
    for v in VARIANTS:
        per_set = {s: summarise([r for r in rows[v] if r["set"] == s]) for s in sets}
        report["variants"][v] = {
            "pooled": summarise(rows[v]),
            "per_set": per_set,
            "misses": [{"id": r["id"], "missing": r["missing"]} for r in rows[v] if not r["full"]],
        }
    base = report["variants"]["none"]["pooled"]
    for v in VARIANTS:
        p = report["variants"][v]["pooled"]
        p["full_recall_gain_pp"] = round((p["full_recall"] - base["full_recall"]) * 100, 1)
        p["schema_growth_pct"] = round((p["avg_schema_chars"] / base["avg_schema_chars"] - 1) * 100)
        p["meets_criterion"] = p["full_recall_gain_pp"] >= 3 and p["schema_growth_pct"] <= 50
        print(f"{v:5} {p}")
        for s, r in report["variants"][v]["per_set"].items():
            print(f"      {s:20} {r}")

    REPORTS.mkdir(exist_ok=True)
    out = REPORTS / f"{date.today()}_poc_fk_expansion.json"
    out.write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\nОтчёт: {out.relative_to(ROOT)}")
    for db in resources.databases.values():
        await db.pool.close()
        await db.scoring.close()


if __name__ == "__main__":
    asyncio.run(main())
