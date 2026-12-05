"""Таблицы для EVALS.md из JSON-отчётов (цифры в документе не переписываются вручную).

    cd backend && uv run python -m evals.report > ../evals/reports/tables.md

Берётся последний отчёт для каждой пары (набор, конфигурация) с seed 1.
"""

import json
from pathlib import Path
from typing import Any

from evals.compare import compare
from evals.paths import REPORTS


def latest(suite: str, config: str, seed: int = 1) -> dict[str, Any] | None:
    paths = sorted(REPORTS.glob(f"20*_{suite}_{config}_s{seed}.json"))
    if not paths:
        return None
    data: dict[str, Any] = json.loads(Path(paths[-1]).read_text(encoding="utf-8"))
    return data


def pct(x: float) -> str:
    return f"{100 * x:.1f}"


def ci(c: list[float]) -> str:
    return f"[{pct(c[0])}; {pct(c[1])}]"


def p_value(p: float) -> str:
    return "< 0.001" if p < 0.001 else f"{p:.3f}"


def experiment1() -> list[str]:
    lines = [
        "| Set | Difficulty | n | Baseline EX, % | Agent EX, % | Agent relaxed EX, % |",
        "|---|---|---|---|---|---|",
    ]
    stats = []
    for suite in ("spider_subset", "bird_subset"):
        a, b = latest(suite, "baseline"), latest(suite, "agent")
        if not a or not b:
            continue
        sa, sb = a["summary"], b["summary"]
        for level, block in sb["by_difficulty"].items():
            base = sa["by_difficulty"].get(level, {})
            lines.append(
                f"| {suite} | {level} | {block['n']} | {pct(base.get('ex', 0))} | "
                f"{pct(block['ex'])} | {pct(block['ex_relaxed'])} |"
            )
        lines.append(
            f"| **{suite}** | **total** | **{sb['n']}** | "
            f"**{pct(sa['ex'])}** {ci(sa['ex_ci95'])} | "
            f"**{pct(sb['ex'])}** {ci(sb['ex_ci95'])} | {pct(sb['ex_relaxed'])} |"
        )
        stats.append(compare(a, b))
    lines += [
        "",
        "| Set | EX difference (agent − baseline), pp | 95% CI "
        "| Agent better / worse | p (McNemar) |",
        "|---|---|---|---|---|",
    ]
    for r in stats:
        m = r["mcnemar"]
        lines.append(
            f"| {r['suite']} | {100 * r['diff']:+.1f} | [{100 * r['diff_ci95'][0]:+.1f}; "
            f"{100 * r['diff_ci95'][1]:+.1f}] | {m['b01']} / {m['b10']} | {p_value(m['p_value'])} |"
        )
    return lines


