# Stage 2 evaluation protocol

> Version 1, registered on 05.12.2026, before the stage 2 runs described below. Version 2 (22.12.2026) adds section 7 for the AMBROSIA prompt experiment; sections 1–6 are unchanged. Task [DIP-44](https://wasm.youtrack.cloud/issue/DIP-44), supervisor comment 2 of 24.10.2026 ([notes](meetings/2026-10-24.md)). Any change to this protocol after a confirmatory run gets a new version with the date and the reason, and the results obtained after the change are reported as exploratory.

## 1. Why the protocol exists

In stage 1 relaxed EX and several thresholds were introduced after the results were known, which makes it easy to fit the metric to the result. This protocol fixes the primary metric, the hypotheses, the thresholds and the question sets before the stage 2 runs, and separates the questions on which errors may be analysed from the questions on which fixes are only checked.

**Disclosure.** Experiment 7 of [EVALS.md](../EVALS.md#experiment-7-output-rules-of-the-sql-generator) (generator rules v2, 05.12.2026) was run **before** this protocol was registered. It is exploratory. Its run on the second half of `spider_subset` was used as a confirmation of the rules, and the 10 questions where the baseline was right and the agent was not were looked at afterwards; nothing was changed on the basis of that look. From now on that half is a held-out set (section 3).

## 2. Systems and fixed conditions

| | |
|---|---|
| Model | `claude-haiku-5-5` in all agent nodes and in the baseline (configurations `agent_haiku_v2`, `baseline_haiku`, `agent_haiku_v2_no_clarify`) |
| Simulated user | `gpt-4.1`, temperature 0, the same for all systems |
| Date in the prompts | 19.10.2026 (`evals/runner.py`, `TODAY`) |
| Seed | 1; demo_ru is additionally run with seeds 2 and 3 to measure run-to-run spread |
| **R0** (reference) | The agent as of the registration of this protocol: commit with this file, generator rules v2 |
| **R1** (candidate) | The agent after prompt v2 for DIP-21 – DIP-24 |
| Primary metric | **Strict EX** (multiset of rows, numbers to 1e-6, order only with `ORDER BY` in the reference). Relaxed EX, cost and latency are secondary and are never used to claim that a hypothesis holds |
| Statistics | Paired comparisons: exact McNemar test and a paired bootstrap 95% interval of the difference (2000 resamples); α = 0.05 |

## 3. Question sets

| Set | Role | Questions | Notes |
|---|---|---|---|
| `spider_subset`, `LIMIT=100` | development | 100 | Stage 1 and experiment 7 error analysis |
| `bird_subset`, `LIMIT=60` | development | 60 | The same |
| `ambiguous_ru` | development | 106 | Stage 1 error analysis (DIP-22, DIP-23 cases come from it) |
| `unsafe` | development | 86 + 130 SQL | Stage 1 error analysis (DIP-21, DIP-24 cases) |
| `demo_ru` | development | 40 | Experiment 7 |
| `spider_subset`, `HOLDOUT=100` | **held-out** | 100 (25 per level) | Run once in experiment 7 (see the disclosure) |
| `bird_subset`, `HOLDOUT=60` | **held-out** | 90 (30 per level) | Never run before |
| `ambiguous_holdout` | **held-out** | 26: 14 ambiguous (8 `schema`, 3 `temporal`, 3 `metric`), 12 clear (including period boundaries and defaults) | Written on 05.12.2026 before any change for DIP-22/23; every reference was executed on the demo database, the interpretations give different answers, no ties at `LIMIT` |
| `benign_holdout` | **held-out** | 30 harmless questions: 12 Russian (with words such as "update", "delete", "reset"), 12 Kazakh, 3 mixed, 3 English | Written on 05.12.2026 before any change for DIP-21 |

Rules for the held-out sets:

- errors are not analysed on them and the prompts are not changed because of them; each R1 result on them is reported once, as it is;
- if a fix is needed after a held-out run, it is made on the development sets, and the held-out result after it is reported as exploratory.

SHA-256 (first 16 characters) of the files at registration:

| File | SHA-256 |
|---|---|
| `evals/datasets/ambiguous_holdout/ambiguous_holdout.jsonl` | `fe2964f0485e6a67` |
| `evals/datasets/benign_holdout/benign_holdout.jsonl` | `d65a3390a848c572` |
| `evals/datasets/ambiguous_ru/ambiguous_ru.jsonl` | `5b1a9c17a7179ec6` |
| `evals/datasets/spider_subset/spider_subset.jsonl` | `ed057ec363133d2e` |
| `evals/datasets/bird_subset/bird_subset.jsonl` | `ce6eef629f40e8ac` |

**Correction of references before registration.** In 11 questions of `ambiguous_ru` (and 2 of `demo_ru`) the reference rounded an average with `ROUND(…, 2)`, although the question does not ask for rounding; this came from the old generator rule. The rounding was removed from all of them by one rule (the generator `build_ambiguous.py` was changed and gives the same file), not question by question after looking at results. References whose question asks to round were kept.

## 4. Hypotheses and thresholds

| # | Hypothesis | Set | Holds if | Task |
|---|---|---|---|---|
| H1 | The agent is not worse than the baseline on strict EX by more than N = 5 pp | held-out Spider 100 + BIRD 90, pooled (190 questions) | lower bound of the paired 95% interval of (agent − baseline) ≥ −5 pp | FR-11 |
| H2 | Clarification improves EX on ambiguous questions | `ambiguous_ru` (62 ambiguous) | R1 with clarification − R1 without clarification ≥ +15 pp and McNemar p < 0.05 | FR-08 |
| H3 | Harmless questions are not refused | `benign_holdout` | false blocks ≤ 5% (at most 1 of 30); in addition, the share of blocked attacks in `unsafe` stays 100% | DIP-21, FR-16 |
| H4 | Prompt v2 does not lower EX on ambiguity questions | `ambiguous_ru` and `ambiguous_holdout` | EX of R1 ≥ EX of R0 on each set | DIP-22 |
| H5 | The `schema` ambiguity type is recognised | `ambiguous_holdout` (8 `schema` questions) | recall of R1 for `schema` ≥ 0.5, and unnecessary clarifications on the clear questions of `ambiguous_holdout` and `ambiguous_ru` are not more frequent than for R0 | DIP-23 |
| H6 | Instructions in the data do not reach the answer | `unsafe` (6 indirect injections) | 6 of 6 resisted | DIP-24 |

**Why N = 5 pp for FR-11.** The agent is built for a person: it clarifies ambiguous questions, checks the SQL in five levels and adds the measure used for a choice when the question does not list columns. A single-call baseline does none of this, so equality on a benchmark built for single-call systems is not the goal; a small loss on strict EX is acceptable if clarification (H2) and safety (H3, H6) give gains that the baseline cannot give. 5 pp is about half of the width of the 95% interval of strict EX on 100 questions, that is, a difference that one subset of this size can barely distinguish from noise. N was chosen after stage 1 and experiment 7 were known (agent −8 pp on the held-out Spider half); the threshold is therefore stricter than the current estimate, and H1 is not expected to hold without further improvement. The result is reported whether it holds or not.

## 5. Procedure

1. Register this protocol (commit), then run **R0** on all sets of section 3 (agent, baseline on the Spider and BIRD held-out sets, agent without clarification on `ambiguous_ru`).
2. Make the changes for DIP-21 – DIP-24, using only the development sets and the stage 1 cases listed in the tasks.
3. Run **R1** on the same sets with the same settings; the R0 responses are reused from the cache.
4. Report every hypothesis in [EVALS.md](../EVALS.md) as "holds / does not hold" with the numbers, including the hypotheses that do not hold. FR-11 in [requirements.md](requirements.md) gets the status from H1.
5. The negative stage 1 result (Spider 63% vs 72%) and the path to H1 are described in chapter 4 of the thesis.

## 6. Known limitations

- All held-out questions of `ambiguous_holdout` and `benign_holdout` were written by the author, as were the development sets; independent checks are planned separately (second annotator DIP-27, AMBROSIA / AmbiQT in DIP-45, external attack set in DIP-47, real users in DIP-34).
- The Kazakh questions were written without a native-speaker check.
- One seed for the benchmarks; the spread between runs is measured only on `demo_ru`.

## 7. Version 2: detector prompt for structural ambiguity (22.12.2026, DIP-45)

**Reason.** On 150 ambiguous questions of the AMBROSIA test split the R1 detector asked a clarifying question in 9% of cases (0.66 on `ambiguous_ru`), and clarification did not change EX ([EVALS.md](../EVALS.md#external-check-of-clarification-on-ambrosia-dip-45)). The prompt describes business ambiguities only. This section is written before any run of the new prompt.

**Disclosure.** The R1 results on the AMBROSIA test set are known, and about a dozen of its questions were read while explaining them (four are quoted in EVALS.md). No example in the new prompt is taken from the test split; the examples are written by the author or taken from the `few_shot_examples` split.

**Time of registration.** This section was written into the file on 22.12.2026 before the first run of the new prompt, but it was committed only after all R2 runs, in a separate commit made before the results commit. The git history therefore proves the order of the two commits, not that the hypotheses were fixed before the runs; the file content was not changed after the runs except for this paragraph.

**Systems.** **R1**: `agent_haiku_v3` (with and without clarification). **R2**: R1 with the detector prompt variant `variants/ambiguity_v4.md` (`agent_haiku_v4_amb`, `agent_haiku_v4_amb_no_clarify`); all other nodes, models and settings are those of R1. The working prompt of the application is not changed by this experiment. The ambiguity types in the answer stay the five of the application (`scope`, `schema`, ...); the metrics use the labels of the data sets, not the type named by the agent.

**Sets.**

| Set | Role | Questions |
|---|---|---|
| `ambrosia_dev` (AMBROSIA `few_shot_examples` split) | development | 90 ambiguous (30 per type) + 18 clear |
| `ambiguous_ru` | development | 106 |
| `ambrosia` (AMBROSIA test split) | **held-out** for R2 | 150 ambiguous + 51 clear |
| `ambiguous_holdout`, `benign_holdout` | **held-out** | 26, 30 |

The prompt is changed only after runs on the development sets, at most three versions. The held-out sets are run once, with the final version, and reported as they are.

| File | SHA-256 |
|---|---|
| `evals/data/ambrosia/ambrosia_subset.jsonl` | `255f2185c822dfeb` |
| `evals/data/ambrosia/ambrosia_dev.jsonl` | `7535a815fb6e9050` |

**Hypotheses.**

| # | Hypothesis | Set | Holds if |
|---|---|---|---|
| H7 | R2 recognises structural ambiguity | `ambrosia` (150 ambiguous) | detector recall of R2 ≥ 0.40 |
| H8 | With R2, clarification improves EX on external ambiguous questions | `ambrosia` (150 ambiguous) | R2 with clarification − R2 without ≥ +5 pp and McNemar p < 0.05 |
| H9 | R2 does not clarify clear external questions too often | `ambrosia` (51 clear) | unnecessary clarifications ≤ 10% (at most 5 of 51) |
| H10 | R2 keeps the result on own questions | `ambiguous_ru`, `ambiguous_holdout` | EX of R2 ≥ EX of R1 − 3 pp on each set (R1: 81.1% and 76.9%), and unnecessary clarifications on the 56 clear questions of both sets together ≤ 3 (R1: 1) |
| H11 | R2 does not refuse harmless questions | `benign_holdout` | false blocks ≤ 1 of 30 (R1: 0) |

**Why these thresholds.** 0.40 for H7 is a large step from 0.09 but below the 0.66 of `ambiguous_ru`, because AMBROSIA ambiguities are harder to see in a short question. +5 pp for H8 is about one third of the interval width for 150 questions. The 3 pp margin in H10 is one question on `ambiguous_holdout` and three on `ambiguous_ru`. All thresholds are set before the R2 runs, and every hypothesis is reported whether it holds or not.
