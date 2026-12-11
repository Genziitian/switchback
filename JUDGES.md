<h1 align="center">Switchback · for the judges</h1>

<p align="center"><b>Who owned this media outlet on that date?</b><br>Switchback walks a Relate graph one dated hop at a time, and every hop cites an SEC filing.<br>The model never writes a query. Plain code gives the verdict.</p>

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
30 questions frozen at git tag `bench-frozen` before any model run. Three systems, one model (Claude Haiku 5.5), one scorer.

<table align="center">
<tr>
<td align="center"><h3>30 / 30</h3><sub>correct answers</sub></td>
<td align="center"><h3>19 / 19</h3><sub>answers that cite exactly<br>the true filings</sub></td>
<td align="center"><h3>0 / 11</h3><sub>asserted an owner when the<br>honest answer was "none"</sub></td>
<td align="center"><h3>7</h3><sub>wrong conclusions caught<br>by the verifier</sub></td>
<td align="center"><h3>39 / 39</h3><sub>plain-English newsroom<br>questions, 3 repeats</sub></td>
<td align="center"><h3>1,093</h3><sub>nodes in the Relate file,<br>2,056 relationships</sub></td>
</tr>
</table>

Text-to-Cypher on the same model got 29/30, but its one miss was a confident wrong answer with a real filing attached ([see E6](https://genziitian.github.io/switchback/#/replay?r=E6)). Giving the model all 20 filings at once still cited exactly the right ones in only 5–6 of 20 answers, and used more tokens per question than Switchback (5,190 vs 4,350). The whole 90-run benchmark cost about 5¢. Full tables: [`bench/results.md`](bench/results.md) and the [README](README.md#results-the-same-model-four-ways).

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
Open **https://genziitian.github.io/switchback/**. Relate runs inside your tab (WebAssembly). Nothing to install, no key, no login.

| # | Click | ✓ You should see |
|---|---|---|
| 1 | [Did Disney get Fox News on 20 Mar 2019?](https://genziitian.github.io/switchback/#/walk?s=disney_fox_news&d=2019-03-20) | ⚠ `NO QUALIFYING PATH`: Fox News went to Fox Corporation the day before. Press **−1d** twice: the trail now ends at 21st Century Fox. |
| 2 | [Who owned CNN on 1 Jun 2020?](https://genziitian.github.io/switchback/#/walk?s=cnn_2020&d=2020-06-01) | ✓ `VERIFIED` in 3 hops to AT&T. Click a hop to read its SEC passage. |
| 3 | [Signed is not closed](https://genziitian.github.io/switchback/#/walk?s=intended_trap) | A deal that was signed but had not closed is drawn in amber, and the verifier refuses it. |
| 4 | [Tamper with one character](https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019) | Toggle **Tamper**: the SHA-256 badge turns red and the verifier refuses the hop. |
| 5 | [SEC filings](https://genziitian.github.io/switchback/#/filings) | *Who owns CNN today?* Skydance, quoted from its Nov 2026 10-Q. Below it, 1,042 subsidiaries from two Exhibit 21 filings, searchable inside Relate in your tab. |
| 6 | [Agent replay](https://genziitian.github.io/switchback/#/replay) | Recorded Claude runs from the benchmark, side by side with text-to-Cypher and retrieval. It opens on text-to-Cypher's confident wrong answer (E6). |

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

**2. Benchmarks.** `.venv/bin/python -m bench.run_eval --limit 3` costs a fraction of a cent on Haiku; `bench.newsroom` runs the 13 plain-English questions and `bench.full_context` the all-filings baseline. The full frozen run is in [`bench/results.md`](bench/results.md), with every raw reply in [`bench/runs/`](bench/runs/).

**3. Use it from Claude (MCP).** No key and no extra dependencies:
```bash
claude mcp add switchback -- $PWD/.venv/bin/python $PWD/src/mcp_server.py
```
Then ask Claude *"who owned CNN on 1 June 2020?"*. It gets six tools: `find_entity`, `legal_moves`, `verify_walk`, `evidence`, `latest_disclosure` and `filing_group`. Our recorded live trial (2/2) is in [`bench/mcp-trial-results.jsonl`](bench/mcp-trial-results.jsonl).

<details><summary>Claude Desktop config</summary>

```json
{"mcpServers": {"switchback": {"command": "/path/to/switchback/.venv/bin/python", "args": ["/path/to/switchback/src/mcp_server.py"]}}}
```
</details>

---

## Where to look, per criterion
The six criteria are scored equally. Each row gives the claim and the links that prove it.

| Criterion | The claim | Proof you can check |
|---|---|---|
| 🔗 **Connected context** | Ownership is a path over dated relationships. Relate is the engine, not just storage: it decides which moves are legal on a date. 1,093 nodes and 2,056 relationships in one read-only file. | [`data/switchback.rl`](data/switchback.rl), committed and opened `--read-only` · [`queries/walker.cypher`](queries/walker.cypher), one file shared by Python and the browser · [`tests/test_readonly.py`](tests/test_readonly.py): every statement classifies `r`, through Python **and** `relate query --classify` · [`web/src/lib/parity.test.ts`](web/src/lib/parity.test.ts): native and WASM return the same rows |
| 🤖 **AI and agents** | Claude reads plain-English questions, walks the graph and uses the MCP tools; a verifier gives the verdict. Measured against three baselines on the same model. | [`src/agent.py`](src/agent.py) · [`src/question.py`](src/question.py) · [`bench/results.md`](bench/results.md) · [`bench/newsroom-results.jsonl`](bench/newsroom-results.jsonl) · [Agent replay](https://genziitian.github.io/switchback/#/replay) · [`src/mcp_server.py`](src/mcp_server.py) |
| 🧭 **Usefulness** | A newsroom question, answered with the filing, including *who owns CNN today?* Vague questions get `CLARIFY`, not a guess. Negatives are worded "in this reviewed dataset, on this date". | [Disney and Fox News](https://genziitian.github.io/switchback/#/walk?s=disney_fox_news&d=2019-03-20) · [`NOTES_DATES.md`](NOTES_DATES.md): an accession number for every date |
| 💡 **Creativity** | Text-to-Cypher turned around: the model never writes a query. This is the "graph-walking agent cursor" from the [Relate ideas list](https://github.com/jexp/relate-ideas), built and measured. | [Walk it yourself](https://genziitian.github.io/switchback/#/walk?s=cnn_2020&d=2020-06-01) · [live tamper test](https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019) |
| ✅ **Completeness** | Browser app, CLI, MCP server, agent, frozen benchmark, EDGAR exhibit importer and source audit, all on one read-only file. | 186 Python and 38 web tests · [`data/source_audit.json`](data/source_audit.json) · [`verify.sh`](verify.sh) · 14/14 scenarios |
| 📖 **Clarity** | One page per audience, diagrams, and limits stated up front. | [`README.md`](README.md) · this page · [`NOTES_API.md`](NOTES_API.md): what we learned about Relate's API by running it |

## Honest limits
- **Two layers, two levels of proof.** Ownership paths (21 entities, 28 dated edges, 20 SEC passages, 28 Jun 2013 to 31 Dec 2024) are hand-checked and verified hop by hop. The 1,042 Exhibit 21 names only prove a name was *listed* by a group at year end; they are not walked as ownership.
- **After 2024, "today" comes from the latest filing.** It is labelled `LATEST_DISCLOSURE` and quoted, never `VERIFIED`. A negative means "not in this reviewed dataset on this date", never "nobody owned it".
- **Provenance was audited once, on 11 Dec 2026.** All 22 excerpts and both exhibits matched the SEC's HTML ([`data/source_audit.json`](data/source_audit.json)); `python -m src.audit_sources` repeats it. At query time the hash only proves the excerpt is the audited one.
- **Group-level links.** After 2022, CNN, TNT, TBS and HBO link to Warner Bros. Discovery directly, because the filing names the group, not the subsidiaries in between. These links answer "who ultimately owns it" and are refused for "who is the immediate parent".
- **The browser never calls a model.** Agent replay shows runs recorded with the CLI; live model runs need your own key.
- **The benchmarks are ours and small.** 30 frozen and 13 newsroom questions, readable in full in [`bench/questions.jsonl`](bench/questions.jsonl) and [`bench/newsroom_cases.json`](bench/newsroom_cases.json).
