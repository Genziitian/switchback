# How Switchback works
The README answers *how it uses Relate and why*. This page has the rest: the agent loop, one walk turn by turn, the first benchmark, the draft checker, every command, the repository map, and the AI tools used.

## Contents
- [The agent loop](#the-agent-loop)
- [One walk, turn by turn](#one-walk-turn-by-turn)
- [The first benchmark: the same model, four ways](#the-first-benchmark-the-same-model-four-ways)
- [Plain English, and inside Claude](#plain-english-and-inside-claude)
- [Check a draft before it publishes](#check-a-draft-before-it-publishes)
- [Every command](#every-command)
- [Repository map](#repository-map)
- [AI tools used](#ai-tools-used)

## The agent loop
```mermaid
flowchart TB
  Q(["Who owned CNN on 1 Jun 2020?"])
  subgraph RL["Relate · data/switchback.rl · opened read-only"]
    E["edges(here, date)<br/>OWNED_BY links valid on that date"]
  end
  subgraph LLM["Claude Haiku 5.5 · one JSON move per turn"]
    M{{"step · conclude · abstain"}}
  end
  subgraph VF["Verifier · plain code, no model"]
    direction LR
    C1["Trail is<br/>connected"] --> C2["Every hop completed,<br/>controlling, valid on the date"] --> C3["Every passage's SHA-256<br/>matches the repo"]
  end
  Q --> E
  E -- "legal moves only" --> M
  M -- "step(edge_id)<br/>must be an offered edge" --> E
  M -- "conclude(answer)" --> C1
  M -- "abstain" --> X["Engine searches<br/>exhaustively"]
  C3 -- "all pass" --> V1(["✓ VERIFIED<br/>answer + path + filings"])
  C3 -. "any fail: refusal goes back,<br/>the model keeps walking" .-> M
  X -- "confirms no path" --> V2(["⚠ NO_QUALIFYING_PATH<br/>in this dataset, on this date"])
  X -- "cannot confirm" --> V3(["⏸ SEARCH_INCOMPLETE<br/>never shown as a negative"])
  classDef model fill:#d97706,stroke:#92400e,color:#fff
  classDef relate fill:#6d4aff,stroke:#4c1d95,color:#fff
  classDef code fill:#16a34a,stroke:#14532d,color:#fff
  classDef ok fill:#15803d,stroke:#14532d,color:#fff
  classDef warn fill:#b45309,stroke:#78350f,color:#fff
  classDef idle fill:#52525b,stroke:#27272a,color:#fff
  class M model
  class E relate
  class C1,C2,C3,X code
  class V1 ok
  class V2 warn
  class V3 idle
```
1. **The model sees only engine facts.** Each turn it gets `{question, as_of, here, edges, trail, hops_left}` and answers with one JSON move. It cannot reach an edge Relate did not offer: an invented edge id is refused and costs a hop. This is the "graph-walking agent cursor" from the [Relate ideas list](https://github.com/jexp/relate-ideas), built and measured.
2. **The verifier decides.** A conclusion is a proposal. [`src/verify.py`](src/verify.py) (mirrored in [`web/src/lib/verify.ts`](web/src/lib/verify.ts); both run the same 21 shared test vectors) checks that the trail is connected, that every hop is a completed controlling `OWNED_BY` edge valid on the date (half-open intervals: the closing day belongs to the new owner), and that every passage's SHA-256 matches the committed hash.
3. **Refusals are the feature.** Signed-but-unclosed deals sit in the graph as amber `intended` edges: walkable, labelled, never verified. Minority stakes never answer "owner". A link the filing states only at group level answers "who ultimately owns it", never "who is the immediate parent". "Fox" is flagged as ambiguous.

<p align="center"><img src="assets/tamper.png" alt="Tamper test: one character of the merger filing changes, the hash badge turns red and the verifier refuses the hop" width="900"></p>
<p align="center"><sub>Change one character of a filing (in memory only): the hash turns red and the verifier refuses the hop. <a href="https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019">Try it</a>.</sub></p>

## One walk, turn by turn
Two real runs from the benchmark: [C1](https://genziitian.github.io/switchback/#/replay?r=C1) verifies in three hops, and in [D4](https://genziitian.github.io/switchback/#/replay?r=D4) the verifier refuses Claude's answer before anyone sees it.

```mermaid
sequenceDiagram
  autonumber
  participant W as Walker
  participant R as Relate (read-only)
  participant C as Claude Haiku 5.5
  participant V as Verifier
  W->>R: edges(CNN, 2020-06-01)
  R-->>W: [own_0017 → Turner Broadcasting]
  W->>C: {question, as_of, here: CNN, edges, trail: [], hops_left: 10}
  C-->>W: step own_0017 "completed, wholly owned, valid on 2020-06-01"
  Note over W,C: Same loop: Turner → Time Warner (own_0020) → AT&T (own_0023)
  C-->>W: conclude AT&T
  W->>V: trail [own_0017, own_0020, own_0023]
  V-->>W: ✓ VERIFIED: 3 hops, 3 SEC passages, 3 hashes match
  rect rgba(220, 38, 38, 0.12)
  Note over W,V: Benchmark D4: "Did Disney own Fox News on 1 Jan 2020?"
  C-->>W: conclude Fox Corporation
  W->>V: trail [own_0004]
  V-->>W: ✗ refused: trail ends at Fox Corporation, not Disney
  W->>C: "Refused: … Keep walking or abstain."
  C-->>W: abstain
  W->>R: engine re-checks every path
  R-->>W: none exists → ⚠ NO_QUALIFYING_PATH
  end
```

## The first benchmark: the same model, four ways
The first benchmark is hand-written and walks the verified ownership layer hop by hop. 30 questions frozen at git tag `bench-frozen` **before** any model run · same model (Claude Haiku 5.5) · same scorer ([`bench/score.py`](bench/score.py)) · every reply logged in [`bench/runs/`](bench/runs/).

| System | Correct | Cites exactly the true filings | Asserted an owner when the honest answer was "none" |
|---|---|---|---|
| **Switchback** (model walks, verifier decides) | **30/30** | **19/19** | **0/11** |
| Text-to-Cypher (model writes the query) | 29/30 | 19/20 | 1/11 |
| Model + passages (retrieval, no graph) | 27/30 | 3/18 | 1/11 |
| Model + **all 20 passages** (full context, 2 repeats) | 29/30, 29/30 | 5/20, 6/20 | 1/11, 1/11 |

<p align="center"><a href="https://genziitian.github.io/switchback/#/replay?r=E6"><img src="assets/replay.png" alt="Agent replay: on 'Who owned News Corp on 1 Jan 2019?', text-to-Cypher reverses an edge and answers Dow Jones; Switchback abstains, confirmed by the engine" width="900"></a></p>

What the numbers say:
- **A good text-to-Cypher prompt gets close on a small, clean graph, but its one miss is the dangerous kind.** Asked who owned News Corp on 1 Jan 2019, it wrote the relationship backwards and confidently answered *Dow Jones* (News Corp's own subsidiary), citing a real SEC filing. [See it](https://genziitian.github.io/switchback/#/replay?r=E6).
- **Giving the model every filing does not fix citations.** With all 20 passages in context, it names the right owner almost always, but cites exactly the true path's filings in only 5–6 of 20 answers ([`bench/full-context-results.jsonl`](bench/full-context-results.jsonl)). Top-8 retrieval managed 3 of 18, and once cited a merger *agreement* that had not closed as evidence of ownership.
- **Switchback's guarantee is structural, not statistical.** In 7 runs Claude proposed an answer the verifier refused: it concluded at the wrong company, or before taking a single hop. Every one was caught before a user could see it, and Claude recovered. [See D4](https://genziitian.github.io/switchback/#/replay?r=D4).
- **The cost:** about 4,350 tokens per question, against 1,750 for text-to-Cypher and 5,190 for full context. Switchback costs more than a single query and less than pasting in the filings. The full 90-run benchmark cost about 5 US cents on Haiku.


## Plain English, and inside Claude
The frozen benchmark hands every system a resolved company and date. Two more runs test the language side:

| Run | Result | What it shows |
|---|---|---|
| **13 newsroom questions in plain English**, 3 repeats ([`bench/newsroom-results.jsonl`](bench/newsroom-results.jsonl)) | **39/39** | One model call extracts the outlet, owner and date, copied word for word from the question; Relate and the verifier answer. Vague input (*"Fox"*, *"in 2020"*, an unknown paper) gets `CLARIFY` instead of a guess. |
| **Claude with the MCP tools**, live tool use ([`bench/mcp-trial-results.jsonl`](bench/mcp-trial-results.jsonl)) | **4/4 right answers** | Claude walks CNN and has the walk verified; finds *CNN America, Inc.* in WBD's 2025 Exhibit 21; calls `check_claim` on a draft and reports it contradicted, citing AT&T's 8-K; and walks *Fox News Network, LLC* in 2018 to 21st Century Fox. On that last one it first asked for the *direct* owner, and the verifier refused, because a listing never names the immediate parent. It answered from the `LISTED` check instead. |

## Check a draft before it publishes
**In the browser, no model:** [Check a claim](https://genziitian.github.io/switchback/#/check) takes a company (or brand), the claimed owner and a date, walks it in Relate, and shows each hop with its tier and filing.

**On a whole paragraph** (CLI, or the MCP tool `check_claim`): every ownership claim in it is checked. The model only splits the text into claims, copying names and dates word for word. Each verdict comes from Relate and the verifier:

```console
$ .venv/bin/python -m src.cli claims "CNN, which Comcast owned in June 2020, cut staff. Meanwhile Fox News, \
  a Disney network since 2019, was owned by Fox Corporation on 1 June 2021, and Cable News Network, Inc. \
  was a Warner Bros. Discovery company." --date 2025-03-01
CONTRADICTED         CNN owned by Comcast (June 2020)
    Same result on 1 June 2020 and 30 June 2020. The verified owner on 2020-06-30 is AT&T Inc., not Comcast.
    AT&T Inc. 8-K filed 2018-06-15, acc 0001193125-18-194502  https://www.sec.gov/Archives/edgar/data/732717/…
CLARIFY              Fox News owned by Disney (since 2019)
    Give a full, unambiguous calendar date.
VERIFIED             Fox News owned by Fox Corporation (1 June 2021)
    Twenty-First Century Fox, Inc. 8-K filed 2019-03-19, acc 0001193125-19-079034  https://www.sec.gov/…
LISTED               Cable News Network, Inc. owned by Warner Bros. Discovery (2025-03-01)
    Warner Bros. Discovery, Inc. Exhibit 21 for 2024-12-31, acc 0001437107-25-000031  https://www.sec.gov/…
```
<sub>Output shortened. The same check is the MCP tool `check_claim`, so Claude can run it on a draft.</sub>

## Every command
Put these in a git-ignored `.env` (template: [`.env.example`](.env.example)):
```bash
SWITCHBACK_PROVIDER=anthropic          # or openai
SWITCHBACK_MODEL=claude-haiku-5-5      # the model behind bench/results.md
ANTHROPIC_API_KEY=...                  # or OPENAI_API_KEY with openai
```
```bash
.venv/bin/python -m src.cli question "Who owns CNN today?"             # plain English: one model call, then Relate answers
.venv/bin/python -m src.cli claims "Comcast owned CNN in June 2020."  # check every ownership claim in a draft
.venv/bin/python -m src.cli agent ent_cnn 2020-06-01 --log run.json   # one live walk, with the model's reasons
.venv/bin/python -m bench.run_eval --limit 3                          # a fraction of a cent on Haiku
.venv/bin/python -m bench.run_eval                                    # the full frozen benchmark
.venv/bin/python -m bench.export_replay                               # refresh the browser's Agent replay
.venv/bin/python -m bench.newsroom                                    # 13 plain-English questions x 3
.venv/bin/python -m bench.full_context                                # the all-passages baseline
.venv/bin/python -m bench.run_v2 --repeats 1                          # benchmark v2: 176 questions x 3 systems
.venv/bin/python -m bench.run_v2 --summary                            # tables with 95% intervals
.venv/bin/python -m src.edgar                                        # fetch the Exhibit 21 lists from EDGAR (set SEC_USER_AGENT)
.venv/bin/python -m src.edgar --reparse                               # re-parse saved copies, checking each SHA-256 first
.venv/bin/python -m src.audit_sources                                 # re-check every excerpt against sec.gov (set SEC_USER_AGENT)
```

## Repository map
| Path | What |
|---|---|
| [`data/corpus_seed.json`](data/corpus_seed.json) | The hand-curated source of truth; every date has an accession number in [`NOTES_DATES.md`](NOTES_DATES.md) |
| `src/check_seed.py`, `src/build_graph.py` | Validate the seed; generate `seed.cypher`, `switchback.rl`, `evidence_hashes.json` |
| `queries/walker.cypher` | Every statement Relate runs, shared by Python and the browser |
| `src/walker.py`, `src/verify.py` | The legal-moves engine and the verifier |
| `src/agent.py`, `src/llm.py`, `src/llm_anthropic.py` | The agent loop; Anthropic and OpenAI adapters |
| `src/cli.py`, `src/mcp_server.py` | Terminal and MCP front ends |
| `src/question.py`, `src/claims.py`, [`data/brands.json`](data/brands.json) | Plain-English questions and the draft claim checker: the model extracts fields, Relate answers. 48 reviewed brands (ESPN, Hulu, CNBC…) map to the legal names their companies use in the lists |
| `src/edgar.py`, [`data/exhibit21/`](data/exhibit21/), [`data/edgar_manifest.json`](data/edgar_manifest.json) | The EDGAR importer: 58 Exhibit 21 filings from 20 groups, parsed rows, accession and SHA-256 per filing |
| `src/filings.py`, `src/audit_sources.py`, [`data/source_audit.json`](data/source_audit.json) | Exhibit 21 loader and checker; the audit of every excerpt against sec.gov |
| `bench/` | Four frozen sets: v1 hand-written, [v2](bench/v2_results.md) generated, [v3](bench/v3_results.md) held out (brands, newsroom wording), and the [draft-checker eval](bench/v3_results.md#checking-drafts). Baselines, scorers, every run, replay export, newsroom and MCP trials |
| `web/` | The browser workbench (Vite + React + `@relate/relate-wasm`) |
| `tests/` | 356 Python tests; `web/src/**/*.test.ts`: 55 more, including native/WASM parity |

## AI tools used
- **In the product:** the agent, the question reader, the claim checker and the baselines call Claude Haiku 5.5 (`claude-haiku-5-5`, Anthropic) through [`src/llm_anthropic.py`](src/llm_anthropic.py), or GPT-5.4 mini (`gpt-5.4-mini`, OpenAI) through [`src/llm.py`](src/llm.py); benchmark v2 runs both. Keys are read from `.env` (`ANTHROPIC_API_KEY` / `OPENAI_API_KEY`) and never committed.
- **Building it:** the code, tests and docs were written with Claude Code (Anthropic) as a coding assistant, and with OpenAI Codex for a review pass and the SEC filings work (Exhibit 21 import, source audit, plain-English questions), under the author's direction and review. SEC passages were read on sec.gov and copied verbatim; every date was checked against its filing.
