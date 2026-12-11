<h1 align="center">Switchback</h1>

<p align="center"><b>Ask who owned a media company on any date, and get the path and the SEC filing behind every step. Never a guess.</b></p>

<p align="center"><b>0 false owners in 964 answers on two model families.</b> The same models on their own named wrong owners up to 17% of the time.</p>

> *"Did Disney get Fox News when it bought 21st Century Fox?"*
>
> **No.** Fox News moved to the new Fox Corporation on 19 March 2019, **one day before** Disney's deal closed. FX, from the same company, went to Disney. Switchback shows both paths, each hop backed by a verbatim SEC filing, and flips the answer when you change the date by one day.

<p align="center"><img src="assets/date-flip.gif" alt="The answer changes with the date: Fox News goes to Fox Corporation on 19 March 2019, FX goes to Disney on 20 March 2019" width="900"></p>

<p align="center">
<a href="https://genziitian.github.io/switchback/"><img src="https://img.shields.io/badge/%E2%96%B6%20%20Try%20it%20in%20your%20browser-no%20install%20%C2%B7%20no%20key-16a34a?style=for-the-badge&labelColor=15803d" height="38" alt="Try it in your browser"></a>
<a href="JUDGES.md"><img src="https://img.shields.io/badge/For%20judges-1%20%C2%B7%205%20%C2%B7%2015%20min-6d4aff?style=for-the-badge&labelColor=4c1d95" height="38" alt="For judges: 1, 5 or 15 minutes"></a>
<a href="https://genziitian.github.io/switchback/#/replay"><img src="https://img.shields.io/badge/Watch%20Claude%20walk-agent%20replay-d97706?style=for-the-badge&labelColor=92400e" height="38" alt="Watch Claude walk: agent replay"></a>
<a href="https://genziitian.github.io/switchback/video/walkthrough.mp4"><img src="https://img.shields.io/badge/Watch-87%20second%20demo-b91c1c?style=for-the-badge&labelColor=7f1d1d" height="38" alt="Watch the 87 second demo"></a>
</p>
<p align="center"><sub>Relate 1.6.0 · one read-only file · runs in your browser tab (WebAssembly) · 356 Python and 55 web tests · MIT</sub></p>

---

## Use case
**The problem.** Newsrooms often get one question wrong: *who owned this outlet on that day?* Media companies merge, spin off and rename, and a deal that is signed is not yet closed. A model answering from memory gives the owner it remembers, not the owner on the date, and it can't show a filing. Switchback answers from SEC filings, one dated hop at a time. It covers 5,183 SEC-listed media companies and 48 brand names editors use (*CNN*, *ESPN*, *the New York Post*), and it **checks a claim or a whole draft** before it publishes.

