<h1 align="center">Switchback</h1>

<p align="center"><b>Ask who owned a media company on any date, and get the path and the SEC filing behind every step. Never a guess.</b></p>

<p align="center">
<a href="https://relatedb.ai"><img src="https://img.shields.io/badge/Relate-1.6.0_·_CLI_·_Python_·_WASM-6d4aff" alt="Relate 1.6.0"></a>
<a href="#setup-and-run"><img src="https://img.shields.io/badge/models-Claude_Haiku_5.5_·_GPT--5.4_mini-d97706" alt="Models: Claude Haiku 5.5 and GPT-5.4 mini"></a>
<a href="#repository-map"><img src="https://img.shields.io/badge/tests-356_Python_·_55_web-16a34a" alt="Tests: 356 Python and 55 web"></a>
<a href="https://genziitian.github.io/switchback/"><img src="https://img.shields.io/badge/data-real_SEC_filings-0e7490" alt="Data: real SEC filings"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-71717a" alt="License: MIT"></a>
</p>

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

**Live:** [genziitian.github.io/switchback](https://genziitian.github.io/switchback/) · **Judges:** [JUDGES.md](JUDGES.md) maps each judging criterion to a link or command and the result to expect, and `./verify.sh` runs every check in one command.

---

## What makes it different
1. **Real public filings, not sample data.** Every answer traces to a real SEC filing: its accession number, a sec.gov link and the verbatim passage. 58 Exhibit 21 lists from 20 media groups (2015–2026) and 5,183 real companies. Nothing in the graph is invented.
2. **Relate runs entirely in your browser.** Relate's WebAssembly build loads the graph inside the page. There is no server to wake up or keep running, no key and no login: a static page is the whole demo. The same named Cypher runs natively in the CLI and the MCP server, and a parity test proves both engines return the same rows.
3. **The answer depends on the date.** Not *"who owns X?"* but *"who owned X on 19 March 2019?"* Every ownership edge carries a half-open date interval, and Relate offers the agent only the edges valid on that day. Change the date by one day and the answer can change, with the filing that says why.
4. **Every claim can be checked.** Plain code, not the model, issues the verdict. Each hop shows its filing and its SHA-256; change one character of a passage and the verifier refuses it, live. **0 false owners in 964 answers on two model families.**

## In 30 seconds
| Judging criterion (points) | What Switchback does | See it |
|---|---|---|
| **Relate and connected context (30)** | One committed, read-only Relate file of **5,310 nodes and 15,496 relationships** in two layers: hand-checked, dated `OWNED_BY` paths, and **5,183 companies** from **58 SEC Exhibit 21 filings by 20 media groups**, joined by a bridge. One query follows a deal across both layers. The same statements run in the CLI, Python and the browser (WASM). | [How it uses Relate](#how-it-uses-relate) · [Follow a deal](https://genziitian.github.io/switchback/#/deals?g=ent_21cf) |
| **Functionality (25)** | Browser app (walk, claim check, deal follower, company explorer, agent replay), CLI, MCP server with 8 tools, agent, EDGAR importer and source audit. 356 Python and 55 web tests; one `./verify.sh`. | [Try it](https://genziitian.github.io/switchback/) · [Setup and run](#setup-and-run) |
| **Usefulness (20)** | Answers *who owned this company on that day?* for 5,183 SEC-listed media companies and 48 brands editors use (*CNN*, *ESPN*, *the New York Post*), and **checks a claim or a whole draft** before it publishes. | [Check a claim](https://genziitian.github.io/switchback/#/check?s=CNN&o=Comcast&d=2020-06-15) |
| **Documentation (15)** | Judge paths of 1, 5 and 15 minutes, diagrams of the graph and the agent loop, every command, frozen benchmarks and honest limits. | [JUDGES.md](JUDGES.md) · [HOW_IT_WORKS.md](HOW_IT_WORKS.md) |
| **Creativity (10)** | Turns text-to-Cypher around: the model never writes a query, it walks. A live tamper test shows the verifier refusing an edited filing. | [Tamper test](https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019) |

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

**What connects to what.** An answer exists only when these relationships join up, so it is a graph traversal, not a document lookup:
- **Outlet to owner, on a date:** an `Entity` is `OWNED_BY` another `Entity`, with `valid_from`, `valid_to`, `status` (completed or only signed) and `control_type` on the relationship.
- **Every link to its proof:** each `OWNED_BY` cites an `Evidence` node: the accession number, filing date, verbatim passage and its committed SHA-256.
- **Company to group, by year:** a `ListedName` is `LISTED_IN` a `Disclosure` (one Exhibit 21), which is `FILED_BY` a `Group`.
- **The two layers joined:** a `Group` is the `SAME_AS` a hand-checked `Entity`, so a walk can start at any listed company and continue up verified edges.
- **Deals:** entities `PARTICIPATED_IN` a `Transaction` (merger, spin-off) with its effective date, which is where answers change.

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

## What it is, and what it isn't
**It is** a fact-checking agent for one question newsrooms get wrong: *who owned this outlet on that day?* It walks a hand-curated ownership graph in [Relate](https://relatedb.ai) one dated hop at a time.

**It is not** text-to-Cypher. **The model never writes a query.** Relate offers only the moves that are legal on that date, the model picks one, and plain code decides the verdict. The difference is who has the last word:

```mermaid
flowchart TB
  subgraph A["Text-to-Cypher: 29/30, one confident wrong answer"]
    direction LR
    a1["Question"] --> a2["Model writes<br/>a Cypher query"] --> a3[("Graph")] --> a4["Model reads rows"] --> a5["Model has the last word"]
  end
  subgraph B["Model + passages: 27/30, right filings in 3 of 18"]
    direction LR
    b1["Question"] --> b2["Retrieve 8<br/>passages"] --> b3["Model reads text"] --> b5["Model has the last word"]
  end
  subgraph C["Switchback: 30/30, never a false owner"]
    direction LR
    c1["Question<br/>+ date"] --> c2[("Relate offers<br/>legal moves")] --> c3["Model picks<br/>one move"] --> c4["Verifier checks<br/>every hop"] --> c5["Code has the last word"]
    c3 -. "loop" .-> c2
  end
  A ~~~ B ~~~ C
  classDef model fill:#d97706,stroke:#92400e,color:#fff
  classDef relate fill:#6d4aff,stroke:#4c1d95,color:#fff
  classDef code fill:#16a34a,stroke:#14532d,color:#fff
  classDef risk fill:#dc2626,stroke:#7f1d1d,color:#fff
  class a2,a4,b3,c3 model
  class a3,c2 relate
  class c4,c5 code
  class a5,b5 risk
```

**Text-to-Cypher still has its place.** Neo4j's own [Text2Cypher](https://arxiv.org/abs/2412.10064) work makes free queries good, and on our generated set Claude's text-to-Cypher scored 98.9%. Switchback doesn't replace it. It follows the [Graph-Walking Agent Cursor](https://github.com/jexp/relate-ideas/blob/main/Project/the-graph-walking-agent-cursor.md) idea: walking is the default surface for an agent, and `run_query` stays for the expert caller. For a newsroom, what matters is not the average score but the kind of miss. A wrong query can return a confident owner with a real filing attached. A walk can only stop.

## How it works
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

### One walk, turn by turn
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

This is the [Graph-Walking Agent Cursor](https://github.com/jexp/relate-ideas/blob/main/Project/the-graph-walking-agent-cursor.md) from the Relate ideas list, built and measured. Text-to-Cypher still has its place: Neo4j's own [Text2Cypher](https://arxiv.org/abs/2412.10064) work makes free queries good, and Claude's text-to-Cypher scored 98.9% on our generated set. But a wrong query can return a confident owner with a real filing attached, and a walk can only stop. So walking is the default for the agent, and the query stays for experts. The loop is drawn in [How it works](#how-it-works).

**Relate features used:**

| Relate feature | Where | Why |
|---|---|---|
| Single-file store, `--read-only` | [`data/switchback.rl`](data/switchback.rl): 5,310 nodes, 15,496 relationships, 3.5 MB | The file is the evidence: one artifact a judge can download, hash and diff. Built in a temp file and swapped in only after every count matches every source file |
| WebAssembly in the browser | `@relate/relate-wasm` in a Web Worker, `:memory:` from [`data/seed.cypher`](data/seed.cypher) | The live demo needs no server, key or install. A parity test proves native and WASM return the same rows |
| `classify()` | Every statement in [`queries/walker.cypher`](queries/walker.cypher); [`tests/test_readonly.py`](tests/test_readonly.py); the browser Console | Proves nothing the agent or a user runs can change the evidence: every statement classifies as `r`, through the Python API **and** `relate query --classify` |
| `date` values on relationships | `valid_from` / `valid_to` on every `OWNED_BY` edge | "Valid on this day?" is one predicate on a half-open interval, so the closing day belongs to the new owner |
| `SHORTEST 1` with a relationship predicate | The browser's cross-check of every answer; `deal_outlets` | An independent engine answer to compare with the agent's walk |
| Full-text index `SEARCH` | Outlet names and aliases; 5,183 legal company names | Flags "Fox" as ambiguous and ranks "Cable News Network" candidates. Query syntax in names like *Spacial (Mauritius) Ltd.* is escaped |
| `CALL { … UNION … }`, `NOT (n)-[:LISTED_IN]->(a)` | `group_diff` on the SEC filings page | Year-on-year diff of a group's subsidiaries, who joined and who left, in one statement |
| One question over both layers | `deal_moves`, `deal_outlets` on Follow a deal; [`tests/test_deals.py`](tests/test_deals.py) | Company → last list → next list → group, and outlet → owner before the deal → owner at the top after it. A test checks the result against the raw exhibits |
| Aggregation over paths | `changed_hands` | The 1,125 legal names listed by more than one group, with each group's first and last year |
| Strings and `date()` in one predicate | `listed_here`, `listed_edges`, `listed_step`, `group_here`, `disclosure` | `d.period <= $as_of AND date($as_of) < d.valid_to` lets the same walker and verifier run over all 5,183 companies, in Python and in the browser |
| Statement timeouts, `execute_ms` | Every hop | A timeout becomes `SEARCH_INCOMPLETE`, never a negative; `execute_ms` is shown on every hop |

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

## Repository map
| Path | What |
|---|---|
| [`data/corpus_seed.json`](data/corpus_seed.json) | The hand-curated source of truth; every date has an accession number in [`NOTES_DATES.md`](NOTES_DATES.md) |
| `src/check_seed.py`, `src/build_graph.py` | Validate the seed; generate `seed.cypher`, `switchback.rl`, `evidence_hashes.json` |
| `queries/walker.cypher` | Every statement Relate runs, shared by Python and the browser, including the deal queries |
| `src/walker.py`, `src/verify.py` | The legal-moves engine and the verifier |
| `src/agent.py`, `src/llm.py`, `src/llm_anthropic.py` | The agent loop; Anthropic and OpenAI adapters |
| `src/cli.py`, `src/mcp_server.py` | Terminal and MCP front ends |
| `src/question.py`, `src/claims.py`, [`data/brands.json`](data/brands.json) | Plain-English questions and the draft claim checker: the model extracts fields, Relate answers. 48 reviewed brands (ESPN, Hulu, CNBC…) map to the legal names their companies use in the lists |
| `src/edgar.py`, [`data/exhibit21/`](data/exhibit21/), [`data/edgar_manifest.json`](data/edgar_manifest.json) | The EDGAR importer: 58 Exhibit 21 filings from 20 groups, parsed rows, accession and SHA-256 per filing |
| `src/filings.py`, `src/audit_sources.py`, [`data/source_audit.json`](data/source_audit.json) | Exhibit 21 loader and checker; the audit of every excerpt against sec.gov |
| `bench/` | Four frozen sets: v1 hand-written, [v2](bench/v2_results.md) generated, [v3](bench/v3_results.md) held out (brands, newsroom wording), and the [draft-checker eval](bench/v3_results.md#checking-drafts). Baselines, scorers, every run, replay export, newsroom and MCP trials |
| `web/` | The browser workbench (Vite + React + `@relate/relate-wasm`) |
| `tests/` | 356 Python tests, including a check of Follow a deal against the raw exhibits; `web/src/**/*.test.ts`: 55 more, including native/WASM parity |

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


### The first benchmark: the same model, four ways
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

#### Plain English, and inside Claude
The frozen benchmark hands every system a resolved company and date. Two more runs test the language side:

| Run | Result | What it shows |
|---|---|---|
| **13 newsroom questions in plain English**, 3 repeats ([`bench/newsroom-results.jsonl`](bench/newsroom-results.jsonl)) | **39/39** | One model call extracts the outlet, owner and date, copied word for word from the question; Relate and the verifier answer. Vague input (*"Fox"*, *"in 2020"*, an unknown paper) gets `CLARIFY` instead of a guess. |
| **Claude with the MCP tools**, live tool use ([`bench/mcp-trial-results.jsonl`](bench/mcp-trial-results.jsonl)) | **4/4 right answers** | Claude walks CNN and has the walk verified; finds *CNN America, Inc.* in WBD's 2025 Exhibit 21; calls `check_claim` on a draft and reports it contradicted, citing AT&T's 8-K; and walks *Fox News Network, LLC* in 2018 to 21st Century Fox. On that last one it first asked for the *direct* owner, and the verifier refused, because a listing never names the immediate parent. It answered from the `LISTED` check instead. |

#### Check a draft before it publishes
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
