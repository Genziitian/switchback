# For the judges: try Switchback in 1, 5 or 15 minutes

Switchback answers *"who owned this media outlet on this date?"* by walking a hand-curated ownership graph in Relate. Every hop is backed by a verbatim SEC filing. The model never writes a query: Relate offers only the legal, date-valid moves, the model picks one, and plain code decides the verdict.

## 1 minute: in the browser, nothing to install, no key
Open **https://genziitian.github.io/switchback/**. Relate runs in your tab (WebAssembly).

| Click | What you should see |
|---|---|
| [Did Disney get Fox News on 20 Mar 2019?](https://genziitian.github.io/switchback/#/walk?s=disney_fox_news&d=2019-03-20) | `NO QUALIFYING PATH`: Fox News went to Fox Corporation the day before. Press **−1d** twice: the owner changes to 21st Century Fox. |
| [Who owned CNN on 1 Jun 2020?](https://genziitian.github.io/switchback/#/walk?s=cnn_2020&d=2020-06-01) | `VERIFIED` in 3 hops to AT&T, each with its SEC passage. |
| [Signed is not closed](https://genziitian.github.io/switchback/#/walk?s=intended_trap) | A deal that was announced but not completed is refused. |
| [Tamper with one character](https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019) | Toggle **Tamper**: the SHA-256 badge turns red and the verifier refuses the hop. |
| [Agent replay](https://genziitian.github.io/switchback/#/replay) | Recorded Claude runs from the benchmark, replayed step by step on live Relate. |

The **Console** tab lists every statement the page sent to Relate, its `execute_ms`, and Relate's own `classify()` result (`r` = read-only).

## 5 minutes: Relate CLI and Python, still no key
```bash
git clone https://github.com/Genziitian/switchback && cd switchback
python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt
curl -sSfL https://relatedb.ai/install.sh | bash          # Relate CLI 1.6.0
./verify.sh                                               # seed checks, 14 scenarios, read-only proof
.venv/bin/python -m src.cli ask ent_fox_news 2019-03-20 --owner ent_disney
.venv/bin/python -m src.cli walk ent_cnn 2020-06-01       # you pick each legal move
relate query -d data/switchback.rl --read-only --mode envelope \
  "MATCH (n:Entity)-[r:OWNED_BY]->(m) WHERE r.valid_from <= date('2019-03-20') AND (r.valid_to IS NULL OR date('2019-03-20') < r.valid_to) RETURN n.name, m.name"
```

## 15 minutes: the agent, the benchmark, MCP
- **Agent:** put `SWITCHBACK_PROVIDER=anthropic`, `SWITCHBACK_MODEL=claude-haiku-5-5` and `ANTHROPIC_API_KEY` in `.env` (or `openai` with `OPENAI_API_KEY`), then run `.venv/bin/python -m src.cli agent ent_cnn 2020-06-01`.
- **Benchmark:** `.venv/bin/python -m bench.run_eval --limit 3` (a fraction of a cent on Haiku). The full frozen run is in `bench/results.md`, with raw logs in `bench/runs/`.
- **MCP:** `claude mcp add switchback -- $PWD/.venv/bin/python $PWD/src/mcp_server.py`, then ask Claude "who owned CNN on 1 June 2020?".

## Where to look, per criterion
| Criterion | Where |
|---|---|
| Connected context / Relate | `data/switchback.rl` (committed, opened `--read-only`); `queries/walker.cypher` (one file shared by Python and the browser); `tests/test_readonly.py` (every statement classifies `r`, through Python **and** `relate query --classify`); `web/src/lib/parity.test.ts` (native and WASM return the same rows) |
| AI and agents | `src/agent.py` (the model picks moves; the verifier decides); `bench/results.md` (Switchback vs text-to-Cypher vs model+passages, same model, same scorer); `src/mcp_server.py` |
| Completeness | CLI, MCP, browser, benchmark; 160+ Python tests and 38 web tests; `./verify.sh` |
| Usefulness | A newsroom question answered with the filing; honest negatives worded "in this reviewed dataset, on this date" |
| Clarity | This page, `README.md`, `NOTES_API.md` (Relate API probed by running), `NOTES_DATES.md` (an accession number for every date) |
| Creativity | The inversion of text-to-Cypher; Walk it yourself; live tamper test |

## Honest limits
- **Small, curated corpus:** 21 entities, 28 dated ownership edges, 20 SEC passages, covering 28 Jun 2013 to 31 Dec 2024. Later deals (Paramount–Skydance 2025, the 2026 Warner Bros. Discovery combination) are outside it. A negative means "not in this reviewed dataset on this date", never "nobody owned it".
- **The hash proves tampering, not provenance.** It is computed from the excerpt at build time and compared with the committed `data/evidence_hashes.json`. The source of truth is the SEC link next to each passage.
- **Group-level links:** after 2022, CNN, TNT, TBS and HBO are linked to Warner Bros. Discovery directly. The filing names the group, not the subsidiaries in between, so these links answer "who ultimately owns it" but are refused for "who is the immediate parent".
- **The browser does not call a model.** Agent replay shows runs recorded offline with the CLI; live model runs need your own key.
