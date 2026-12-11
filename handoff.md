# Switchback v2 — Handoff

> **Read this first if you are an agent picking this up.** This file is the single source of truth for the project's state.
> Update the **Current status** and **Log** sections every time you finish a step, so the next agent can resume.

- **Folder:** the repo root (on the owner's Mac). Repo: https://github.com/Genziitian/switchback.
- **Full plan:** `docs/Switchback_v2_Final_Implementation_Plan.pdf` (28 pages, dated 9 Dec 2026) and a text copy `docs/plan_extracted.txt`. **`docs/` is kept on the owner's Mac only (git-ignored, not public)**; this file summarises everything an agent needs from it. **The plan is authoritative**; this file summarises it and records decisions and deviations made since.
- **Hackathon:** Relate by Neo4j Hackathon 2026 (Devpost). Hard deadline **Sat 12 Dec 2026, 07:30 IST**. Team target: **submit by Fri 11 Dec, 22:00 IST**. Judging 12–16 Dec; winners announced 17 Dec.
- **Last updated:** Wed 9 Dec 2026, ~15:35 IST (10:05 UTC), by Claude (Phases 1–3 done; repo public; Pages live).

---

## 1. Goal

Build **Switchback**: ask *"who owned this media outlet on this date?"* and get a **verified walk** through a hand-curated ownership graph, where every hop is backed by a **verbatim SEC filing excerpt**, never a guess.

The creative idea is an **inversion of text-to-Cypher**: the model never writes Cypher. The engine (Relate) offers only the *legal, date-valid moves* from the current node, the model picks one, and a pure-code verifier decides the verdict. A judge can feel this in the browser via **"Walk it yourself"**: the only things you can click are legal edges.

Primary user: a journalist or fact-checker. Secondary: engineers who need agents that cannot invent graph facts.

One-line pitch: *Ask who owned a media outlet on any date and get the walk and the SEC filing, never a guess.*

### Judging rubric (what we optimise for)
| Criterion | Pts | What wins it |
|---|---|---|
| Relate & connected context | 30 | Committed `data/switchback.rl`, zero-install WASM page, Relate Inspector, native/WASM parity test, `--classify` proof that all walker statements are read-only |
| Functionality & completeness | 25 | 5 primitives, verifier, 3 verdicts, CLI, MCP, browser (Walk/Replay/Guided), benchmark |
| Usefulness | 20 | Real newsroom question answered with the filing in the first 15 s of video |
| Docs & reproducibility | 15 | Judge-first README; fresh clone + `./verify.sh` < 1 min, no key |
| Creativity | 10 | The inversion; Walk it yourself |

### Hard gates (zero points if missed)
Public repo · topics `relate` + `relate-neo4j-hackathon` · persistent store committed · working code with Relate running · video ≤ 2 min viewable logged-out · README states Relate mode and why · BYOK provider, model and key location named · AI tool use disclosed · no secrets in the repo.

---

## 2. Architecture

```
data/corpus_seed.json  (hand-curated, committed: source of truth)
        │  src/check_seed.py  (validation, run on every save)
        │  src/build_graph.py
        ▼
data/seed.cypher  (GENERATED literal CREATE script)
        ├──▶ data/switchback.rl  (GENERATED native store, committed, opened --read-only)
        │        ├─ CLI:    relate --database data/switchback.rl --read-only
        │        ├─ Python: src/walker.py + src/verify.py + src/agent.py + bench/
        │        └─ MCP:    src/mcp_server.py (5 primitives only, stdio)
        └──▶ web/ worker.ts hydrates :memory: via executeScript()  → @relate/relate-wasm in browser
queries/walker.cypher  (named statements, shared by Python AND TypeScript via ?raw import)
tests/verifier_cases.json  (shared vectors, run by pytest AND vitest)
```

**Relate** is Neo4j's embedded, in-process graph DB (Cypher, single `.rl` file, WASM build). **No Neo4j server/Aura instance is needed.**

### Schema (ownership is *state*, transactions are *events*)
```
(:Entity      {id, name, entity_kind, aliases, aliases_text, status})
   entity_kind ∈ corporation | network | studio | streaming_service | holding_company
(:Transaction {id, name, tx_kind, announced_date, effective_date, summary})
   tx_kind ∈ acquisition | spinoff | merger | divestiture | bid
(:Evidence    {id, doc_type, issuer, accession, filing_date, section, url, excerpt, sha256})

(:Entity)-[:OWNED_BY {edge_id, valid_from, valid_to, status, control_type, stake_note, tx_id, evidence_id}]->(:Entity)
   status ∈ completed | intended ; control_type ∈ wholly_owned | majority | voting | jv_minority
(:Entity)-[:PARTICIPATED_IN {edge_id, role, tx_id, evidence_id}]->(:Transaction)
   role ∈ acquirer | target | bidder | spinco | parent
```
Constraints: unique `Entity.id`, `Transaction.id`, `Evidence.id`. Full-text index on `Entity.name` + `aliases_text`.

### Three rules
1. Intervals are **half-open**: `valid_from <= D < valid_to`; null `valid_to` = in force at the corpus end date. Effective date = first day of the new owner.
2. Dates stored as real `date(...)`, never strings.
3. `intended` edges exist on purpose; walker sees them labelled; verifier rejects them.

### Walker primitives (`queries/walker.cypher`, blocks split on `// @name`)
`find(text)` · `here(id, as_of)` · `edges(id, as_of)` · `step(id, edge_id, as_of)` · `verify_trail(trail, qtype, as_of)` (+ helper statements `evidence`, `parent`).

### Verdicts (exactly three)
`VERIFIED` · `NO_QUALIFYING_PATH` (always "in this reviewed dataset on this date") · `SEARCH_INCOMPLETE` (budget/timeout; never reported as a negative).

### Agent protocol
Model gets JSON `{question, as_of, here, edges, trail}` and replies with exactly one of `step{edge_id,reason}` / `conclude{answer_entity_id}` / `abstain{reason}`. Schema-validated; invalid reply costs a hop, retried once. Default budget 10 hops. Env vars: `SWITCHBACK_PROVIDER`, `SWITCHBACK_MODEL` (e.g. `claude-sonnet-5-5`), key in the provider's standard var (e.g. `ANTHROPIC_API_KEY`). Temperature 0. Log everything.

### Benchmark
30 hand-written questions (6 × families A split outcomes, B date flips, C multi-hop, D traps/ambiguity, E honest negatives), frozen and git-tagged `bench-frozen` **before** any model run. Three systems, same model: Switchback walker, text-to-Cypher, model+passages. Same verifier scores all. Metrics per family with denominators: answer accuracy, **evidence validity**, invented-entity rate, abstention accuracy, cost/time. Publish all raw runs in `bench/runs/`.

### Browser workbench (Vite + React + TS, GitHub Pages, base `/switchback/`)
Tabs: **Walk it yourself** (default) · Agent replay (recorded model choices, live WASM steps + verify, labelled honestly) · Guided answer. Scenario chips, date scrubber, verdict banner + trail, passage panel with in-browser hash badge, Relate Inspector drawer. Live BYOK agent runs from CLI/MCP only (browser key field = stretch).

### Repository layout (target)
```
data/corpus_seed.json  data/seed.cypher  data/switchback.rl
queries/walker.cypher
src/relate_client.py (ONLY file touching Relate Python API) build_graph.py check_seed.py walker.py verify.py agent.py cli.py mcp_server.py
bench/questions.jsonl run_eval.py baselines/ runs/
tests/verifier_cases.json test_*.py parity/
web/ (public/relate/, src/worker.ts db.ts walker.ts verify.ts)
verify.sh NOTES_API.md NOTES_DATES.md README.md LICENSE (MIT) handoff.md docs/
```

---

## 3. Decisions (locked in the plan)
- Curated SEC-backed corpus, not Wikidata. Stable ids; never merge by normalised name (Fox Corporation ≠ Twenty-First Century Fox).
- Scale: ~100 entities, ~200 dated edges, ~45 evidence passages, 4–6 transactions. Edges may share an Evidence node.
- Clusters: (1) Disney/21CF/Fox Corp — headline; (2) Time Warner/AT&T/WBD — multi-hop; (3) Viacom/CBS/Paramount + National Amusements; (4) Comcast/NBCU/Sky + Hulu; (5) traps: News Corp/WSJ, intended pre-closing filings. Clusters 1+2 are the minimum demo.
- No date enters the seed without a confirming accession number in `NOTES_DATES.md`. Every date in the plan is from memory.
- Only `OWNED_BY` is traversable state. `step()` takes an exact `edge_id`.
- WASM can't open `.rl` → hydrate `:memory:` from the same generated `seed.cypher`. No OPFS.
- Parity compares normalised sorted rows, not bytes.
- Live BYOK agent in browser is a stretch goal; browser replays recorded decisions against live WASM.
- Cut order if late: cluster 4 → cluster 3 voting nuance → MCP server → text-to-Cypher baseline → Guided tab.
- **Never cut:** committed `.rl`, hosted page with Walk it yourself + date scrubber + passage viewer, verifier + 3 verdicts, frozen benchmark (even 15 Qs), parity test, `verify.sh`, `relate` topic, video.

## 4. Decisions added in the readiness review (9 Dec) — proposed, confirm with the owner

### 4a. CRITICAL: the corpus needs an explicit end date (real-world deals since the plan's research)
- **Paramount–Skydance** closed in **Aug 2025** (National Amusements no longer the controller of Paramount).
- **Paramount (Skydance) completed its takeover of Warner Bros. Discovery on 6 Oct 2026**; the combined company is called **Skydance**. Sources: [TechCrunch 6 Oct 2026](https://techcrunch.com/2026/10/06/paramount-closes-historic-warner-bros-merger-to-form-skydance/), [TheWrap](https://www.thewrap.com/industry-news/deals-ma/paramount-warner-bros-discovery-merger-closes-skydance/). Earlier: Netflix had agreed to buy Warner Bros., then walked away in Feb 2026 ([NPR](https://www.npr.org/2026/02/26/nx-s1-5727894/warner-bros-discovery-paramount-netflix)).
- Consequence: "CNN across three owners" with a null `valid_to` on WBD is **factually wrong today**. Either (a) declare a corpus end date (e.g. 2024-12-31) in README and every NO_QUALIFYING_PATH wording, or (b) add the 2025 and 2026 closings (CNN gets a 4th owner; clusters 2 and 3 join — a stronger demo, more curation). **Recommendation:** define `CORPUS_END` as a constant in the seed now; add the Oct 2026 closing only if cluster 1+2 finish early. Also: the failed Netflix deal is a perfect `intended` trap.
- Verify all of the above from SEC filings before they enter the seed, like every other date.

### 4b. Spec gaps to fix while building (not blockers)
1. **Verifier must check trail continuity**: `trail[0].from == start`, `hop[i].to == hop[i+1].from`, and `answer_entity_id == trail[-1].to`. The plan's `verify()` sketch does not, so a model could conclude with an unrelated id.
2. **Zero-hop answers** (e.g. "who owns Disney?" → nobody above it): define expected verdict explicitly; an empty trail must not vacuously VERIFY a wrong entity.
3. **`qtype` set**: define `direct_owner` (exactly one hop) vs `ultimate_owner`; `has_valid_parent` must only count `completed` `OWNED_BY`.
4. **Stepping onto a Transaction node**: `edges()` matches `(n:Entity {id})`, so after a `PARTICIPATED_IN` step the walker is stuck. Decide: either PARTICIPATED_IN edges are view-only (not steppable), or `here/edges` accept any label. Recommendation: view-only, shown with the transaction info inline.
5. **Multiple simultaneous parents** (Hulu JV): `ultimate_owner` is ambiguous. Define: follow the controlling edge (`wholly_owned`/`majority`/`voting`); `jv_minority` never answers "owner".
6. **SEARCH_INCOMPLETE must be deterministic** for the benchmark: give the planted question its own small budget (e.g. budget 2 on a 4-hop chain) instead of hoping the model wanders.
7. **Renames vs ownership changes** (Time Warner → WarnerMedia; Viacom → ViacomCBS → Paramount Global; Paramount → Skydance): schema has no dated-name concept. Recommendation: renames keep the same entity id; put old names in `aliases`; optional `name_history` property for display. A rename is not a Transaction.
8. **Hash check is tamper-detection, not provenance**: hash computed at build from the same excerpt. Say exactly that in the README; optionally keep a committed `data/evidence_hashes.json` so the check compares against git, not the DB itself.
9. **Walk it yourself "Back"** must pop the trail so the verifier always sees a contiguous path.
10. **IllegalMove costs a hop**: make sure the counter increments before raising.

### 4d. LLM provider: OpenAI key works (answered 9 Dec)
The plan is provider-agnostic by design: provider and model come from `SWITCHBACK_PROVIDER` / `SWITCHBACK_MODEL`, the key from the provider's standard variable. The agent protocol is **plain JSON replies, not native tool calling**, so no tool-calling format has to change. What to build:
- `src/llm.py` with one interface (`next_move(state) -> dict`, `tell(msg)`, `complete(prompt) -> dict` for baselines) and two adapters: `openai` (key `OPENAI_API_KEY`) and `anthropic` (key `ANTHROPIC_API_KEY`). Implement OpenAI first since that is the key the owner has; keep Anthropic so judges with either key can run it.
- OpenAI: use Structured Outputs / JSON mode with the reply JSON schema; still validate locally with the same schema.
- Temperature 0: some OpenAI reasoning models reject a `temperature` parameter. Pick a non-reasoning model for the benchmark, or omit temperature for that model and note it in README.
- Token logging: normalise usage fields per provider (`prompt_tokens/completion_tokens` vs `input_tokens/output_tokens`) into one `{input, output}` record.
- Model id: do **not** hardcode from memory; check OpenAI's current model list when implementing and record the exact id in README + `bench/results.md`.
- All three benchmark systems must use the **same model** for a fair comparison. Judging does not depend on which provider; the rules only require README to name provider, model, and key location, the keyed feature shown in the video, and AI tool use disclosed.
- README BYOK block example: `SWITCHBACK_PROVIDER=openai SWITCHBACK_MODEL=<id> OPENAI_API_KEY=...`.

### 4c. Folder/repo
- The folder is the repo root (not a `switchback/` subfolder). Repo name `switchback`; Vite `base` must match the repo name.

---

## 5. Prerequisites checklist (owner to confirm)
| Item | Needed for | Status |
|---|---|---|
| Relate CLI **1.6.0** (`curl -sSfL https://relatedb.ai/install.sh \| bash`) + `relate skill install --agent claude-code` | everything | ✅ installed at `~/.local/bin/relate` (add to PATH); skill in `~/.claude/skills/relate/` |
| Python with venv; `relate-db==1.6.0` + pytest (`mcp` SDK later) | native, CLI, MCP, bench | ✅ `.venv` (Python 3.12 via `uv`; system python is 3.15) |
| Node / npm; `@relate/relate-wasm@1.6.0` | browser | ✅ Node 26, package published on npm |
| `gh` CLI logged in; GitHub Pages enabled (Actions source) | repo, hosting | ✅ gh logged in as `Genziitian`; repo **not created yet** (needs owner OK) |
| One LLM API key in `.env` (git-ignored): **OpenAI (`OPENAI_API_KEY`) or Anthropic (`ANTHROPIC_API_KEY`)** — see §4d | benchmark + video agent run. Rough budget: 30 Qs × 3 systems × up to 10 turns | ☐ (owner has an OpenAI key) |
| Devpost account + placeholder entry | submission | ☐ |
| YouTube (unlisted) or similar for video | submission | ☐ |
| SEC EDGAR full-text search (browser use is fine; scripted fetches need a User-Agent with contact info) | corpus | ☐ |
| Neo4j server / Aura | **not needed** | n/a |

## 6. Open questions for the owner
1. Corpus end date vs adding the 2025 Skydance and Oct 2026 WBD closings (see 4a).
2. Which exact OpenAI model for the benchmark (owner will use an OpenAI key, see §4d), and is there budget for ~1–3k model calls?
3. Is a second person available for the excerpt re-read before the benchmark freeze?
4. GitHub username/repo name for the Pages URL.

## 7. Schedule (IST) and gates
| When | Phase | Gate |
|---|---|---|
| Wed 14:00–16:30 | 1 Compliance & feasibility: install Relate, `NOTES_API.md`, repo + topics + MIT, `relate_client.py`, WASM smoke page on Pages | Pages URL in incognito loads WASM in a worker, hydrates 3 nodes, answers 1 param query |
| Wed 16:30–23:30 | 2 Corpus clusters 1+2, `check_seed.py`, `build_graph.py`, `.rl` | CLI: Fox News & FX differ across Mar 2019 closing; CNN has 3 owners on 3 dates |
| Thu 09:00–14:00 | 3 `walker.cypher`, `walker.py`, `verify.py`, tests, `cli.py`; clusters 3–4 + traps if verifiable | 14:00 corpus frozen |
| Thu 14:00–20:00 | 4 Freeze 30 Qs (tag `bench-frozen`), `agent.py`, baselines, `run_eval.py` | `bench/results.md` with real numbers |
| Thu 20:30–Fri 13:00 | 5 Web workbench, parity test, deploy | Every chip correct on hosted page, incognito + phone, parity green, clean console |
| Fri 13:00–22:00 | 6 MCP (cut-able), `verify.sh`, README, video, clean-clone test 20:30, submit by 22:00 | Submitted, all links work logged-out |

Phase 1 must resolve and record in `NOTES_API.md`: `--classify` CLI form + output field; Python open/run/classify calls (from `relate agent-context`); WASM `execute()` return type + `parseEnvelope`; exact `setStatementTimeout` and per-call `{readOnly:true}` shapes (from `.d.ts`); full-text index + SEARCH syntax; constraint syntax; predicate-aware shortest-path syntax. Remember 1.6.0 breaking changes: quoted string map keys are errors (use backticks); type mismatches fail at compile time.

---

## 8. Current status
**Phase 1: done, including the hosted gate.** Repo https://github.com/Genziitian/switchback (public, topics relate, relate-neo4j-hackathon, neo4j, graph-database, sec-filings). Pages https://genziitian.github.io/switchback/ loads WASM in a worker, hydrates the seed, answers the date-flip query, wasm served as application/wasm, no login needed. **Phase 2: gate passed for clusters 1 + 2 + the WSJ trap.**

Phase 1 (details in `NOTES_API.md`):
- Relate CLI / `relate-db` / `@relate/relate-wasm` all 1.6.0, probed by running. Surprises: `--param` dates must be JSON-quoted (`--param 'd="2019-03-18"'`); Python `execute()` takes one statement; WASM envelope has `execute_ms` top-level (CLI nests it in `timings`); WASM runs in plain Node (parity needs no Playwright). `SHORTEST 1 ... ->*` with relationship `WHERE` and `SEARCH ... FULLTEXT INDEX` both work.
- `src/relate_client.py` + tests; `web/` Vite 8 + React 19 + TS smoke page (engine in a module worker, wasm via `?url` import); `.github/workflows/pages.yml` (untested until pushed).
- Shell gotcha: the Bash tool runs **zsh**, which does not word-split `$var`; run loops with `bash <<'EOF'`.

Phase 2:
- `data/corpus_seed.json`: 21 entities, 5 transactions, 20 evidence passages (all verbatim from sec.gov, read in the browser via EDGAR full-text search `efts.sec.gov/LATEST/search-index`), 28 OWNED_BY (2 of them `intended` traps), 11 PARTICIPATED_IN. Every date is in `NOTES_DATES.md` with its accession.
- **Corpus window: 2013-06-28 → 2024-12-31** (`meta.corpus_start`/`corpus_end`). Start = the News Corporation separation (creates both 21CF and the new News Corp). Edges in force on that date start there.
- Modelling choices (documented in seed notes): renames keep the same id with `name_history` (21CF→TFCF, Discovery→WBD, Time Warner→WarnerMedia); FX/studio/Nat Geo edges are split at 2019-03-20 so each half cites its own filing; holding companies inside WBD after 2022 are not modelled (CNN→WBD directly); Time Warner→AT&T ends 2022-04-08 when the WarnerMedia Business left AT&T; Nat Geo is `majority` (~70%).
- `src/seed_model.py`, `src/check_seed.py` (dup ids, dangling refs, enums, unconfirmed dates, unrecorded accessions, overlaps of controlling intervals, excerpt ≤120 words, sec.gov URLs), `src/build_graph.py` (→ `data/seed.cypher`, `data/evidence_hashes.json`, `data/switchback.rl`, count check).
- Gate (also `tests/test_store_gate.py`): Fox News 2019-03-18 → 21CF, 2019-03-19 → Fox Corp; FX 2019-03-19 → 21CF, 2019-03-20 → Disney (via 21CF); CNN 2017 → Time Warner (3 nodes), 2018-06-14 → AT&T (CNN>Turner>TW>AT&T), 2023 → WBD; WSJ → News Corp. 16 tests green.
- WASM hydrates the real `seed.cypher` (`npm run smoke` in `web/`).
- Found while gating: a date before `corpus_start` gives a zero-hop "path" (asset is its own top). The walker/verifier must treat "asset has no valid edge on D" as NO_QUALIFYING_PATH (§4b item 2).

Phase 3 (done, ahead of schedule):
- `queries/walker.cypher`: `meta, find, here, edges, step, evidence, parent, ground_truth` (split on `// @name`). `edges` returns OWNED_BY in both directions valid on the date **plus** PARTICIPATED_IN rows (transaction info inline, `steppable: false`, view-only: §4b item 4 resolved).
- `src/verify.py`: pure verifier with all §4b fixes: path continuity (start, hop links, answer == last hop), zero-hop never verifies, `qtype ∈ {direct_owner, ultimate_owner, is_owned_by}`, controlling = wholly_owned/majority/voting (jv_minority never answers), half-open dates, corpus window, hash vs DB **and** committed `data/evidence_hashes.json`.
- `tests/verifier_cases.json`: 20 shared vectors (to be reused by vitest for `web/src/verify.ts`).
- `src/walker.py`: `Walker(store, as_of, budget)`; illegal move costs a hop before raising; budget → `BudgetExhausted`; statement timeout → `BudgetExhausted`; `back()` pops; `log` records every statement with execute_ms.
- `src/scenarios.py` + `queries/scenarios.json` (14 headline scenarios, shared with the browser chips): deterministic runner; scripted careless moves get refused, walker backs up. SEARCH_INCOMPLETE is deterministic (budget 2 on CNN 2020, 3 hops needed; §4b item 6). Upward walk is exhaustive because check_seed forbids overlapping controlling parents.
- `src/cli.py`: `check | find | edges | ask [--owner] | walk` (interactive Walk it yourself in the terminal).
- `tests/test_readonly.py`: every statement classifies `r` via Python **and** via `relate query --classify`. `tests/test_walker.py`: refusal, expiry, view-only, budget, back, "Fox" ambiguous, intended trap, ground truth, all scenarios. **76 tests green.**
- `verify.sh` exists and passes in ~2 s.

Git layout: the public `main` starts from one squashed commit (the earlier local commits contained `docs/`, which the owner did not approve publishing; a history rewrite was blocked, so `local-history` keeps the old commits on the Mac only, **never push it**). `docs/` is git-ignored. Relate telemetry left at its default (owner did not answer).

Phase 5 (core done, live): browser workbench in `web/`, following the winners review (`frontend_recommendations.md` from the coordinator).
- No landing page: opens on the Fox News / Disney question mid-answer. URL hash holds the whole state (`#/walk?s=..&d=..&t=edge,..&c=1&b=..&x=ev,..`), so every view is a link.
- `web/src/lib/`: TS ports `verify.ts`, `walker.ts`, `runWalk.ts`, plus `state.ts` (hash state) and `compute.ts` (rebuilds the view from state, live in Relate). `walker.cypher` gained `stats`, `milestones`, `lineage`, `intervals`.
- Components: `PathCanvas` (walk drawn as a switchback trail; ghost legal moves; intended moves amber), `Tracks` (ownership timeline), `Passage` (excerpt, live SHA-256 vs committed hash, tamper toggle that freezes the trail so the refusal stays visible), `Inspector` (statement log, execute_ms, live `classify()`), About drawer, boot toast, play-time sweep, keys ← → [ ] b i.
- Tests: 37 vitest (verifier vectors, 14 scenarios on WASM in Node, every statement classifies `r`, tamper, native↔WASM parity). CI runs vitest without the parity test (needs the Python venv).

Phase 4 (in progress, 9 Dec ~17:30 IST):
- `src/llm.py`: system prompt, `parse_move`, `ChatLLM` base (notes folded into the next user turn, token totals), `OpenAILLM` (stdlib HTTP, JSON mode, temperature 0 or omitted), `load_dotenv`, `from_env`.
- `src/llm_anthropic.py`: `AnthropicLLM` on the official `anthropic` SDK (2.18, lazy import). No temperature (current Claude models reject sampling params); thinking always on, so full content blocks go back into history and history is never trimmed. Optional `SWITCHBACK_EFFORT`. No server-side refusal fallback yet (a refusal counts as an invalid reply).
- `src/agent.py`: `model_state` + `run_agent`. Verifier decides; invalid reply costs a hop, retried once (two in a row → SEARCH_INCOMPLETE); invented edge refused and told back; failed conclusion told back; turn cap 2×budget; abstain → NO_QUALIFYING_PATH.
- CLI: `python -m src.cli agent ID DATE [--owner X] [--log run.json]`.
- Tests: `tests/test_agent.py` (10, scripted model on the real store), `tests/test_llm.py` (16).
- Benchmark built: `bench/questions.jsonl` (30 Qs, 6 per family A–E, each checked against the store by `tests/test_bench_questions.py`), **tagged `bench-frozen`**; `bench/score.py` (one scorer: correct, evidence_valid = cites exactly the true-path passages, invented ids, negatives abstained, with denominators); baselines `bench/baselines/text_to_cypher.py` (classified read-only, one retry) and `passages.py` (top-8 word-overlap retrieval); `bench/run_eval.py` (`--limit`, `--only`, `--systems`, `--max-tokens`, writes `bench/runs/<stamp>/` and `bench/results.md|json`).
- `.env` exists (git-ignored) with `SWITCHBACK_MODEL=gpt-4.1-mini-2025-04-14` (cheap, non-reasoning, temperature 0, dated snapshot). **Blocked: OpenAI returns `credit_balance_exhausted` for this key** — the $20 credits are probably on another org/project. No benchmark run has happened.

Not done / waiting:
- Clusters 3 (Viacom/CBS/Paramount) and 4 (Comcast/NBCU/Sky/Hulu) not started. Hulu stake facts already seen: 21CF ~33% (FY2013 10-K); Disney 60% after 2019-03-20 and 67% in May 2019 (Disney FY2019 10-K, acc 0001744489-19-000225).

## 9. Next steps (in order)
**11 Dec ~16:00 IST status:** benchmark DONE on Claude Haiku 5.5 (`claude-haiku-5-5`, Anthropic key in `.env`, ~$0.05): Switchback 30/30 correct, 19/19 evidence-valid; text-to-Cypher 29/30 (E6: reversed edge, "Dow Jones owns News Corp"); passages 27/30, evidence 3/18. Committed `bench/runs/20261211T093907Z/`, `bench/results.md`, `bench/replay.json`. Live Agent replay arena deployed. README rewritten judge-first + JUDGES.md. Fixed: abstain is NQP only when the engine confirms (else SEARCH_INCOMPLETE); `direct_owner` refused on group-level (`indirect`) links; lenient JSON reading for all systems. **Left:** video (≤2 min, script in docs/WINNING_PLAN.md), Devpost entry, logged-out link check, submit by Fri 22:00 IST (hard: Sat 07:30 IST).

**10 Dec: the priority order is now `docs/WINNING_PLAN.md`** (private, on the Mac). It comes from reading past Neo4j winners and the official judging line: six equal criteria — creativity, usefulness, completeness, clarity, connected context, AI/agentic use. Summary: P0 = real model runs + results table, Agent replay arena (real run vs text-to-Cypher on a trap), judge-first README + JUDGES.md. P1 = "who owns CNN today" (Skydance 2025/2026, only with SEC accessions, 3 h box), MCP-in-Claude capture, video, Relate agent-feedback. Weakest today: AI (no runs yet) and clarity (README still WIP).

1. ✅ Repo + topics + Pages done. Pushing to `main` redeploys Pages automatically. Actions warns that checkout/setup-node v4 run on Node 24 (harmless; bump if a v5 is confirmed).
2. Clusters 3–4 + Hulu (jv_minority/majority shares) + Comcast-as-Sky/21CF-bidder trap, only if verifiable (same EDGAR workflow via the browser: `efts.sec.gov/LATEST/search-index?q=...&forms=8-K&dateRange=custom&startdt=..&enddt=..`; add dates to NOTES_DATES first; add scenarios). Corpus freezes Thu 14:00 IST.
3. Phase 4 remaining: once the key has credits, `python -m bench.run_eval --limit 3` (smoke), then `python -m bench.run_eval` (full, ~0.75M tokens ≈ under $1 on gpt-4.1-mini), commit `bench/runs/` + `bench/results.md`, then feed a recorded walker run into the browser Agent replay tab.
4. Phase 6: MCP server done (`python -m src.mcp_server`). Left: video, Devpost.
5. Phase 5 (core done 9 Dec): remaining polish only. Agent replay tab is an honest placeholder until Phase 4 records runs (`bench/` results → replay arena, results table). Optional: QR code to the live link, mobile pass.

Commit style (owner, 9 Dec): aim for 100+ commits before submission, but every commit is a real unit of work (one feature/fix/test/doc), pushed to `main` as it lands. No filler. Messages short and human: `area: what changed` (e.g. `agent: retry once on an invalid reply`).

Environment notes for any agent: `export PATH="$HOME/.local/bin:$PATH"`; use `.venv/bin/python`; `cd web && npm ci` once. Rebuild the store with `.venv/bin/python -m src.build_graph` (never edit the `.rl`). The scratch generator used to write the first seed is not in the repo: edit `data/corpus_seed.json` directly from now on.

## 10. How to resume (for any agent)
1. Read this file, then the relevant phase in `docs/plan_extracted.txt` (search "Phase N").
2. Check `git log --oneline -20` and `git status` to see what actually exists; trust the repo over this file if they disagree, then fix this file.
3. Check `NOTES_API.md` before writing any Relate call; check `NOTES_DATES.md` before adding any date.
4. Run `./verify.sh` (once it exists) to see the health of the build.
5. Work on the earliest phase whose gate hasn't passed. Respect the cut list in §3.
6. When you stop: update §8 Current status, §9 Next steps, and append to §11 Log. Commit with a message saying what changed.
7. Never: hand-edit `data/switchback.rl` (always `build_graph.py`); add a date without an accession number; change `bench/questions.jsonl` after the `bench-frozen` tag; commit keys or `.env`; push risky changes to `main` during judging (12–16 Dec).

## 11. Log
- **2026-12-09 ~14:10 IST** — Claude: read the 28-page plan, found folder empty, wrote this handoff. Flagged corpus end-date issue (Skydance/WBD Oct 2026) and 10 spec gaps (§4). No code yet.
- **2026-12-09 ~14:15 IST** — Claude: owner asked whether an OpenAI key works. Yes; recorded the provider adapter decision in §4d.
- **2026-12-09 ~14:50 IST** — Claude: Phase 1 built and verified locally (Relate 1.6.0 installed, NOTES_API.md, relate_client + tests, WASM smoke page in worker, Pages workflow). Corpus end date set to 2024-12-31 per coordinator default. Not pushed: waiting on owner OK for repo + Pages.
- **2026-12-09 ~15:45 IST** — Claude: Phase 2 for clusters 1+2 + WSJ trap: seed from SEC filings, NOTES_DATES.md, check_seed, build_graph, committed .rl; CLI gate passed; corpus window 2013-06-28 → 2024-12-31.
- **2026-12-09 ~16:30 IST** — Claude: Phase 3 done: walker.cypher, verify.py (all §4b fixes), walker.py, scenarios, CLI, read-only classify tests (Python + CLI), verify.sh. 76 tests green, 14/14 scenarios.
- **2026-12-09 ~15:35 IST** — Claude: owner approved publishing. Public repo + topics, squashed clean `main` (docs/ kept private), Pages enabled and deployed; hosted gate passed.
- **2026-12-09 ~16:00 IST** — Claude: Phase 5 core: creative workbench (switchback trail map, ownership tracks, live hash + tamper, Relate inspector, deep links). 37 vitest + Python checks green; all chips checked in a local preview, then pushed.
- **2026-12-09 ~16:10 IST** — Claude: restyled the workbench as a dashboard after the owner's reference screenshot: legend bar, dotted-grid trail canvas with thin colour-coded edges (green verified, amber intended, red refused, grey legal move), floating zoom/search/move controls, timeline dock, right panel tabs Evidence (hop cards, passage, evidence table with filters) / Questions / Console / About. IBM Plex Sans + Mono, self-hosted via @fontsource.
- **2026-12-09 ~16:50 IST** — Claude: owner asked for 100+ real commits. Started Phase 4 with `src/llm.py` (reply schema `parse_move`, `normalise_usage`, `ScriptedLLM` test double) + `tests/test_llm.py`. Next: OpenAI adapter (check current model ids first), Anthropic adapter, `src/agent.py` + tests with ScriptedLLM, CLI `agent` command, bench question generator (freeze after corpus freeze Thu 14:00). `.env` not present yet.
- **2026-12-09 ~17:30 IST** — Claude: Phase 4 agent core in 15 small commits: agent state + loop, refusals told back, invalid-reply retry, turn cap, system prompt, chat base, OpenAI + Anthropic adapters, env/.env setup, CLI `agent`. 108 Python tests green.
- **2026-12-09 ~18:00 IST** — Claude: benchmark built in small commits (30 questions frozen + tagged, scorer, two baselines, run_eval, clear no-credit error). Live run blocked: OpenAI key has no credits. 151 Python tests green.
- **2026-12-09 ~23:55 IST** — Claude: key present but OpenAI still reports no credits (smoke run refused). Fixed run_eval silently ignoring unknown system names. Added `src/mcp_server.py` (stdlib MCP over stdio: find_entity, legal_moves, verify_walk, evidence; read-only) + 10 tests + README section. Web: phone layout, keyboard shortcuts overlay.
- **2026-12-10** — Claude: researched past Neo4j hackathon winners + Relate judging; wrote docs/WINNING_PLAN.md (score now vs after, P0/P1/P2, video script, schedule).
- **2026-12-11 ~16:00 IST** — Claude: full benchmark on Claude Haiku 5.5, replay arena live, README/JUDGES.md, two correctness fixes (abstain confirmation, direct-owner on indirect links). 167 Python + 38 web tests green; 56 commits pushed.

## Status, 11 Dec 16:50 IST
- Fixed the strict-review gaps: 1,093-node store (1,042 WBD Exhibit 21 names), "who owns CNN today" from Skydance's Nov 2026 10-Q (`LATEST_DISCLOSURE`), plain-English questions (`src/question.py`, 39/39 over 3 repeats), full-context baseline (29/30, exact filings 5-6/20), live MCP trial (2/2), source audit of all 22 excerpts against sec.gov.
- README and JUDGES updated; site redeployed; 186 Python + 38 web tests green.
- Left for the owner: record the 2-minute video, then submit on Devpost using `docs/DEVPOST.md` (private, git-ignored).

## Status, 11 Dec ~17:20 IST
- SEC layer at scale: `src/edgar.py` imported 58 Exhibit 21 filings from 20 media groups (2015–2026): 5,183 companies, 1,125 changed groups. Store is 5,310 nodes / 15,496 rels. New verdicts LISTED / NOT_LISTED / CONTRADICTED; claim checker (`src/claims.py`, CLI `claims`, MCP `check_claim`); MCP `company_history`; browser company explorer at `#/filings`.
- Benchmark v2 (176 generated questions, tag `bench-v2-frozen`): Switchback 352/352 on gpt-5.4-mini and 176/176 on Claude Haiku 5.5, 0 false owners; text-to-Cypher 92.9% / 98.9%; the model alone 65.3% / 63.1%. Pre-fix run (341/352) kept in `bench/v2_runs/before-fix/`. Details in `bench/v2_results.md`.
- README, JUDGES and docs/DEVPOST.md updated; site redeployed and checked; 268 Python + 38 web tests green; 123 commits.
- Left for the owner: record the video, then submit on Devpost from `docs/DEVPOST.md`.

## Status, 11 Dec (late)
- Listed walks: 1,000+ Exhibit 21 companies are walkable as `LISTED` hops (listing windows end at the next list, one year, or the first reviewed deal). Top-of-chain message; brands (`data/brands.json`, 48); browser claim page at `#/check`; MCP `verify_walk` reports `LISTED`.
- Benchmark v3 (130 held-out brand questions, tag `bench-v3-frozen`): Switchback 129/130 GPT, 128/130 Claude, 0 false owners, misses all refusals. One disclosed fix round; pre-fix runs in `bench/v3_runs/before-fix/`. No further tuning on v3. Draft check (`bench-claims-frozen`): 100/100 GPT, 49/50 Claude, 0 wrong verdicts. Details in `bench/v3_results.md`.
- Scorer now credits intermediate parents and aliases (after the runs; raises baselines only; disclosed).
- README, JUDGES, docs/DEVPOST.md and docs/VIDEO_SCRIPT.md updated; site redeployed and checked; 346 Python + 55 web tests green; 150 commits.
- Left for the owner: record the video, then submit on Devpost from `docs/DEVPOST.md`.

## Status, 12 Dec ~02:00 IST
- The Devpost page gives the rubric: Relate and connected context 30, functionality 25, usefulness 20, documentation 15, creativity 10. JUDGES.md now maps to it.
- The bare site address is the landing page; the app is at `#/walk`, `#/check`, `#/deals`, `#/filings`, `#/replay`. `#/v2` and `#/v3` still open the landing page.
- New page `#/deals` (Follow a deal): queries `deal_groups`, `deal_moves`, `deal_outlets` in `queries/walker.cypher`; `tests/test_deals.py` checks them against the raw exhibits. 356 Python + 55 web tests.
- Demo video re-recorded from the live app: 87 s, 1080p, captions, no sound. Voiceover script in `docs/VIDEO_SCRIPT.md`.
- Left for the owner: voiceover (optional), YouTube upload, Devpost submission from `docs/DEVPOST.md` before 07:30 IST.
