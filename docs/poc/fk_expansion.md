# PoC: schema linking extended by foreign keys (DIP-49)

Capstone PA2, section D. Sections 1 to 4 were written on 22.12.2026, before the PoC was run. Section 5 was added after the run.

## 1. Why this component

The course plan includes two fixes from the R1 error analysis ([EVALS.md](../../EVALS.md#error-analysis-of-r1-dip-28)). This one carries the highest technical risk (risk T1 in the PA2 risk register). In 4 of the 6 schema linking errors, the generator answered "cannot answer", because a table referenced by a foreign key from a selected table was not selected itself. If more tables are added, the agent sees more of the schema. That can also cost something: a longer prompt, higher cost and latency, and more columns for the model to confuse. If the fix brings no gain on the development sets, or if the prompt grows too much, stage 3 and the H1 retest on a new held-out sample have no reason to include it.

## 2. Technical question and success criterion

Question: does adding tables one foreign key away from the selected ones raise the share of questions for which all needed tables are found (full recall), and how much larger does the schema in the prompt become?

Variants:

| Variant | What is added after the current selection (top 5 tables plus JOIN bridges) |
|---|---|
| `none` | Nothing; the linker as of commit `487e461` |
| `out` | Tables that the selected tables reference through their foreign keys |
| `both` | `out` plus tables that reference the selected tables |

Success criterion, fixed before the run: on the pooled development sets, at least one variant gives full recall at least 3 pp higher than `none`, and the mean rendered schema (characters of the DDL-like text sent to the model) grows by at most 50%.

The 3 pp threshold is about 6 questions out of 200, close to the number of schema linking errors found in R1. The 50% limit keeps the median prompt inside the latency and cost limits of NFR-08 and NFR-10 with a margin. Input tokens are a small part of the cost per question at Haiku prices.

## 3. Data and method

- Sets: only development sets, the same subsets as in the stage 2 protocol. These are `spider_subset` with `LIMIT=100`, `bird_subset` with `LIMIT=60`, and `evals/datasets/schema_linking/demo.jsonl` (40 questions with hand-written gold tables). Held-out questions are not loaded, so the later stage 3 check stays clean.
- Gold tables for Spider and BIRD are taken from the reference SQL with sqlglot (all table names, CTE names excluded).
- The search runs once per question and is shared by the three variants, so they differ only in the table selection. The embedding model, `top_tables=5`, 40 candidates and hybrid search are the production settings. No LLM is called.
- Metrics: full recall (primary), table recall, mean number of tables, mean schema length in characters, linking time without the search.

## 4. How to reproduce

```bash
make up                      # target-db with Spider/BIRD, Qdrant
cd backend
uv run pytest tests/agent/test_retrieval.py -q     # unit tests of the option
uv run python -m scripts.poc_fk_expansion          # needs OPENAI_API_KEY for query embeddings
```

The report is written to `evals/reports/<date>_poc_fk_expansion.json`. The option is `SchemaLinker(..., fk_expansion="none" | "out" | "both")`. In the application it is the setting `LINK_FK_EXPANSION`, and in evaluation configs it is `fk_expansion`. The default is `none`, so behaviour does not change until a decision is made.

## 5. Results (run of 22.12.2026)

Report: [`evals/reports/2026-12-22_poc_fk_expansion.json`](../../evals/reports/2026-12-22_poc_fk_expansion.json). Embedding model `text-embedding-3-large`, `top_tables=5`, 200 questions. The unit tests of the option pass (`tests/agent/test_retrieval.py`, 9 tests).

| Variant | Full recall | Table recall | Mean tables | Mean schema, chars | Growth | Gain | Criterion |
|---|---|---|---|---|---|---|---|
| `none` | 96.0% | 97.8% | 4.24 | 3 259 | — | — | — |
| `out` | 99.5% | 99.7% | 5.43 | 3 915 | +20% | +3.5 pp | met |
| `both` | 100% | 100% | 6.01 | 4 244 | +30% | +4.0 pp | met |

By set (full recall, `none` → `out` → `both`): Spider 99% → 99% → 100%; BIRD 90% → 100% → 100%; demo 97.5% → 100% → 100%.

Of the 8 misses of `none`, 7 are fixed by `out`. These are BIRD tables `colour` (3 questions), `publisher`, `superpower` and `district`, and the demo table `customers`. Each of them is referenced by a foreign key from a selected table, which is the pattern found in the error analysis. The remaining miss (`spider-medium-011`, table `model_list`) is a table that references a selected one, so only `both` adds it. Selecting the tables takes below 0.2 ms in every variant. The search itself (query embedding and Qdrant) is shared and was not timed.

### Findings and limitations

- Full recall is an upper bound for the generator. It shows that the needed table reaches the prompt, but not that the SQL becomes correct. A larger schema can also add wrong columns for the model to pick. The effect on EX needs an LLM run, and it belongs to stage 3.
- The sets are development sets. The BIRD misses overlap with the error analysis pattern, but the questions are not the same ones analysed in DIP-28, which came from held-out sets. A gain on a new held-out sample is still a hypothesis.
- Hybrid search has ties. Two runs gave a mean schema of 3 261 and 3 259 characters for `none`, while recall did not change.
- Gold tables taken from reference SQL include tables that a reference joins without need. This affects all variants equally.

### Decision

The criterion is met by both variants. `out` is chosen as the stage 3 candidate. It removes 7 of 8 misses with a 20% larger schema, and it follows the error pattern directly. `both` gains one more question for a further 10% of schema. The default stays `none` in the application until stage 3 checks EX on a new held-out sample with the stage 2 hypothesis H1 (FR-11). If EX drops, the option stays off, and the result is reported as negative.
