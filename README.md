# Switchback

**Ask who owned a media outlet on any date and get the walk and the SEC filing, never a guess.**

Switchback is a fact-checking agent for a question newsrooms get wrong: *who owned this outlet on that day?* It walks a hand-curated ownership graph in [Relate](https://relatedb.ai), one dated hop at a time, and every hop is backed by a verbatim excerpt from an SEC filing. **The model never writes a query.** Relate offers only the moves that are legal on that date, the model picks one, and plain code decides the verdict. When the evidence isn't there, Switchback says so instead of guessing.

**▶ Live, no install, no key, no login: https://genziitian.github.io/switchback/** · [Judges: 1, 5 or 15 minutes](JUDGES.md) · [Benchmark results](bench/results.md)

## 60 seconds
- [Did Disney get Fox News on 20 Mar 2019?](https://genziitian.github.io/switchback/#/walk?s=disney_fox_news&d=2019-03-20) **No.** Fox News moved to Fox Corporation the day before; FX went to Disney. Press −1d and the answer changes.
- [Who owned CNN on 1 Jun 2020?](https://genziitian.github.io/switchback/#/walk?s=cnn_2020&d=2020-06-01) Three verified hops to AT&T, each with its filing.
- [Signed is not closed](https://genziitian.github.io/switchback/#/walk?s=intended_trap) An announced deal that had not closed is refused.
- [Tamper with one character](https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019) of a filing: the hash badge turns red and the verifier refuses the hop.
- [Agent replay](https://genziitian.github.io/switchback/#/replay): Claude's recorded benchmark runs, move by move, next to two baselines on the same questions.

## Results
30 frozen questions × 3 systems, **same model** (Claude Haiku 5.5, `claude-haiku-5-5`), same scorer ([`bench/score.py`](bench/score.py)). The questions were tagged `bench-frozen` before any model run. Full table, per family: [`bench/results.md`](bench/results.md); every model reply and Relate statement: [`bench/runs/`](bench/runs/).

| System | Correct | Cites exactly the true filings | Asserted an owner when the honest answer was "none" |
|---|---|---|---|
| **Switchback** (model walks, verifier decides) | **30/30** | **19/19** | **0/11** |
| Text-to-Cypher (model writes the query) | 29/30 | 19/20 | 1/11 |
| Model + passages (retrieval, no graph) | 27/30 | 3/18 | 1/11 |

What the numbers say, honestly:
- **On a small, clean graph, a good text-to-Cypher prompt gets close.** Its one miss is the dangerous kind: on "Who owned News Corp on 1 Jan 2019?" it wrote the relationship backwards and confidently answered *Dow Jones*, citing a real SEC filing. [See it in the replay](https://genziitian.github.io/switchback/#/replay?r=E6).
- **Retrieval names the right owner but rarely cites the right filings.** It cited exactly the passages of the true path 3 times in 18. Once it cited a merger *agreement* that had not closed as evidence of ownership.
- **Switchback's guarantee is structural, not statistical.** Claude proposed 7 answers the verifier refused (concluding at the wrong node, or before taking a single hop); each was caught before any user saw it, and the model recovered. When Claude abstained, the engine's own exhaustive search had to confirm the negative before it was reported.
- **The cost of the guarantee:** about 6× the input tokens of text-to-Cypher (one model call per hop). The whole 90-run benchmark used 268k tokens, about 5 US cents on Haiku.

## How it works
```mermaid
flowchart LR
  Q["Question + date"] --> W["Walker"]
  W -- "edges(node, date)" --> R[("Relate<br/>switchback.rl<br/>read-only")]
  R -- "only legal, date-valid moves" --> M["Model picks one move<br/>(step / conclude / abstain)"]
  M -- "step(edge_id)" --> W
  M -- "conclude(answer)" --> V["Verifier<br/>plain code"]
  V -- "checks every hop: dates, completed,<br/>control, evidence hash" --> OUT["VERIFIED · NO_QUALIFYING_PATH · SEARCH_INCOMPLETE"]
```
- **The inversion of text-to-Cypher.** The model sees `{question, date, here, legal edges, trail}` and answers with one JSON move. It cannot reach an edge the engine did not offer, and an invented edge id is refused and costs a hop. (This is the "graph-walking agent cursor" from the [Relate ideas list](https://github.com/jexp/relate-ideas), built and measured.)
- **The verifier decides, not the model.** A conclusion is only a proposal. `src/verify.py` (mirrored in `web/src/lib/verify.ts`, both run the same 21 test vectors) checks that the trail is connected, every hop is a completed controlling `OWNED_BY` edge valid on the date (half-open intervals), and every passage's SHA-256 matches the committed hash.
- **Three honest verdicts.** `VERIFIED`; `NO_QUALIFYING_PATH`, always worded "in this reviewed dataset on this date" and only when the engine's own exhaustive search confirms it (a model giving up is never reported as a negative); `SEARCH_INCOMPLETE` when the budget runs out.
- **Traps on purpose.** Signed-but-unclosed deals are in the graph as `intended` edges: walkable, labelled, never verified. A name like "Fox" is flagged as ambiguous. A link that a filing states only at group level is refused for "who is the immediate parent".

## How it uses Relate
- **Mode: single file, read-only.** `data/switchback.rl` (21 entities, 28 dated `OWNED_BY` intervals, 20 SEC passages, 5 deals) is committed and opened `--read-only` by the CLI, Python, the agent and the MCP server. It is the artifact a judge can download; read-only because it is reviewed evidence.
- **The same graph in your browser.** `@relate/relate-wasm` runs in a Web Worker and hydrates `:memory:` from the same generated `data/seed.cypher`. A parity test proves native and WASM return the same rows for every walker statement.
- **One set of queries.** `queries/walker.cypher` holds every statement, split on `// @name`, imported by Python and by TypeScript. Every one of them classifies as `r` through Relate's `classify()`, checked through the Python API **and** `relate query --classify`.
- **Relate features used:** `OWNED_BY` relationship properties with real `date` values, `SHORTEST 1` with a relationship predicate (the browser's cross-check), full-text index search (`find`), statement timeouts (become `SEARCH_INCOMPLETE`), `execute_ms` from the result envelope (shown per hop and in the Console tab).
- Relate **1.6.0** everywhere (CLI, `relate-db`, `@relate/relate-wasm`). API behaviour we verified by running it is in [`NOTES_API.md`](NOTES_API.md).

## Try it (5 minutes, no key)
```bash
git clone https://github.com/Genziitian/switchback && cd switchback
python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt
curl -sSfL https://relatedb.ai/install.sh | bash                      # Relate CLI 1.6.0
./verify.sh                                                           # seed checks, scenarios, read-only proof
.venv/bin/python -m src.cli ask ent_fox_news 2019-03-20 --owner ent_disney
.venv/bin/python -m src.cli walk ent_cnn 2020-06-01                   # walk it yourself, one legal move at a time
```

## Run the agent and the benchmark (bring your own key)
Put these in a git-ignored `.env` (see `.env.example`):
```bash
SWITCHBACK_PROVIDER=anthropic          # or openai
SWITCHBACK_MODEL=claude-haiku-5-5      # the model used for bench/results.md
ANTHROPIC_API_KEY=...                  # or OPENAI_API_KEY for openai
```
```bash
.venv/bin/python -m src.cli agent ent_cnn 2020-06-01 --log run.json   # one live walk
.venv/bin/python -m bench.run_eval --limit 3                          # a fraction of a cent on Haiku
.venv/bin/python -m bench.run_eval                                    # the full frozen benchmark
```
The 30 questions are frozen at git tag `bench-frozen`, committed before any model run. Every system is scored by the same code (`bench/score.py`). Raw runs, including every model reply and every Relate statement, are in `bench/runs/`. Everything in the browser works without a key.

## Use it from an AI tool (MCP)
`python -m src.mcp_server` speaks the Model Context Protocol over stdio, with no key and no extra dependencies. It opens `data/switchback.rl` read-only and offers four tools:

| Tool | What it does |
|---|---|
| `find_entity` | Name or alias search; says when a name is ambiguous ("Fox"). |
| `legal_moves` | The ownership edges you may walk from an entity on a date. |
| `verify_walk` | Replays a list of edge ids and runs the verifier: `VERIFIED` with per-hop evidence, or `REFUSED` with the reason. |
| `evidence` | The verbatim SEC passage behind an edge. |

Claude Code: `claude mcp add switchback -- $PWD/.venv/bin/python $PWD/src/mcp_server.py`. Claude Desktop, in `claude_desktop_config.json`:
```json
{"mcpServers": {"switchback": {"command": "/path/to/switchback/.venv/bin/python", "args": ["/path/to/switchback/src/mcp_server.py"]}}}
```

## Honest limits
- **Small and curated, on purpose:** two ownership clusters (Disney / 21st Century Fox / Fox Corporation, and Time Warner / AT&T / Warner Bros. Discovery) plus a News Corp trap. Every date has an SEC accession number in [`NOTES_DATES.md`](NOTES_DATES.md).
- **The corpus ends on 31 December 2024.** Later deals (Paramount–Skydance in 2025, the 2026 Warner Bros. Discovery combination) are outside it. "No qualifying path" never means "nobody owned it".
- **The hash detects tampering; it does not prove provenance.** It is computed from the excerpt at build time and compared with the committed `data/evidence_hashes.json`. The source of truth is the sec.gov link beside every passage.
- **The browser never calls a model.** Agent replay shows runs recorded with the CLI.

## AI tools used
- **Inside the product:** the agent and both benchmark baselines call Claude Haiku 5.5 (`claude-haiku-5-5`, Anthropic) through `src/llm_anthropic.py`; an OpenAI adapter is included. The key is read from `.env` (`ANTHROPIC_API_KEY` / `OPENAI_API_KEY`), never committed.
- **Building it:** the code, tests and docs were written with Claude Code (Anthropic) as a coding assistant, with a review pass by OpenAI Codex, under the author's direction and review. SEC passages were read on sec.gov and copied verbatim; every date was checked against its filing.

## Licence
MIT
