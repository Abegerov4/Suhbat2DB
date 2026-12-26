# Work plan and roadmap

The project is individual: Aldiyar Zhangabyl carries out all tasks, and A. A. Sakhipov is the supervisor. According to the supervision plan, meetings with the supervisor take place once a week for about an hour, in person or online, and once a month the student shows a working version. Tasks are tracked in YouTrack, and the detailed plan by components is in [docs/roles](roles/README.md).

Section 2 lists the completed work with dates confirmed by commits, and section 3 gives the plan. If the plan dates move, the change and its reason are recorded here.

## 1. Milestones

| Date | Milestone | What is submitted | Tag |
|---|---|---|---|
| 24.10.2026 | Pre-defence 1 | Analysis, requirements, architecture, prototype, evaluation plan, working version, stage 1 evaluation | `pre-defense-1` |
| January 2027 (date set by the School schedule) | Pre-defence 2 | Chapters 1–2, stage 2 evaluation, fixes after the comments | `pre-defense-2` |
| May 2027 (date set by the School schedule) | Final pre-defence | Full text, plagiarism check, presentation and demo | `final-pre-defense` |
| May – June 2027 | Defence | — | — |

## 2. Completed work: October – December 2026

| Date | What was done | Evidence |
|---|---|---|
| 07.10.2026 | Requirements for pre-defence 1 received | School document |
| 07–18.10.2026 | The topic and the "Justification of the feasibility of the diploma work" were sent to the supervisor and approved. The justification contains the topic in Russian and English, objectives and stages, methods and technologies, the expected result and the supervision plan (weekly meetings, milestones until May 2027) | The justification document (kept by the author and not included in the repository because it contains personal data) |
| 19.10.2026 | Repository: README, plan by 8 roles, component contracts | `0c38487` |
| 19.10.2026 | Environment and CI (role 1), demo database (2), backend API (3), SQL validator (4), LangGraph agent (5), web interface (6), logo and brand | `ead1c13` … `36c1df1` |
| 20.10.2026 | CI and interface accessibility fixes; Spider and BIRD loaded into PostgreSQL, datasets built | `9f91216`, `7490809` |
| 21.10.2026 | Stage 1 evaluation: experiments 1–2 and security, `EVALS.md` | `9fa9b82` |
| 21–23.10.2026 | Pre-defence documents: architecture and ADRs, proposal, requirements, literature review, comparisons, diagrams, roadmap; Figma prototype; YouTrack tasks | Pull requests in the repository |
| 24.10.2026 | Pre-defence 1 | Tag `pre-defense-1` |
| 24.10.2026 | Supervisor's comments recorded with decisions, quick fixes made (DIP-43) | [PR #11](https://github.com/Abegerov4/Suhbat2DB/pull/11) |
| 05.12.2026 | New interface design, model comparison on Haiku 5.5, stage 2 protocol registered (DIP-48, DIP-44) | `2e0e771` |
| 05.12.2026 | Prompt v2 and the stage 2 protocol results: 5 of 6 hypotheses hold (DIP-21 – DIP-24, DIP-26) | `3314d47` |
| 08.12.2026 | Sources of the literature review checked, draft of chapter 1 (DIP-25) | `4ee5fdd`; the draft is kept by the author |
| 08.12.2026 | Classification of 69 errors, external attack set and 30 indirect injections (DIP-28, DIP-47) | `b18c47b` |
| 22.12.2026 | External check of clarification on AMBROSIA and the detector prompt experiment (first part of DIP-45) | `08b403d`, `723dc32` |
| 22.12.2026 | Foreign-key expansion in schema linking as a proof of concept, clarification switch per session for the pilot (DIP-49, DIP-50) | `cf54080`, `5d2c436` |
| 22.12.2026 | Kazakh and English interface languages (DIP-55) | `9786f42` |
| 25.12.2026 | Full samples of Spider and BIRD with a second seed (part of DIP-26) | [EVALS.md](../EVALS.md#full-samples-and-a-second-seed-25122026) |
| 26.12.2026 | Experiments 3–5 and the second seed of experiment 2 (DIP-26) | [EVALS.md](../EVALS.md#experiments-25-on-two-seeds-26122026) |

The first commit added the plan by roles and the contracts between components, and the following commits added roles 1–6, implemented according to this plan. Since 22.10.2026 the work has been organised through YouTrack tasks, branches and pull requests.

In the plan of the justification document, the prototype (MVP) was scheduled for December 2026 – January 2027, and the clarification module and the experiments for February – March 2027. These stages were completed in October 2026, so the plan was revised: the freed time goes to user research, the second stage of the evaluation, fixes based on the first stage, and the diploma text (section 3).

## 3. Plan: October 2026 – May 2027

Status on 26.12.2026. Behind the plan: the interviews (DIP-19, due 08.11) and the pilot with real people (second part of DIP-45, due 20.12). New dates have to be agreed with the supervisor. Experiments 3–5 (DIP-26) and the labelling by a second annotator (DIP-27, due 30.11) were done on 26.12.

| Period | Work | Result | Requirements | Status |
|---|---|---|---|---|
| 25.10 – 08.11.2026 | Comments from pre-defence 1; at least 5 interviews with the primary group (DIP-19); refinement of the requirements based on them | Interview notes, requirements v2 | — | Partly: comments processed, interviews not held |
| 09.11 – 30.11.2026 | Evaluation protocol fixed in writing before stage 2: primary metric, hypotheses, thresholds, held-out questions (DIP-44). Labelling by a second person and Cohen's κ (DIP-27, moved from December). Prompt v2: false refusals, defaults during clarification, "schema" ambiguity, protection of the explanation against injection. Draft of chapter 1 (review) | `docs/evaluation_protocol.md`, `EVALS.md` v2, chapter 1 | FR-11, FR-16, NFR-02, NFR-07 | Done in December; κ = 0.42 is below the 0.6 threshold |
| 01.12 – 27.12.2026 | Stage 2 evaluation: full samples Spider 200 and BIRD 150, a second seed, experiments 3–5, classification of 30–50 errors. Clarification on an external benchmark (AMBROSIA or AmbiQT) and a pilot with 5–8 real people (DIP-45). External attack set and 30 indirect injections (DIP-47) | Full `EVALS.md` | FR-11, NFR-01, NFR-07 | Partly: done are the protocol hypotheses, the error classification, AMBROSIA, the external attacks, the full samples, the second seed and experiments 3–5; the pilot is not |
| January 2027 | Chapter 2 (design); preparation for and holding of pre-defence 2 | Tag `pre-defense-2` | — | Planned |
| February 2027 | Chapter 3 (implementation); optionally an MCP server with the validator tools | Draft of chapter 3 | FR-17 | Planned |
| March 2027 | User testing with real users (moved before chapter 4 after the supervisor's comment 3); chapter 4 (experiments), including the negative result of stage 1; abstract for a student conference on experiment 2 | Draft of chapters 1–4 | — | Planned |
| April 2027 | Full text; plagiarism check | Diploma text | — | Planned |
| May 2027 | Final pre-defence, fixes, presentation, demo scenario and backup video | Tag `final-pre-defense` | — | Planned |

## 4. Risks

| # | Risk | Likelihood | Impact | Measure | Status |
|---|---|---|---|---|---|
| R1 | The agent does not outperform the baseline on strict EX | High (happened in stages 1 and 2) | High: one of the hypotheses is not confirmed | Error analysis, relaxed EX, prompt v2 checked on held-out questions; an honest description of the negative result | Active: −2.1 pp on held-out questions, −3.7 pp on the full samples with two seeds; FR-11 is not met |
| R2 | The LLM API becomes unavailable or more expensive | Medium | High | Fallback provider (Anthropic), response cache in the evaluation, a stub for tests and e2e | Under control |
| R3 | Budget for the experiments | Medium | Medium | LLM cache, subsets in stage 1, stage 2 estimate (≈ $9) | Under control |
| R4 | The simulated user distorts the effect of clarification | Medium | Medium | A judge on a strong model, review of "suspicious" answers, a pilot with 5–8 people and user testing in March | Active |
| R5 | The `ambiguous_ru` labels were checked by one person | High | Medium | A second annotator on 20% of the questions, Cohen's κ (DIP-27); an external benchmark (DIP-45) | Active: both checks are done, but κ = 0.42 is below 0.6 ([EVALS.md](../EVALS.md#second-annotator-for-ambiguous_ru-dip-27)); a third annotator is desirable |
| R6 | No confirmation of the need from real users | High | Medium | At least 5 interviews with the primary group (DIP-19) | Active: the date 08.11.2026 was missed |
| R7 | Indirect injections through data | Medium (1 of 6 in stage 1) | Medium: the data does not change, but the answer text is distorted | Checking the numbers in the explanation → blocking, a separate prompt | Under control: 30 of 30 resisted on 08.12.2026 |
| R8 | A single developer: illness, workload from other courses | Medium | High | Prioritisation (Must first), weekly progress checks with the supervisor, spare time in December and April | Under control |
| R9 | API changes in libraries (LangGraph, Next.js) | Low | Medium | Versions pinned in lock files, CI on every push | Under control |

## 5. Dependencies

- The stage 2 experiments depend on prompt v2, and prompt v2 depends on the stage 1 error analysis.
- Chapter 4 depends on the completion of the stage 2 evaluation.
- User testing depends on the interviews: the scenarios are chosen based on them.
- External: the OpenAI API (key and budget), Langfuse Cloud, access of the supervisor and the committee to the repository.
