<h1 align="center">Switchback</h1>

<p align="center"><b>Ask who owned a media outlet on any date, and get the path and the SEC filing behind every step. Never a guess.</b></p>

<p align="center">
<a href="https://relatedb.ai"><img src="https://img.shields.io/badge/Relate-1.6.0_·_CLI_·_Python_·_WASM-6d4aff" alt="Relate 1.6.0"></a>
<a href="#run-the-agent-and-the-benchmark"><img src="https://img.shields.io/badge/models-Claude_Haiku_5.5_·_GPT--5.4_mini-d97706" alt="Models: Claude Haiku 5.5 and GPT-5.4 mini"></a>
<a href="#repository-map"><img src="https://img.shields.io/badge/tests-346_Python_·_55_web-16a34a" alt="Tests"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-71717a" alt="License: MIT"></a>
</p>

> *"Did Disney get Fox News when it bought 21st Century Fox?"*
>
> **No.** Fox News moved to the new Fox Corporation on 19 March 2019, **one day before** Disney's deal closed. FX, from the same company, went to Disney. Switchback shows both paths, each hop backed by a verbatim SEC filing, and flips the answer when you change the date by one day.

<p align="center"><img src="assets/date-flip.gif" alt="The answer changes with the date: Fox News goes to Fox Corporation on 19 March 2019, FX goes to Disney on 20 March 2019" width="900"></p>

<p align="center">
<a href="https://genziitian.github.io/switchback/"><img src="https://img.shields.io/badge/%E2%96%B6%20%20Try%20it%20in%20your%20browser-no%20install%20%C2%B7%20no%20key-16a34a?style=for-the-badge&labelColor=15803d" height="38" alt="Try it in your browser"></a>
<a href="JUDGES.md"><img src="https://img.shields.io/badge/For%20judges-1%20%C2%B7%205%20%C2%B7%2015%20min-6d4aff?style=for-the-badge&labelColor=4c1d95" height="38" alt="For judges: 1, 5 or 15 minutes"></a>
<br>
<a href="https://genziitian.github.io/switchback/#/replay"><img src="https://img.shields.io/badge/Watch%20Claude%20walk-agent%20replay-d97706?style=for-the-badge&logo=claude&logoColor=white&labelColor=92400e" height="28" alt="Watch Claude walk: agent replay"></a>
<a href="#results-at-scale-5183-companies-two-model-families"><img src="https://img.shields.io/badge/Benchmark-964%20answers%20%C2%B7%200%20false%20owners-0e7490?style=for-the-badge&labelColor=164e63" height="28" alt="Benchmark: 964 answers, 0 false owners"></a>
<a href="#use-it-from-claude-mcp"><img src="https://img.shields.io/badge/Use%20it%20from%20Claude-MCP-52525b?style=for-the-badge&logo=anthropic&logoColor=white&labelColor=27272a" height="28" alt="Use it from Claude over MCP"></a>
</p>
<p align="center"><sub>Relate runs inside your browser tab (WebAssembly): nothing to install, no key, no login.</sub></p>

---

