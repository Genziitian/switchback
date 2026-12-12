<h1 align="center">Switchback · for the judges</h1>

<p align="center"><b>Who owned this media outlet on that date?</b><br>Switchback walks a Relate graph one dated hop at a time, and every hop cites an SEC filing.<br>The model never writes a query. Plain code gives the verdict.</p>

<p align="center"><a href="https://youtu.be/GZIs67fJfCY"><b>▶ Demo video (2 min)</b></a> · <a href="https://genziitian.github.io/switchback/">Live app</a></p>

<p align="center">
<a href="https://genziitian.github.io/switchback/"><img src="https://img.shields.io/badge/%E2%96%B6%20%20Open%20the%20live%20demo-no%20install%20%C2%B7%20no%20key-16a34a?style=for-the-badge&labelColor=15803d" height="38" alt="Open the live demo"></a>
<a href="https://genziitian.github.io/switchback/#/replay"><img src="https://img.shields.io/badge/Watch%20Claude%20walk-agent%20replay-d97706?style=for-the-badge&logo=claude&logoColor=white&labelColor=92400e" height="38" alt="Agent replay"></a>
<a href="README.md"><img src="https://img.shields.io/badge/Read-README-52525b?style=for-the-badge&labelColor=27272a" height="38" alt="README"></a>
</p>

<table align="center">
<tr>
<td align="center"><a href="#1-minute-in-the-browser"><b>⏱ 1 minute</b></a><br><sub>browser only</sub></td>
<td align="center"><a href="#5-minutes-relate-cli-and-python-no-key"><b>⏱ 5 minutes</b></a><br><sub>CLI and Python, no key</sub></td>
<td align="center"><a href="#15-minutes-the-agent-the-benchmark-mcp"><b>⏱ 15 minutes</b></a><br><sub>agent, benchmark, MCP</sub></td>
<td align="center"><a href="#where-to-look-per-criterion"><b>✓ Scorecard</b></a><br><sub>each criterion, with proof</sub></td>
</tr>
</table>

## The numbers
Three frozen question sets and a draft-check set, each tagged in git before any model run. Every reply is logged.

<table align="center">
<tr>
<td align="center"><h3>704 / 704</h3><sub>generated questions over<br>5,183 companies, 2 model families</sub></td>
<td align="center"><h3>257 / 260</h3><sub>held-out brand questions in<br>newsroom wording; 3 refusals</sub></td>
<td align="center"><h3>0</h3><sub>false owners in 964 answers;<br>the model alone: 2–17%</sub></td>
<td align="center"><h3>149 / 150</h3><sub>planted claims in drafts,<br>0 wrong verdicts</sub></td>
</tr>
<tr>
<td align="center"><h3>30 / 30</h3><sub>hand-written walks,<br>19/19 exact citations</sub></td>
<td align="center"><h3>39 / 39</h3><sub>plain-English newsroom<br>questions, 3 repeats</sub></td>
<td align="center"><h3>5,183</h3><sub>companies from 58 SEC filings<br>by 20 media groups</sub></td>
<td align="center"><h3>5,310</h3><sub>nodes in one read-only<br>Relate file, 15,496 rels</sub></td>
</tr>
</table>

**At scale** ([`bench/v2_results.md`](bench/v2_results.md)): 176 questions generated from the SEC layer, run on GPT-5.4 mini (3 repeats) and Claude Haiku 5.5. Switchback answered all 704 and cited the right filing every time. Text-to-Cypher scored 92.9% and 98.9%, with a different failure on each model: GPT wrote relationships backwards and called 25 true claims false, and Claude answered **Time Warner** for a 2024 question because Time Warner's last list (2017) still named the company. The models alone got 63–65% and made up owners for invented companies. The benchmark also found two Switchback bugs; the run before the fix (341/352, all misses refusals) is kept in the repo.

**Held out** ([`bench/v3_results.md`](bench/v3_results.md)): 130 questions about brands and outlets (*"Hey, who owned CNN back on March 18, 2018?"*), reworded by a model, and not used for tuning. Switchback scored 129/130 on GPT and 128/130 on Claude; every miss was a refusal. On famous brands the model alone is close (88.5% and 96.9%), but it still named wrong owners: *FedEx* for TNT, *Disney* for FX a year before the deal, and an owner for companies that don't exist. Text-to-Cypher matched "CNN" literally and scored 33% on GPT. On Claude it reached 91.5%, but took 14.9 s a question to Switchback's 1.1 s. One disclosed fix round was allowed; the pre-fix runs (127/130, 126/130) are kept.