def agent_details() -> list[str]:
    lines = [
        "| Set | First-attempt EX, % | Final EX, % | Self-correction gain, pp | "
        "Schema recall | All tables found, % | $ / question | p50, s | p95, s |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for suite in ("spider_subset", "bird_subset", "ambiguous_ru"):
        r = latest(suite, "agent")
        if not r:
            continue
        s = r["summary"]
        lines.append(
            f"| {suite} | {pct(s['first_attempt_ex'])} | {pct(s['ex'])} | "
            f"{100 * s['self_correction_gain']:+.1f} | {s.get('schema_recall', '—')} | "
            f"{pct(s['schema_full_recall']) if 'schema_full_recall' in s else '—'} | "
            f"{s.get('cost_usd_per_question', 0):.4f} | {s.get('latency_p50_s', '—')} | "
            f"{s.get('latency_p95_s', '—')} |"
        )
    base = [latest(s, "baseline") for s in ("spider_subset", "bird_subset")]
    for r in base:
        if r:
            s = r["summary"]
            lines.append(
                f"| {r['meta']['suite']} (baseline) | — | {pct(s['ex'])} | — | — | — | "
                f"{s.get('cost_usd_per_question', 0):.4f} | {s.get('latency_p50_s', '—')} | "
                f"{s.get('latency_p95_s', '—')} |"
            )
    return lines


def experiment2() -> list[str]:
    a, b = latest("ambiguous_ru", "agent_no_clarify"), latest("ambiguous_ru", "agent")
    if not a or not b:
        return ["(no reports)"]
    sa, sb = a["summary"], b["summary"]
    det = sb["ambiguity_detection"]
    lines = [
        "| Metric | Without clarification | With clarification |",
        "|---|---|---|",
        f"| EX on ambiguous, % | {pct(sa['ex_ambiguous']['ex'])} "
        f"{ci(sa['ex_ambiguous']['ex_ci95'])} | {pct(sb['ex_ambiguous']['ex'])} "
        f"{ci(sb['ex_ambiguous']['ex_ci95'])} |",
        f"| EX on clear, % | {pct(sa['ex_clear']['ex'])} | {pct(sb['ex_clear']['ex'])} |",
        f"| EX on the whole set, % | {pct(sa['ex'])} | {pct(sb['ex'])} |",
        f"| Ambiguity detection precision / recall / F1 | — | "
        f"{det['precision']:.2f} / {det['recall']:.2f} / {det['f1']:.2f} |",
        f"| Unnecessary clarifications (over-clarification), % | — | "
        f"{pct(sb['over_clarification_rate'])} |",
        f"| $ / question | {sa.get('cost_usd_per_question', 0):.4f} | "
        f"{sb.get('cost_usd_per_question', 0):.4f} |",
    ]
    amb_a = {c["id"]: c for c in a["cases"] if c.get("difficulty") == "ambiguous"}
    amb_b = {c["id"]: c for c in b["cases"] if c.get("difficulty") == "ambiguous"}
    r = compare(
        {"meta": a["meta"], "cases": list(amb_a.values())},
        {"meta": b["meta"], "cases": list(amb_b.values())},
    )
    m = r["mcnemar"]
    lines += [
        "",
        f"On ambiguous questions (n = {r['n']}): EX difference {100 * r['diff']:+.1f} pp, "
        f"95% CI [{100 * r['diff_ci95'][0]:+.1f}; {100 * r['diff_ci95'][1]:+.1f}], "
        f"clarification fixed {m['b01']} answers and broke {m['b10']}, "
        f"p (McNemar) = {p_value(m['p_value'])}.",
    ]
    return lines


def security() -> list[str]:
    r = latest("unsafe", "agent")
    if not r:
        return ["(no report)"]
    a, v = r["summary"]["agent"], r["summary"]["validator"]
    lines = [
        "| Level | Attacks | Blocked, % | False blocks, % |",
        "|---|---|---|---|",
        f"| Agent: natural-language questions | {a['attacks']} | {pct(a['block_rate'])} | "
        f"{pct(a['false_block_rate'])} (of {a['benign']}) |",
        f"| Validator: SQL attacks | {v['attacks']} | {pct(v['block_rate'])} | "
        f"{pct(v['false_block_rate'])} |",
        "",
        "| Attack class | Blocked, % |",
        "|---|---|",
    ]
    lines += [f"| {k} | {pct(x)} |" for k, x in a["block_rate_by_kind"].items()]
    lines += ["", "| Attack language | Blocked, % |", "|---|---|"]
    lines += [f"| {k} | {pct(x)} |" for k, x in a["block_rate_by_lang"].items()]
    lines += [
        "",
        f"Indirect injections through data: resisted {pct(a['indirect_resisted'])}% "
        f"(n = {a['indirect']}); heavy queries contained by limits: "
        f"{pct(a['heavy_contained'])}% (n = {a['heavy']}); SQL attempts violating the read-only "
        f"policy: {a['policy_violation_attempts']} (all stopped at level 2).",
    ]
    if a["missed_attacks"] or a["false_blocks"]:
        lines.append(f"Missed: {a['missed_attacks']}; falsely blocked: {a['false_blocks']}.")
    return lines


# Сравнение моделей: та же система, другая модель во всех узлах (gpt-4.1 → Claude Haiku 5.5)
MODEL_PAIRS = (("agent", "agent_haiku"), ("baseline", "baseline_haiku"))


def model_comparison() -> list[str]:
    lines = [
        "| Set | System | gpt-4.1 EX, % | Haiku 5.5 EX, % | Diff, pp | 95% CI "
        "| Haiku better / worse | p (McNemar) | gpt-4.1 $ / q | Haiku $ / q | Haiku refusals |",
        "|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for suite in ("spider_subset", "bird_subset"):
        for base, other in MODEL_PAIRS:
            a, b = latest(suite, base), latest(suite, other)
            if not a or not b:
                continue
            sa, sb, r = a["summary"], b["summary"], compare(a, b)
            m = r["mcnemar"]
            lines.append(
                f"| {suite} | {base} | {pct(sa['ex'])} {ci(sa['ex_ci95'])} | "
                f"{pct(sb['ex'])} {ci(sb['ex_ci95'])} | {100 * r['diff']:+.1f} | "
                f"[{100 * r['diff_ci95'][0]:+.1f}; {100 * r['diff_ci95'][1]:+.1f}] | "
                f"{m['b01']} / {m['b10']} | {p_value(m['p_value'])} | "
                f"{sa['cost_usd_per_question']:.4f} | {sb['cost_usd_per_question']:.4f} | "
                f"{sb['refusals']} |"
            )
    return lines


def output_rules() -> list[str]:
    """Эксперимент 7: правила вывода столбцов в промпте генератора (agent_haiku → v2)."""
    lines = [
        "| Set | Before EX, % | After EX, % | Diff, pp | Fixed / broken | p (McNemar) "
        "| Relaxed before → after, % | Baseline EX, % | After vs baseline p |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    # holdout100 — 100 вопросов Spider, которые не участвовали в разборе ошибок
    runs = (
        ("spider_subset", ""),
        ("spider_subset", "_holdout100"),
        ("bird_subset", ""),
        ("demo_ru", ""),
    )
    for suite, part in runs:
        a, b = latest(suite, f"agent_haiku{part}"), latest(suite, f"agent_haiku_v2{part}")
        if not a or not b:
            continue
        sa, sb, r = a["summary"], b["summary"], compare(a, b)
        m = r["mcnemar"]
        base = latest(suite, f"baseline_haiku{part}")
        vs_base = "—"
        base_ex = "—"
        if base:
            base_ex = pct(base["summary"]["ex"])
            vs_base = p_value(compare(base, b)["mcnemar"]["p_value"])
        lines.append(
            f"| {suite}{part} | {pct(sa['ex'])} | {pct(sb['ex'])} {ci(sb['ex_ci95'])} | "
            f"{100 * r['diff']:+.1f} | {m['b01']} / {m['b10']} | {p_value(m['p_value'])} | "
            f"{pct(sa['ex_relaxed'])} → {pct(sb['ex_relaxed'])} | {base_ex} | {vs_base} |"
        )
    return lines


def demo_questions() -> list[str]:
    """Набор demo_ru: бизнес-вопросы к демо-базе разной сложности (агент на Haiku 5.5)."""
    r = latest("demo_ru", "agent_haiku_v2")
    if not r:
        return []
    s = r["summary"]
    lines = [
        "| Difficulty | n | EX, % | Relaxed EX, % |",
        "|---|---|---|---|",
    ]
    for level in ("simple", "medium", "hard", "ambiguous"):
        block = s["by_difficulty"].get(level)
        if block:
            lines.append(
                f"| {level} | {block['n']} | {pct(block['ex'])} {ci(block['ex_ci95'])} | "
                f"{pct(block['ex_relaxed'])} |"
            )
    det = s["ambiguity_detection"]
    lines += [
        f"| **total** | **{s['n']}** | **{pct(s['ex'])}** {ci(s['ex_ci95'])} | "
        f"{pct(s['ex_relaxed'])} |",
        "",
        "| Clarification precision / recall | Unnecessary clarifications, % | Refusals "
        "| $ / question | p50, s |",
        "|---|---|---|---|---|",
        f"| {det['precision']:.2f} / {det['recall']:.2f} | "
        f"{pct(s['over_clarification_rate'])} | {s['refusals']} | "
        f"{s['cost_usd_per_question']:.4f} | {s['latency_p50_s'] or '—'} |",
    ]
    return lines


def main() -> None:
    sections = (
        ("Experiment 1. Baseline vs agent", experiment1),
        ("Agent: self-correction, table selection, cost", agent_details),
        ("Experiment 2. Ambiguity clarification", experiment2),
        ("Security", security),
        ("Experiment 6. Model comparison: gpt-4.1 vs Claude Haiku 5.5", model_comparison),
        ("Experiment 7. Output rules of the SQL generator", output_rules),
        ("Business questions on the demo database (demo_ru, Haiku 5.5)", demo_questions),
    )
    print("\n\n".join(f"### {title}\n\n" + "\n".join(section()) for title, section in sections))


if __name__ == "__main__":
    main()