## In 30 seconds
| Criterion | What Switchback does | See it |
|---|---|---|
| **Connected context** | One committed, read-only Relate file of **5,310 nodes and 15,496 relationships** in two layers: hand-checked, dated `OWNED_BY` paths, and **5,183 companies** from **58 SEC Exhibit 21 filings by 20 media groups** (2015–2026), joined by a bridge. 1,125 of those companies changed groups, and Relate finds them in one query. The same statements run in the CLI, Python and the browser (WASM). | [How it uses Relate](#how-it-uses-relate) |
| **AI and agents** | The model reads the question (or a whole draft), walks the graph one legal move at a time, and works through 8 MCP tools. Plain code, not the model, gives the verdict. **0 false owners in 964 answers on two model families**: 704/704 on generated questions, 257/260 on held-out brand questions in newsroom wording (all 3 misses are refusals), and 149/150 on planted claims in drafts. The same models on their own named wrong owners 2–17% of the time. | [Results](#results-the-same-model-four-ways) · [Agent replay](https://genziitian.github.io/switchback/#/replay) |
| **Usefulness** | Answers *who owned this company on that day?* for any of 5,183 SEC-listed media companies, with the filing behind each answer. It takes the names editors use (*CNN*, *ESPN*, *the New York Post*: 48 reviewed brands) and **checks a claim or a whole draft** before it publishes. | [Check a claim](https://genziitian.github.io/switchback/#/check) · [Did Disney get Fox News?](https://genziitian.github.io/switchback/#/walk?s=disney_fox_news&d=2019-03-20) · [Company explorer](https://genziitian.github.io/switchback/#/filings?q=CNN) |
| **Creativity** | Turns text-to-Cypher around: the model never writes a query. A live tamper test shows the verifier refusing an edited filing. | [Tamper test](https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019) |
| **Completeness** | Browser app with a company explorer, CLI, claim checker, MCP server, agent, three frozen benchmarks and a draft-check evaluation, an EDGAR importer (58 filings, SHA-256 checked) and a source audit. 346 Python and 55 web tests; one `./verify.sh`. | [Try it](#try-it) |
| **Clarity** | Judge paths of 1, 5 and 15 minutes, diagrams, and honest limits. | [JUDGES.md](JUDGES.md) |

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

When the evidence isn't there, Switchback says so, and says how sure it is:

| Verdict | Means |
|---|---|
| ✓ `VERIFIED` | A connected path of completed ownership links, each valid on the date, each with an SEC passage whose hash matches the repository. |
| ≡ `LISTED` | The path opens with a group's own Exhibit 21, current on that date (exhibit hash checked), then any verified hops. Proves the company was in the group, not which subsidiary held it. |
| ✗ `CONTRADICTED` | A claim names an owner that is not on the path the verifier accepts; the reply names the real one. |
| `NOT_LISTED` | The group's later list no longer names the company, or its last list stopped being current. |
| ⚠ `NO_QUALIFYING_PATH` | No such path *in this reviewed dataset, on this date*. Reported only when the engine's own exhaustive search confirms it. |
| ⏸ `SEARCH_INCOMPLETE` | The walk stopped early (budget, timeout, or the model gave up). Never reported as a negative. |

## Results at scale: 5,183 companies, two model families
Three frozen question sets, generated by code with truth decided by code, two model families, and every reply logged. **Across 964 answers, Switchback asserted no false owner.** Each owner it names comes with an accession number and a hash.

| Set | What it asks | Switchback | Text-to-Cypher | Model alone |
|---|---|---|---|---|
| [**v2**](bench/v2_results.md): 176 legal names from Exhibit 21, frozen `bench-v2-frozen` | owner on a date, true and false claims, companies that **changed groups**, **invented** companies | GPT **528/528** (3 repeats) · Claude **176/176** · **0 false owners** | 92.9% · 98.9%, 1 false owner | 65.3% · 63.6%, **16.8% · 4.5% false owners** |
| [**v3, held out**](bench/v3_results.md): 130 brands and outlets, reworded by a model, frozen `bench-v3-frozen` | *"Hey, who owned CNN back on March 18, 2018?"* | GPT **129/130** · Claude **128/130** · **0 false owners**; the 3 misses are refusals | 33.1% · 91.5% (5,608 tokens/q) | 88.5% · 96.9%, **9.2% · 2.3% false owners** |
| [**Drafts**](bench/v3_results.md#checking-drafts): 25 paragraphs, 50 planted claims, frozen `bench-claims-frozen` | is each ownership claim in the paragraph true? | GPT **100/100** (2 repeats) · Claude **49/50** · **0 wrong verdicts** | — | 88/100 · 48/50, **11 · 1 wrong verdicts** |

- **On famous brands, a model alone is often right, and that is the problem.** Claude Haiku scored 96.9% on v3 with no tools, but it still said *FedEx* owned TNT in 2018 and *Liberty Media* owned SiriusXM after the split-off, and it can't show a filing for any answer. GPT-5.4 mini named owners for companies that don't exist (*Northfield Pictures → Disney*) and gave Disney FX a year before the deal closed.
- **Measured the way the cursor idea asks: tokens, false owners and time to answer.** Walking was as fast as the model alone (about 1.1 s a question) and faster than writing a query. On v3, Claude's text-to-Cypher took 14.9 s and 5,608 tokens a question; Switchback took 1.1 s and 449.
- **Text-to-Cypher's errors depend on the model.** On v2, GPT-5.4 mini wrote relationships backwards and called 25 true claims false. Claude Haiku fell into the time trap: asked who owned *New Line Theatricals, Inc.* in November 2024, it found Time Warner's last list from 2017 and answered **Time Warner** with a real accession number. On v3 brands, GPT's queries matched "CNN" literally and found nothing (33%).
- **Both held-out sets found Switchback bugs, and we kept the runs.** On v2: names with parentheses and *"on 3 July 2024"* (341/352 before the fix). On v3: *"Feb. 2, 2024"* and *"the New York Post"* (127/130 and 126/130 before). Every miss was a refusal. We allowed one disclosed fix round on v3, so *"Back on December 27, 2025"* still gets `CLARIFY`. The pre-fix logs are in `before-fix/`.

Full tables by question family, the exact misses and the scoring notes are in [`bench/v2_results.md`](bench/v2_results.md) and [`bench/v3_results.md`](bench/v3_results.md).

## Results: the same model, four ways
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

### Plain English, and inside Claude
The frozen benchmark hands every system a resolved company and date. Two more runs test the language side:

| Run | Result | What it shows |
|---|---|---|
| **13 newsroom questions in plain English**, 3 repeats ([`bench/newsroom-results.jsonl`](bench/newsroom-results.jsonl)) | **39/39** | One model call extracts the outlet, owner and date, copied word for word from the question; Relate and the verifier answer. Vague input (*"Fox"*, *"in 2020"*, an unknown paper) gets `CLARIFY` instead of a guess. |
| **Claude with the MCP tools**, live tool use ([`bench/mcp-trial-results.jsonl`](bench/mcp-trial-results.jsonl)) | **4/4 right answers** | Claude walks CNN and has the walk verified; finds *CNN America, Inc.* in WBD's 2025 Exhibit 21; calls `check_claim` on a draft and reports it contradicted, citing AT&T's 8-K; and walks *Fox News Network, LLC* in 2018 to 21st Century Fox. On that last one it first asked for the *direct* owner, and the verifier refused, because a listing never names the immediate parent. It answered from the `LISTED` check instead. |

### Check a draft before it publishes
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

## Why only a graph answers this
Ownership is a **path over dated relationships**, and the answer lives in the path, not in any one document:

| Question | Answer | Why a document search gets it wrong |
|---|---|---|
| Did Disney get Fox News? (20 Mar 2019) | **No**: Fox News → Fox Corporation | The same deal sent FX to Disney. The split is visible only by following each asset's own edge. |
| Who owned CNN on 1 Jun 2020? | **AT&T**: CNN → Turner → Time Warner → AT&T | Three hops, three filings: the answer needs all of them, chained in order and each valid on the date. |
| Did AT&T own Time Warner in 2017? | **No**: signed Oct 2016, closed 14 Jun 2018 | The October 2016 merger agreement already describes the deal. Only the edge's `intended` status and its dates say it hadn't closed. |
| Who owned CNN on 1 Jun 2023? | **Warner Bros. Discovery** | One day, 8 Apr 2022, ends three edges and starts a new one. |
| Who owns CNN today? | **Skydance Corporation**, per its 10-Q filed 9 Nov 2026 | Past the end of the reviewed walks, so the answer is labelled `LATEST_DISCLOSURE`: the newest filing, quoted and linked, not a verified path. |

The same facts as a timeline. Each bar is the owner at the top of the chain, followed through dated `OWNED_BY` edges that each cite a filing. The answer depends on the day you ask:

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
**Mode: a single file, read-only.** `data/switchback.rl` is committed and opened `--read-only` by the CLI, Python, the agent and the MCP server. It is the artifact a judge can download; read-only because it is reviewed evidence, and nothing at query time may change it.

**The graph: 5,310 nodes, 15,496 relationships, two layers.**
- **Ownership layer, hand-checked:** 21 entities and 28 dated `OWNED_BY` edges, each citing a verbatim SEC passage. Dates and status live on the relationship, so one query can ask "valid on this day?". This layer gives `VERIFIED` answers.
- **Disclosure layer, imported:** every row of **58 SEC Exhibit 21 subsidiary lists** filed by **20 media groups** from 2015 to 2026, fetched and parsed by code ([`src/edgar.py`](src/edgar.py); no model reads a filing). That is **5,183 legal companies**, one node per legal name, so a company listed by Time Warner in 2017 and by Warner Bros. Discovery in 2023 is the *same node*. **1,125 companies changed groups.** This layer gives `LISTED` answers.
- **Walking the lists:** any of the 5,183 companies is a walk start. Its one legal move is `LISTED_IN`, to the group whose Exhibit 21 is **current** on the date: from the list's own date until the group's next list, one year, or the group's next reviewed merger or spin-off, whichever is first. So a 2018 list from 21st Century Fox stops at the Fox spin-off, and *Fox News Network, LLC* is never walked into Disney. The verifier checks the window and the exhibit's SHA-256, and labels the path `LISTED`, never `VERIFIED`.
- **The bridge:** `(:Group)-[:SAME_AS]->(:Entity)` lands a listed walk on the hand-checked entity, where it continues up verified `OWNED_BY` edges. On 1 Mar 2018, *CNN America, Inc.* walks to Time Warner, and stops there: the AT&T deal is signed, not closed.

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

| Relate feature | Where |
|---|---|
| Single-file store, `--read-only` | [`data/switchback.rl`](data/switchback.rl): 5,310 nodes and 15,496 relationships, 3.5 MB. Built in a temp file and swapped in only after every count matches every source file |
| WebAssembly in the browser | `@relate/relate-wasm` in a Web Worker hydrates `:memory:` from the same [`data/seed.cypher`](data/seed.cypher); a parity test proves native and WASM return the same rows |
| `classify()` | Every statement in [`queries/walker.cypher`](queries/walker.cypher) classifies as `r`, checked through the Python API **and** `relate query --classify` ([`tests/test_readonly.py`](tests/test_readonly.py)); the browser Console shows it live |
| `date` values on relationships | Half-open validity intervals on every `OWNED_BY` edge |
| `SHORTEST 1` with a relationship predicate | The browser's independent cross-check of every answer |
| Full-text index `SEARCH` | Two indexes: outlet names and aliases (flags "Fox" as ambiguous), and 5,183 legal company names (ranks "Cable News Network" candidates). Query syntax in names like *Spacial (Mauritius) Ltd.* is escaped |
| `CALL { … UNION … }`, `NOT (n)-[:LISTED_IN]->(a)` | Year-on-year diff of a group's subsidiaries: who joined, who left |
| Aggregation over paths | `changed_hands`: legal names listed by more than one group, with each group's first and last year |
| Strings and `date()` in one predicate | A listed move is legal when `d.period <= $as_of AND date($as_of) < d.valid_to`: five statements (`listed_here`, `listed_edges`, `listed_step`, `group_here`, `disclosure`) let the same walker and verifier run over all 5,183 companies, in Python and in the browser |
| Statement timeouts, `execute_ms` | A timeout becomes `SEARCH_INCOMPLETE`; `execute_ms` is shown on every hop |

One file of named statements ([`queries/walker.cypher`](queries/walker.cypher), split on `// @name`) is imported by Python and TypeScript alike. Relate **1.6.0** everywhere. What we learned about its API by running it: [`NOTES_API.md`](NOTES_API.md).

## Try it

**1 minute, in the browser:** [Check a claim](https://genziitian.github.io/switchback/#/check) · [Did Disney get Fox News?](https://genziitian.github.io/switchback/#/walk?s=disney_fox_news&d=2019-03-20) · [CNN in 2020](https://genziitian.github.io/switchback/#/walk?s=cnn_2020&d=2020-06-01) · [Signed is not closed](https://genziitian.github.io/switchback/#/walk?s=intended_trap) · [Tamper](https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019) · [Agent replay](https://genziitian.github.io/switchback/#/replay) · [SEC filings and CNN today](https://genziitian.github.io/switchback/#/filings)

**5 minutes, on your machine, no key:**
```bash
git clone https://github.com/Genziitian/switchback && cd switchback
python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt
curl -sSfL https://relatedb.ai/install.sh | bash                      # Relate CLI 1.6.0
./verify.sh                                                           # seed checks, tests, scenarios, read-only proof
.venv/bin/python -m src.cli ask ent_fox_news 2019-03-20 --owner ent_disney
.venv/bin/python -m src.cli walk ent_cnn 2020-06-01                   # walk it yourself, one legal move at a time
```

### Run the agent and the benchmark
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

### Use it from Claude (MCP)
`python -m src.mcp_server` speaks the Model Context Protocol over stdio, with no key and no extra dependencies, on the same read-only store:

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

These map onto the cursor tool set proposed in [jexp/relate-ideas](https://github.com/jexp/relate-ideas/blob/main/Project/the-graph-walking-agent-cursor.md):

| Cursor idea | Switchback |
|---|---|
| `open` | `find_entity`, or `company_history` for any listed company: a node id to start from |
| `next_hop(node, goal)` | `legal_moves`: only the edges valid on the date, typed (`OWNED_BY`, `LISTED_IN`) |
| `gather` | `evidence`: the verbatim passage or the exhibit behind an edge |
| `walk-summary` | `verify_walk`: the trail replayed through the verifier, with a tier (`VERIFIED` / `LISTED`) or the reason it was refused |

`check_claim` and `latest_disclosure` add two tasks a newsroom asks for that the cursor idea doesn't list.

Claude Code: `claude mcp add switchback -- $PWD/.venv/bin/python $PWD/src/mcp_server.py`, then ask *"who owned CNN on 1 June 2020?"*. Claude Desktop (`claude_desktop_config.json`):
```json
{"mcpServers": {"switchback": {"command": "/path/to/switchback/.venv/bin/python", "args": ["/path/to/switchback/src/mcp_server.py"]}}}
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
| `tests/` | 346 Python tests; `web/src/**/*.test.ts`: 55 more, including native/WASM parity |

## Honest limits
- **Two layers, two levels of proof.** Ownership paths (21 entities, 28 dated edges) are hand-checked and verified hop by hop: `VERIFIED`. The 5,183 Exhibit 21 companies are imported automatically and only prove that a group *listed* the name at a year end: `LISTED`, never `VERIFIED`. A listing says the company was in the group, not which subsidiary held it or since when.
- **A list is current for at most a year.** A listing stays current until the group's next list, one year, or the group's next reviewed merger or spin-off. A group that stops filing (Time Warner after AT&T) stops answering; the verified layer takes over where it exists.
- **Brands are a reviewed table, not a model.** 48 brands map to the legal names in the lists. A brand outside the table needs its legal name, and the reply suggests the closest ones.
- **Exhibit 21 is the group's own list.** Some groups list only significant subsidiaries, so a missing name is `NOT_LISTED`, not "not owned". Names match exactly (case and punctuation ignored); near misses get suggestions, not guesses. Lee Enterprises was left out because its exhibit is an officers' table.
- **Reviewed walks end on 31 December 2024.** After that, *"who owns it today?"* is answered from the latest reviewed filing and labelled `LATEST_DISCLOSURE`, never `VERIFIED`. Dates past coverage get `OUTSIDE_COVERAGE`. A negative never means "nobody owned it".
- **Provenance is audited, not live.** On 11 Dec 2026 all 22 excerpts and both exhibits were matched against the SEC's HTML ([`data/source_audit.json`](data/source_audit.json)); `python -m src.audit_sources` repeats the check. At query time the hash only proves the excerpt is the one that was audited.
- **The browser never calls a model.** Agent replay shows runs recorded with the CLI; live runs need your own key.
- **The benchmarks are ours.** 30 hand-written, 13 newsroom and 176 generated questions, all over our own graph, so they test faithfulness to the filings, not world knowledge. The generated questions use the same exact names the importer stored. Read them all in [`bench/questions.jsonl`](bench/questions.jsonl), [`bench/newsroom_cases.json`](bench/newsroom_cases.json) and [`bench/v2_questions.jsonl`](bench/v2_questions.jsonl).

## AI tools used
- **In the product:** the agent, the question reader, the claim checker and the baselines call Claude Haiku 5.5 (`claude-haiku-5-5`, Anthropic) through [`src/llm_anthropic.py`](src/llm_anthropic.py), or GPT-5.4 mini (`gpt-5.4-mini`, OpenAI) through [`src/llm.py`](src/llm.py); benchmark v2 runs both. Keys are read from `.env` (`ANTHROPIC_API_KEY` / `OPENAI_API_KEY`) and never committed.
- **Building it:** the code, tests and docs were written with Claude Code (Anthropic) as a coding assistant, and with OpenAI Codex for a review pass and the SEC filings work (Exhibit 21 import, source audit, plain-English questions), under the author's direction and review. SEC passages were read on sec.gov and copied verbatim; every date was checked against its filing.

Built for the [Relate by Neo4j Hackathon 2026](https://relate.devpost.com/). MIT licence.