**Drafts** ([`bench/v3_results.md#checking-drafts`](bench/v3_results.md#checking-drafts)): 25 paragraphs with 50 planted claims. Switchback scored 100/100 on GPT (2 repeats) and 49/50 on Claude, with 0 wrong verdicts. GPT alone gave 11 wrong verdicts, including rejecting *Comcast owned DreamWorks* in 2024.

**Hand-written** ([`bench/results.md`](bench/results.md)): text-to-Cypher on the same model got 29/30, but its one miss was a confident wrong answer with a real filing attached ([see E6](https://genziitian.github.io/switchback/#/replay?r=E6)). Giving the model all 20 filings at once still cited exactly the right ones in only 5–6 of 20 answers, and used more tokens per question than Switchback (5,190 vs 4,350). The whole 90-run benchmark cost about 5¢. Full tables: [`bench/results.md`](bench/results.md) and the [README](HOW_IT_WORKS.md#the-first-benchmark-the-same-model-four-ways).

## The idea in one picture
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

---

## 1 minute: in the browser
Open **https://genziitian.github.io/switchback/** and turn the date dials, or go straight to a view below. Relate runs inside your tab (WebAssembly). Nothing to install, no key, no login.

| # | Click | ✓ You should see |
|---|---|---|
| 1 | [Did Disney get Fox News on 20 Mar 2019?](https://genziitian.github.io/switchback/#/walk?s=disney_fox_news&d=2019-03-20) | ✗ `NOT THE OWNER`: Fox News went to Fox Corporation the day before. Press **−1d** twice: the trail now ends at 21st Century Fox. |
| 2 | [Who owned CNN on 1 Jun 2020?](https://genziitian.github.io/switchback/#/walk?s=cnn_2020&d=2020-06-01) | ✓ `VERIFIED` in 3 hops to AT&T. Click a hop to read its SEC passage. |
| 3 | [Signed is not closed](https://genziitian.github.io/switchback/#/walk?s=intended_trap) | A deal that was signed but had not closed is drawn in amber, and the verifier refuses it. |
| 4 | [Tamper with one character](https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019) | Toggle **Tamper**: the SHA-256 badge turns red and the verifier refuses the hop. |
| 5 | [Check a claim](https://genziitian.github.io/switchback/#/check) | Click the examples. *CNN · Comcast · 2020*: ✗ `CONTRADICTED`, the verified owner is AT&T, with the 8-K. *Cable News Network, Inc. · WBD · 2025*: ≡ `LISTED`, from WBD's own Exhibit 21. Brands work too: try *ESPN* or *Hulu*. No model runs here; Relate walks it in your tab. |
| 6 | [Company explorer](https://genziitian.github.io/switchback/#/filings?q=CNN) | Search any of 5,183 SEC-listed companies inside Relate in your tab. *CNN America, Inc.*: Time Warner's lists to 2017, then Warner Bros. Discovery's, each year linked to its 10-K. Click **Walk it** to walk the company itself: a dashed `LISTED_IN` hop to its group, checked against the exhibit's SHA-256. Below: what changed in a group in a year, and the 1,125 companies that changed groups. |
| 7 | [Follow a deal](https://genziitian.github.io/switchback/#/deals?g=ent_21cf) | Where every company went when 21st Century Fox was split: 3 of 16 to Fox Corporation, 3 to Disney, 10 not listed again. Click **Time Warner**: 101 of 127 are now on Warner Bros. Discovery's list. |
| 8 | [Agent replay](https://genziitian.github.io/switchback/#/replay) | Recorded Claude runs from the benchmark, side by side with text-to-Cypher and retrieval. It opens on text-to-Cypher's confident wrong answer (E6). |

> **Tip:** the **Console** tab lists every statement the page sent to Relate, its `execute_ms`, and Relate's own `classify()` result (`r` means read-only).

## 5 minutes: Relate CLI and Python, no key
```bash
git clone https://github.com/Genziitian/switchback && cd switchback
python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt
curl -sSfL https://relatedb.ai/install.sh | bash          # Relate CLI 1.6.0
./verify.sh                                               # seed checks, tests, 14 scenarios, read-only proof
```

**Ask a question.** The answer comes with the path, the filings and the timing:
```console
$ .venv/bin/python -m src.cli ask ent_cnn 2020-06-01
VERIFIED — ent_att
  1. ent_cnn —OWNED_BY→ Turner Broadcasting System, Inc.  [2013-06-28 → 2022-04-08, completed, wholly_owned]  0.049 ms
     Time Warner Inc. 10-K filed 2014-02-26, Item 7. MD&A — Turner, acc 0001193125-14-069071
  2. ent_turner —OWNED_BY→ Time Warner Inc.  [2013-06-28 → 2022-04-08, completed, wholly_owned]  0.036 ms
  3. ent_time_warner —OWNED_BY→ AT&T Inc.  [2018-06-14 → 2022-04-08, completed, wholly_owned]  0.041 ms
     AT&T Inc. 8-K filed 2018-06-15, Item 2.01, acc 0001193125-18-194502
```

**Ask a trick question.** The refusal says why:
```console
$ .venv/bin/python -m src.cli ask ent_fox_news 2019-03-20 --owner ent_disney
NO_QUALIFYING_PATH — trail ends at 'ent_fox_corp', not at 'ent_disney'. No qualifying ownership path in this reviewed dataset on 2019-03-20.
```
<sub>Output shortened: the real output also prints each SEC passage and its sec.gov link.</sub>

**Ask in plain English** (needs a key, see below): `.venv/bin/python -m src.cli question "Who owns CNN today?"` returns `LATEST_DISCLOSURE` · Skydance Corporation, with the accession number and link.

**Walk it yourself,** one legal move at a time, or query the committed file directly:
```bash
.venv/bin/python -m src.cli walk ent_cnn 2020-06-01
relate query -d data/switchback.rl --read-only --mode envelope \
  "MATCH (n:Entity)-[r:OWNED_BY]->(m) WHERE r.valid_from <= date('2019-03-20') AND (r.valid_to IS NULL OR date('2019-03-20') < r.valid_to) RETURN n.name, m.name"
```

**Follow a deal in one query.** Where did the 127 companies on Time Warner's last list go? 101 to Warner Bros. Discovery; 26 are on no later list:
```bash
relate query -d data/switchback.rl --read-only "
MATCH (:Group {id: 'ent_time_warner'})<-[:FILED_BY]-(:Disclosure {period: '2017-12-31'})<-[:LISTED_IN]-(n)
OPTIONAL MATCH (n)-[:LISTED_IN]->(d)-[:FILED_BY]->(g) WHERE d.period > '2018'
RETURN g.name AS next_group, count(DISTINCT n) AS companies"
```

## 15 minutes: the agent, the benchmark, MCP
**1. Live agent.** Put three lines in a git-ignored `.env` (template: [`.env.example`](.env.example)), then run one walk with the model's reasons logged:
```bash
SWITCHBACK_PROVIDER=anthropic       # or openai, with OPENAI_API_KEY
SWITCHBACK_MODEL=claude-haiku-5-5
ANTHROPIC_API_KEY=...
```
```bash
.venv/bin/python -m src.cli agent ent_cnn 2020-06-01 --log run.json
```

**2. Check a draft.** Every ownership claim in a passage, checked against the graph:
```bash
.venv/bin/python -m src.cli claims "CNN, which Comcast owned in June 2020, cut staff." --date 2025-03-01
# CONTRADICTED  CNN owned by Comcast (June 2020): the verified owner on 2020-06-30 is AT&T Inc., not Comcast.
```

**3. Benchmarks.** `.venv/bin/python -m bench.run_v2 --limit 5` is a smoke test of benchmark v2; `--summary` rebuilds its tables from the logs in [`bench/v2_runs/`](bench/v2_runs/). `bench.run_eval --limit 3` runs the hand-written one (a fraction of a cent on Haiku), `bench.newsroom` the 13 plain-English questions, and `bench.full_context` the all-filings baseline.

**4. Use it from Claude (MCP).** No key and no extra dependencies:
```bash
claude mcp add switchback -- $PWD/.venv/bin/python $PWD/src/mcp_server.py
```
Then ask Claude *"who owned CNN on 1 June 2020?"*. It gets eight tools: `find_entity`, `legal_moves`, `verify_walk`, `evidence`, `latest_disclosure`, `filing_group`, `company_history` and `check_claim`. Our recorded live trial (4/4) is in [`bench/mcp-trial-results.jsonl`](bench/mcp-trial-results.jsonl).

<details><summary>Claude Desktop config</summary>

```json
{"mcpServers": {"switchback": {"command": "/path/to/switchback/.venv/bin/python", "args": ["/path/to/switchback/src/mcp_server.py"]}}}
```
</details>

---

## Where to look, per criterion
The criteria and points are the ones on the Devpost page. Each row gives the claim and the links that prove it.

| Criterion | Points | The claim | Proof you can check |
|---|---|---|---|
| 🔗 **Relate and connected context** | 30 | Ownership is a path over dated relationships. Relate is the engine, not just storage: it decides which moves are legal on a date, finds the 1,125 companies that changed groups, and diffs a group's lists year to year. 5,310 nodes and 15,496 relationships in two bridged layers, one read-only file. [Follow a deal](https://genziitian.github.io/switchback/#/deals?g=ent_21cf) joins both layers in one answer: each company to its next group, each outlet to its new owner. | [`data/switchback.rl`](data/switchback.rl), committed and opened `--read-only` · [`queries/walker.cypher`](queries/walker.cypher), one file shared by Python and the browser · [`tests/test_readonly.py`](tests/test_readonly.py): every statement classifies `r`, through Python **and** `relate query --classify` · [`web/src/lib/parity.test.ts`](web/src/lib/parity.test.ts): native and WASM return the same rows · [`tests/test_deals.py`](tests/test_deals.py): deal results match the raw exhibits |
| ✅ **Functionality and completeness** | 25 | Browser app with company explorer, CLI, claim checker, MCP server, agent, three frozen benchmarks and a draft-check set, EDGAR importer and source audit, all on one read-only file. | 356 Python and 55 web tests · [`data/edgar_manifest.json`](data/edgar_manifest.json): accession and SHA-256 per filing · [`data/source_audit.json`](data/source_audit.json) · [`verify.sh`](verify.sh) · 14/14 scenarios |
| 🧭 **Usefulness** | 20 | *Who owned this company on that day?* for 5,183 SEC-listed media companies, with the filing; the names editors use (*CNN*, *ESPN*: 48 reviewed brands); a claim checker in the browser and for drafts; *who owns CNN today?* Vague or unknown names get `CLARIFY`, not a guess. Negatives are worded "in this reviewed dataset, on this date". | [Check a claim](https://genziitian.github.io/switchback/#/check) · [Disney and Fox News](https://genziitian.github.io/switchback/#/walk?s=disney_fox_news&d=2019-03-20) · [Company explorer](https://genziitian.github.io/switchback/#/filings?q=CNN) · [`NOTES_DATES.md`](NOTES_DATES.md): an accession number for every date |
| 📖 **Documentation and reproducibility** | 15 | The README follows the hackathon template. A fresh clone reaches a first result with one script and no key, and limits are stated up front. | [`README.md`](README.md) · [`HOW_IT_WORKS.md`](HOW_IT_WORKS.md) · [`verify.sh`](verify.sh) · [`NOTES_API.md`](NOTES_API.md): what we learned about Relate's API by running it |
| 💡 **Creativity** | 10 | Text-to-Cypher turned around: the model never writes a query. This is the "graph-walking agent cursor" from the [Relate ideas list](https://github.com/jexp/relate-ideas), built and measured on its own test: tokens, false owners and time to answer, against free queries. It doesn't replace text-to-Cypher; walking is the default, and the query stays for experts. | [Walk it yourself](https://genziitian.github.io/switchback/#/walk?s=cnn_2020&d=2020-06-01) · [live tamper test](https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019) |
| 🤖 **AI and agents** | named in Neo4j's announcement | The model reads questions and drafts, walks the graph and uses 8 MCP tools; a verifier gives the verdict. 0 false owners in 964 answers on two model families (704/704 generated, 257/260 held out), and 0 wrong verdicts on 150 planted draft claims, against text-to-Cypher and the model alone. | [`src/agent.py`](src/agent.py) · [`src/question.py`](src/question.py) · [`src/claims.py`](src/claims.py) · [`bench/v2_results.md`](bench/v2_results.md) · [`bench/v3_results.md`](bench/v3_results.md) · [`bench/results.md`](bench/results.md) · [`bench/newsroom-results.jsonl`](bench/newsroom-results.jsonl) · [Agent replay](https://genziitian.github.io/switchback/#/replay) · [`src/mcp_server.py`](src/mcp_server.py) |

## Honest limits
- **Two layers, two levels of proof.** Ownership paths (21 entities, 28 dated edges, 20 SEC passages, 28 Jun 2013 to 31 Dec 2024) are hand-checked and verified hop by hop. The 5,183 Exhibit 21 companies only prove a group *listed* the name at a year end: `LISTED`, never `VERIFIED`. Some groups list only significant subsidiaries, so a missing name is `NOT_LISTED`, not "not owned".
- **After 2024, "today" comes from the latest filing.** It is labelled `LATEST_DISCLOSURE` and quoted, never `VERIFIED`. A negative means "not in this reviewed dataset on this date", never "nobody owned it".
- **Provenance was audited once, on 11 Dec 2026.** All 22 excerpts and the two WBD exhibits matched the SEC's HTML ([`data/source_audit.json`](data/source_audit.json)); `python -m src.audit_sources` repeats it. The 58 imported exhibits were fetched from EDGAR by code, with the SHA-256 of each recorded. At query time the hash only proves the excerpt is the audited one.
- **Group-level links.** After 2022, CNN, TNT, TBS and HBO link to Warner Bros. Discovery directly, because the filing names the group, not the subsidiaries in between. These links answer "who ultimately owns it" and are refused for "who is the immediate parent".
- **The browser never calls a model.** Agent replay shows runs recorded with the CLI; live model runs need your own key.
- **The benchmarks are ours.** 30 hand-written, 13 newsroom and 176 generated questions over our own graph: they test faithfulness to the filings, not world knowledge. Read them all in [`bench/questions.jsonl`](bench/questions.jsonl), [`bench/newsroom_cases.json`](bench/newsroom_cases.json) and [`bench/v2_questions.jsonl`](bench/v2_questions.jsonl).