**Who it's for:**
- **A reporter or editor** checking *"Comcast owned CNN in June 2020"* before it prints: [contradicted, it was AT&T](https://genziitian.github.io/switchback/#/check?s=CNN&o=Comcast&d=2020-06-15), with the filing to cite.
- **A fact-checker or archivist** adding an ownership disclosure to an old story: the owner on the day it ran, not today's.
- **An AI writing assistant** that must not guess: the same check over MCP.

**The relationships that matter.** Ownership is a **path over dated relationships**, and the answer lives in the path, not in any one document:

| Question | Answer | Why a document search gets it wrong |
|---|---|---|
| Did Disney get Fox News? (20 Mar 2019) | **No**: Fox News → Fox Corporation | The same deal sent FX to Disney. The split is visible only by following each asset's own edge. |
| Who owned CNN on 1 Jun 2020? | **AT&T**: CNN → Turner → Time Warner → AT&T | Three hops, two filings: the answer needs all of them, chained in order and each valid on the date. |
| Did AT&T own Time Warner in 2017? | **No**: signed Oct 2016, closed 14 Jun 2018 | The October 2016 merger agreement already describes the deal. Only the edge's `intended` status and its dates say it hadn't closed. |
| Who owned CNN on 1 Jun 2023? | **Warner Bros. Discovery** | One day, 8 Apr 2022, ends three edges and starts a new one. |
| Who owns CNN today? | **Skydance Corporation**, per its 10-Q filed 9 Nov 2026 | Past the end of the reviewed walks, so the answer is labelled `LATEST_DISCLOSURE`: the newest filing, quoted and linked, not a verified path. |

The same facts as a timeline. Each bar is the owner at the top of the chain on that day:

```mermaid
gantt
  title Top of the ownership chain, by date. Red = deal signed, not closed: walkable, never verified
  dateFormat YYYY-MM-DD
  axisFormat %Y
  todayMarker off
  section FOX News
  21st Century Fox            :2013-06-28, 2019-03-19
  Fox Corporation (19 Mar 2019) :active, 2019-03-19, 2024-12-31
  section FX
  21st Century Fox            :2013-06-28, 2019-03-20
  Disney deal signed          :crit, 2017-12-13, 2019-03-20
  Disney (20 Mar 2019)        :active, 2019-03-20, 2024-12-31
  section CNN
  Time Warner                 :2013-06-28, 2018-06-14
  AT&T deal signed            :crit, 2016-10-22, 2018-06-14
  AT&T (14 Jun 2018)          :active, 2018-06-14, 2022-04-08
  Warner Bros. Discovery      :active, 2022-04-08, 2024-12-31
```

**One deal moves many companies.** [Follow a deal](https://genziitian.github.io/switchback/#/deals?g=ent_21cf) starts from a group's last SEC list and asks Relate where each company went next. 21st Century Fox's last list had 16: 3 are now on Fox Corporation's list, 3 on Disney's, and 10 on no list we hold. [Time Warner's](https://genziitian.github.io/switchback/#/deals?g=ent_time_warner) had 127, and 101 are now on Warner Bros. Discovery's. The same page walks each outlet to its new owner.

<p align="center"><a href="https://genziitian.github.io/switchback/#/deals?g=ent_21cf"><img src="assets/follow-deal.png" alt="Follow a deal: 16 companies on 21st Century Fox's last list; 3 went to Fox Corporation, 3 to Disney, 10 are not listed again" width="800"></a></p>

When the evidence isn't there, Switchback says so, and says how sure it is:

| Verdict | Means |
|---|---|
| ✓ `VERIFIED` | A connected path of completed ownership links, each valid on the date, each with an SEC passage whose hash matches the repository. |
| ≡ `LISTED` | The path opens with a group's own Exhibit 21, current on that date (exhibit hash checked), then any verified hops. Proves the company was in the group, not which subsidiary held it. |
| ✗ `CONTRADICTED` | A claim names an owner that is not on the path the verifier accepts; the reply names the real one. |
| `NOT_LISTED` | The group's later list no longer names the company, or its last list stopped being current. |
| ⚠ `NO_QUALIFYING_PATH` | No such path *in this reviewed dataset, on this date*. Reported only when the engine's own exhaustive search confirms it. |
| ⏸ `SEARCH_INCOMPLETE` | The walk stopped early (budget, timeout, or the model gave up). Never reported as a negative. |

## How it uses Relate
- **Mode: single file**, `data/switchback.rl`, committed and opened `--read-only`. The browser uses **in memory** (`:memory:`), hydrated from the same statements.
- **Why this mode:**
  - **The file is the evidence.** Every edge cites a filing, and the file is reviewed like code. A judge can download the one file and reproduce every answer, and a single file is easy to diff, hash and ship.
  - **Read-only, because nothing at query time may change the evidence.** The CLI, the Python API, the agent and the MCP server all open it `--read-only`. Every statement classifies as `r`, checked by `classify()` and by `relate query --classify` ([`tests/test_readonly.py`](tests/test_readonly.py)).
  - **In memory in the browser, because WebAssembly has no file system.** `@relate/relate-wasm` loads [`data/seed.cypher`](data/seed.cypher), the same statements the file was built from, into `:memory:` in a Web Worker. A parity test proves native and WASM return the same rows, so the live demo needs no server, key or install.
  - **Not a directory:** there is one store, built once and never written at run time, so a directory adds nothing.
- **What the graph models:** two layers of media ownership, **5,310 nodes and 15,496 relationships**.
  - **Ownership layer, hand-checked:** 21 entities and 28 dated `OWNED_BY` edges. Each edge carries `valid_from`, `valid_to`, `status` (completed or only signed) and `control_type`, and cites a verbatim SEC passage whose SHA-256 is committed. This layer gives `VERIFIED` answers.
  - **Disclosure layer, imported by code:** every row of **58 SEC Exhibit 21 subsidiary lists** from **20 media groups**, 2015–2026 ([`src/edgar.py`](src/edgar.py); no model reads a filing). There are **5,183 legal companies**, one node per legal name, so a company listed by Time Warner in 2017 and by Warner Bros. Discovery in 2023 is the *same node*. **1,125 companies changed groups**, and one query finds them. This layer gives `LISTED` answers.
  - **The bridge:** `(:Group)-[:SAME_AS]->(:Entity)` lets a walk start at any listed company, take its group's current list, and continue up the verified edges.

```mermaid
flowchart LR
  A["(:Entity)<br/>21 · name, aliases"] -- "[:OWNED_BY] × 28<br/>valid_from · valid_to<br/>status · control_type<br/>evidence_id · indirect" --> B["(:Entity)<br/>owner"]
  A -- "[:PARTICIPATED_IN] × 11<br/>role" --> T["(:Transaction)<br/>5 · tx_kind · effective_date"]
  B -. "each OWNED_BY cites one<br/>by evidence_id" .-> EV["(:Evidence)<br/>20 · accession · filing_date<br/>excerpt · sec.gov url"]
  L["(:ListedName)<br/>5,183 legal companies"] -- "[:LISTED_IN {country}] × 15,391" --> D["(:Disclosure)<br/>58 Exhibit 21 lists<br/>period · valid_to<br/>accession · sha256"]
  D -- "[:FILED_BY]" --> G["(:Group)<br/>20 media groups"]
  G -- "[:SAME_AS] × 6" --> B
  A -- "[:REPORTED_IN]" --> PF["(:PortfolioFiling)<br/>2 · latest filing · excerpt"]
  classDef relate fill:#6d4aff,stroke:#4c1d95,color:#fff
  classDef ev fill:#0e7490,stroke:#164e63,color:#fff
  classDef tx fill:#52525b,stroke:#27272a,color:#fff
  class A,B relate
  class EV,D,PF ev
  class G relate
  class L tx
  class T tx
```

**The agent never writes a query.** Relate offers only the moves that are legal on that date, the model picks one, and plain code (the verifier) decides the verdict:

```mermaid
flowchart LR
  Q(["Question + date"]) --> R[("Relate offers<br/>legal moves")] --> M["Model picks<br/>one move"] --> V["Verifier checks<br/>every hop and hash"] --> A(["Verdict: code has<br/>the last word"])
  M -. "loop" .-> R
  classDef model fill:#d97706,stroke:#92400e,color:#fff
  classDef relate fill:#6d4aff,stroke:#4c1d95,color:#fff
  classDef code fill:#16a34a,stroke:#14532d,color:#fff
  class M model
  class R relate
  class V,A code
```

This is the [Graph-Walking Agent Cursor](https://github.com/jexp/relate-ideas/blob/main/Project/the-graph-walking-agent-cursor.md) from the Relate ideas list, built and measured. Text-to-Cypher still has its place: Neo4j's own [Text2Cypher](https://arxiv.org/abs/2412.10064) work makes free queries good, and Claude's text-to-Cypher scored 98.9% on our generated set. But a wrong query can return a confident owner with a real filing attached, and a walk can only stop. So walking is the default for the agent, and the query stays for experts. The full loop, with a turn-by-turn walk, is in [HOW_IT_WORKS.md](HOW_IT_WORKS.md).

**Relate features used:**

| Relate feature | Where |
|---|---|
| Single-file store, `--read-only` | [`data/switchback.rl`](data/switchback.rl): 5,310 nodes and 15,496 relationships, 3.5 MB. Built in a temp file and swapped in only after every count matches every source file |
| WebAssembly in the browser | `@relate/relate-wasm` in a Web Worker hydrates `:memory:` from the same [`data/seed.cypher`](data/seed.cypher); a parity test proves native and WASM return the same rows |
| `classify()` | Every statement in [`queries/walker.cypher`](queries/walker.cypher) classifies as `r`, checked through the Python API **and** `relate query --classify` ([`tests/test_readonly.py`](tests/test_readonly.py)); the browser Console shows it live |
| `date` values on relationships | Half-open validity intervals on every `OWNED_BY` edge |
| `SHORTEST 1` with a relationship predicate | The browser's independent cross-check of every answer |
| Full-text index `SEARCH` | Two indexes: outlet names and aliases (flags "Fox" as ambiguous), and 5,183 legal company names (ranks "Cable News Network" candidates). Query syntax in names like *Spacial (Mauritius) Ltd.* is escaped |
| `CALL { … UNION … }`, `NOT (n)-[:LISTED_IN]->(a)` | Year-on-year diff of a group's subsidiaries: who joined, who left |
| One question over both layers | `deal_moves` goes company → last list → next list → group; `deal_outlets` follows `OWNED_BY` paths up to the group before the deal, then `SHORTEST 1` to the owner at the top after it. A test checks the result against the raw exhibits ([`tests/test_deals.py`](tests/test_deals.py)) |
| Aggregation over paths | `changed_hands`: legal names listed by more than one group, with each group's first and last year |
| Strings and `date()` in one predicate | A listed move is legal when `d.period <= $as_of AND date($as_of) < d.valid_to`: five statements (`listed_here`, `listed_edges`, `listed_step`, `group_here`, `disclosure`) let the same walker and verifier run over all 5,183 companies, in Python and in the browser |
| Statement timeouts, `execute_ms` | A timeout becomes `SEARCH_INCOMPLETE`; `execute_ms` is shown on every hop |

One file of named statements ([`queries/walker.cypher`](queries/walker.cypher), split on `// @name`) is used by both Python and TypeScript. What we learned about Relate's API by running it is in [`NOTES_API.md`](NOTES_API.md).

## Setup and run
**In the browser (1 minute, no install):** [Check a claim](https://genziitian.github.io/switchback/#/check) · [Did Disney get Fox News?](https://genziitian.github.io/switchback/#/walk?s=disney_fox_news&d=2019-03-20) · [CNN in 2020](https://genziitian.github.io/switchback/#/walk?s=cnn_2020&d=2020-06-01) · [Signed is not closed](https://genziitian.github.io/switchback/#/walk?s=intended_trap) · [Tamper test](https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019) · [Follow a deal](https://genziitian.github.io/switchback/#/deals?g=ent_21cf) · [Agent replay](https://genziitian.github.io/switchback/#/replay) · [Company explorer](https://genziitian.github.io/switchback/#/filings?q=CNN)

**Prerequisites:** Python 3.12, git, and the Relate 1.6.0 CLI. No API key is needed for anything except the live agent.

**Install and reach a first result (about 5 minutes):**
```bash
git clone https://github.com/Genziitian/switchback && cd switchback
python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt   # relate-db 1.6.0, pytest, anthropic
curl -sSfL https://relatedb.ai/install.sh | bash                        # Relate CLI 1.6.0
./verify.sh                                                             # seed checks, tests, 14 scenarios, read-only proof
.venv/bin/python -m src.cli ask ent_fox_news 2019-03-20 --owner ent_disney   # first result: NO_QUALIFYING_PATH, Fox News → Fox Corporation
.venv/bin/python -m src.cli walk ent_cnn 2020-06-01                     # walk it yourself, one legal move at a time
```

**With a model** (put the key in a git-ignored `.env`; template in [`.env.example`](.env.example)):
```bash
SWITCHBACK_PROVIDER=anthropic   SWITCHBACK_MODEL=claude-haiku-5-5   ANTHROPIC_API_KEY=...   # or openai, gpt-5.4-mini, OPENAI_API_KEY
.venv/bin/python -m src.cli question "Who owns CNN today?"               # plain English: one model call, then Relate answers
.venv/bin/python -m src.cli claims "Comcast owned CNN in June 2020."    # check every ownership claim in a draft
.venv/bin/python -m src.cli agent ent_cnn 2020-06-01 --log run.json     # one live walk, with the model's reasons
```

**From Claude, over MCP** (no key, stdio, same read-only file): `claude mcp add switchback -- $PWD/.venv/bin/python $PWD/src/mcp_server.py`, then ask *"who owned CNN on 1 June 2020?"*.

| Tool | What it does |
|---|---|
| `find_entity` | Name or alias search; says when a name is ambiguous ("Fox"). |
| `legal_moves` | The ownership edges you may walk from an entity on a date. |
| `verify_walk` | Replays a list of edge ids through the verifier: `VERIFIED` with per-hop evidence, or `REFUSED` with the reason. |
| `evidence` | The verbatim SEC passage behind an edge. |
| `latest_disclosure` | The newest reviewed filing for an entity (for *"who owns it today?"*), with its date and SEC link. |
| `filing_group` | Which group listed an exact legal name in its year-end Exhibit 21. |
| `company_history` | Any of the 5,183 listed companies: every group that listed it, year by year, with the 10-K links, and an id to walk from (`legal_moves` then offers `LISTED_IN`). |
| `check_claim` | *"X was owned by Y on D"*: `VERIFIED`, `LISTED`, `CONTRADICTED` (naming the real owner) or `NOT_LISTED`, with the citation. |

The tools map onto the cursor idea's tool set:

| Cursor idea | Switchback |
|---|---|
| `open` | `find_entity`, or `company_history` for any listed company: a node id to start from |
| `next_hop(node, goal)` | `legal_moves`: only the edges valid on the date, typed (`OWNED_BY`, `LISTED_IN`) |
| `gather` | `evidence`: the verbatim passage or the exhibit behind an edge |
| `walk-summary` | `verify_walk`: the trail replayed through the verifier, with a tier (`VERIFIED` / `LISTED`) or the reason it was refused |

Every benchmark, importer and audit command is listed in [HOW_IT_WORKS.md](HOW_IT_WORKS.md#every-command).

## Where the data lives
| Path | What |
|---|---|
| [`data/switchback.rl`](data/switchback.rl) | **The persistent store**: one Relate file, 3.5 MB, opened read-only. Built in a temp file and swapped in only after every count matches every source file. |
| [`data/seed.cypher`](data/seed.cypher) | The statements the store is built from; the browser loads them into `:memory:` |
| [`data/corpus_seed.json`](data/corpus_seed.json) | The hand-checked ownership layer; every date has an accession number in [`NOTES_DATES.md`](NOTES_DATES.md) |
| [`data/exhibit21/`](data/exhibit21/), [`data/edgar_manifest.json`](data/edgar_manifest.json) | The 58 parsed Exhibit 21 lists, with accession and SHA-256 per filing |
| [`data/evidence_hashes.json`](data/evidence_hashes.json), [`data/source_audit.json`](data/source_audit.json) | The committed hash of every passage, and the audit of each one against sec.gov |
| [`data/brands.json`](data/brands.json) | 48 reviewed brands mapped to the legal names in the lists |

Rebuild it with `python -m src.build_graph`; the file is never edited by hand.

## Results
Three frozen question sets, generated by code with truth decided by code, on two model families. Every reply is logged.

| Set | What it asks | Switchback | Text-to-Cypher | Model alone |
|---|---|---|---|---|
| [**v2**](bench/v2_results.md): 176 legal names from Exhibit 21, frozen `bench-v2-frozen` | owner on a date, true and false claims, companies that **changed groups**, **invented** companies | GPT **528/528** (3 repeats) · Claude **176/176** · **0 false owners** | 92.9% · 98.9%, 1 false owner | 65.3% · 63.6%, **16.8% · 4.5% false owners** |
| [**v3, held out**](bench/v3_results.md): 130 brands and outlets, reworded by a model, frozen `bench-v3-frozen` | *"Hey, who owned CNN back on March 18, 2018?"* | GPT **129/130** · Claude **128/130** · **0 false owners**; the 3 misses are refusals | 33.1% · 91.5% (5,608 tokens/q) | 88.5% · 96.9%, **9.2% · 2.3% false owners** |
| [**Drafts**](bench/v3_results.md#checking-drafts): 25 paragraphs, 50 planted claims, frozen `bench-claims-frozen` | is each ownership claim in the paragraph true? | GPT **100/100** (2 repeats) · Claude **49/50** · **0 wrong verdicts** | — | 88/100 · 48/50, **11 · 1 wrong verdicts** |

- **On famous brands, a model alone is often right, and that is the problem.** Claude Haiku scored 96.9% on v3 with no tools, but it still said *FedEx* owned TNT in 2018, and it can't show a filing for any answer. GPT-5.4 mini named owners for companies that don't exist (*Northfield Pictures → Disney*).
- **Measured the way the cursor idea asks: tokens, false owners and time to answer.** Switchback was as fast as the model alone (about 1.1 s a question). On v3, Claude's text-to-Cypher took 14.9 s and 5,608 tokens a question; Switchback took 1.1 s and 449.
- **Text-to-Cypher's errors depend on the model.** GPT wrote relationships backwards and called 25 true claims false. Claude answered **Time Warner** for a 2024 question, from a stale 2017 list, with a real accession number.
- **The held-out sets found Switchback bugs, and we kept the runs.** Every miss before the fixes was a refusal, never a wrong owner. The pre-fix logs are in `before-fix/`, and only one disclosed fix round was allowed on v3.

The hand-written benchmark (30/30, 19/19 exact citations), plain English (39/39) and the live MCP trial (4/4) are in [HOW_IT_WORKS.md](HOW_IT_WORKS.md#the-first-benchmark-the-same-model-four-ways). Full tables are in [`bench/v2_results.md`](bench/v2_results.md) and [`bench/v3_results.md`](bench/v3_results.md).

## Honest limits
- **Two layers, two levels of proof.** Ownership paths (21 entities, 28 dated edges) are hand-checked and verified hop by hop: `VERIFIED`. The 5,183 Exhibit 21 companies are imported automatically and only prove that a group *listed* the name at a year end: `LISTED`, never `VERIFIED`. A listing says the company was in the group, not which subsidiary held it or since when.
- **Follow a deal matches legal names.** A company that was renamed, merged, or spelled differently in the new list shows as "not listed again". The lists after the deals start in 2023 or 2024, so they show where a company ended up, not the day it moved.
- **A list is current for at most a year.** A listing stays current until the group's next list, one year, or the group's next reviewed merger or spin-off. A group that stops filing (Time Warner after AT&T) stops answering; the verified layer takes over where it exists.
- **Brands are a reviewed table, not a model.** 48 brands map to the legal names in the lists. A brand outside the table needs its legal name, and the reply suggests the closest ones.
- **Exhibit 21 is the group's own list.** Some groups list only significant subsidiaries, so a missing name is `NOT_LISTED`, not "not owned". Names match exactly (case and punctuation ignored); near misses get suggestions, not guesses. Lee Enterprises was left out because its exhibit is an officers' table.
- **Reviewed walks end on 31 December 2024.** After that, *"who owns it today?"* is answered from the latest reviewed filing and labelled `LATEST_DISCLOSURE`, never `VERIFIED`. Dates past coverage get `OUTSIDE_COVERAGE`. A negative never means "nobody owned it".
- **Provenance is audited, not live.** On 11 Dec 2026 all 22 excerpts and both exhibits were matched against the SEC's HTML ([`data/source_audit.json`](data/source_audit.json)); `python -m src.audit_sources` repeats the check. At query time the hash only proves the excerpt is the one that was audited.
- **The browser never calls a model.** Agent replay shows runs recorded with the CLI; live runs need your own key.
- **The benchmarks are ours.** Every question set is over our own graph, so it tests faithfulness to the filings, not world knowledge. The question files are frozen at git tags and public in [`bench/`](bench/).

## AI tools used
- **In the product:** the agent, the question reader, the claim checker and the baselines call Claude Haiku 5.5 (`claude-haiku-5-5`, Anthropic) through [`src/llm_anthropic.py`](src/llm_anthropic.py), or GPT-5.4 mini (`gpt-5.4-mini`, OpenAI) through [`src/llm.py`](src/llm.py); benchmark v2 runs both. Keys are read from `.env` (`ANTHROPIC_API_KEY` / `OPENAI_API_KEY`) and never committed.
- **Building it:** the code, tests and docs were written with Claude Code (Anthropic) as a coding assistant, and with OpenAI Codex for a review pass and the SEC filings work (Exhibit 21 import, source audit, plain-English questions), under the author's direction and review. SEC passages were read on sec.gov and copied verbatim; every date was checked against its filing.

More: [JUDGES.md](JUDGES.md) (1, 5 and 15 minute paths and a criterion map) · [HOW_IT_WORKS.md](HOW_IT_WORKS.md) (agent loop, every command, repository map). Built for the [Relate by Neo4j Hackathon 2026](https://relate.devpost.com/). MIT licence.
