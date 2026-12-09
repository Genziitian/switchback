# Switchback

**Ask who owned a media outlet on any date and get the walk and the SEC filing, never a guess.**

> 🚧 Work in progress for the Relate by Neo4j Hackathon 2026. Video and results table land here before submission.

**Live workbench (no install, no key, no login):** https://genziitian.github.io/switchback/

It opens mid-answer. Every link below is a full, reproducible state:
- [Did Disney get Fox News on 20 Mar 2019?](https://genziitian.github.io/switchback/#/walk?s=disney_fox_news&d=2019-03-20) No: Fox News moved to Fox Corporation the day before. Scrub to 18 Mar and the answer changes.
- [Who owned CNN on 1 Jun 2020?](https://genziitian.github.io/switchback/#/walk?s=cnn_2020&d=2020-06-01) Three verified hops to AT&T.
- [Signed is not closed](https://genziitian.github.io/switchback/#/walk?s=intended_trap) The verifier refuses a deal that was announced but not completed.
- [Tamper with one character](https://genziitian.github.io/switchback/#/walk?s=fx_after&d=2019-03-20&t=own_0008,own_0014&c=1&x=ev_21cf_merger_2019) FX to Disney verifies, until one character of the merger filing changes: the hash badge turns red and the verifier refuses the hop.

What is on the page:
- **Trail map.** The walk is drawn as a switchback climbing from the asset to its owner. Only the hops taken and the legal next moves from where you stand are drawn, never the whole graph. Click a ghost move to walk it yourself.
- **Ownership over time.** One track per entity, one bar per `OWNED_BY` interval, coloured by owner; hatched bars are signed but not closed. Drag the date, jump between deal dates, or press play.
- **Evidence panel.** The verbatim SEC passage behind each hop, its accession number, a link to sec.gov, a SHA-256 recomputed in your browser against the hash committed in this repo, and an evidence table with Verified / Refused filters.
- **Relate console.** A panel tab listing every statement the page sent to Relate, its `execute_ms`, row count, parameters, and Relate's own `classify()` result (`r`, read-only).

Switchback inverts text-to-Cypher. The model never writes a query. Relate offers only the legal, date-valid moves from where you stand in a hand-curated ownership graph, the model picks one, and a plain-code verifier decides the verdict: `VERIFIED`, `NO_QUALIFYING_PATH` (in this reviewed dataset, on this date) or `SEARCH_INCOMPLETE`. Every hop is backed by a verbatim excerpt from an SEC filing.

## How it uses Relate
- **Mode: single file.** `data/switchback.rl` is committed and every consumer opens it `--read-only`.
- Single file, because it is the artifact a judge can download and inspect. Read-only, because the graph is reviewed evidence and nothing at query time may change it.
- The browser cannot open a `.rl`, so it hydrates the same generated `data/seed.cypher` into `:memory:` with `@relate/relate-wasm`, and a parity test proves both return the same answers.

Relate version pinned: **1.6.0** (CLI, `relate-db`, `@relate/relate-wasm`).

## Corpus scope
The corpus ends on **31 December 2024** (`CORPUS_END`). "Still owned" means "owned on that date, in this reviewed dataset". Later deals (Paramount–Skydance in 2025, the Paramount–WBD combination in 2026) are outside it unless listed in `NOTES_DATES.md`.

Intervals are half-open: an edge is valid on date D when `valid_from <= D < valid_to`. The effective date of a deal is the first day of the new owner.

## Try it
```bash
git clone https://github.com/Genziitian/switchback && cd switchback
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt   # relate-db 1.6.0 (Python 3.12 recommended)
curl -sSfL https://relatedb.ai/install.sh | bash                      # Relate CLI 1.6.0
./verify.sh                                                           # no key, a few seconds
.venv/bin/python -m src.cli ask ent_fox_news 2019-03-20 --owner ent_disney
.venv/bin/python -m src.cli walk ent_cnn 2020-06-01                   # walk it yourself
```

## Use it from an AI tool (MCP)
`python -m src.mcp_server` speaks the Model Context Protocol over stdio, with no key and no extra dependencies. It opens `data/switchback.rl` read-only and offers four tools:

| Tool | What it does |
|---|---|
| `find_entity` | Name or alias search; says when a name is ambiguous ("Fox"). |
| `legal_moves` | The ownership edges you may walk from an entity on a date. |
| `verify_walk` | Replays a list of edge ids and runs the verifier: `VERIFIED` with per-hop evidence, or `REFUSED` with the reason. |
| `evidence` | The verbatim SEC passage behind an edge. |

The client picks the moves; the verifier decides the answer. Claude Code: `claude mcp add switchback -- /path/to/switchback/.venv/bin/python -m src.mcp_server` (run it from the repo folder). Claude Desktop, in `claude_desktop_config.json`:

```json
{"mcpServers": {"switchback": {"command": "/path/to/switchback/.venv/bin/python", "args": ["-m", "src.mcp_server"], "cwd": "/path/to/switchback"}}}
```

## Bring your own key
Only live agent runs and the benchmark need a key. Set `SWITCHBACK_PROVIDER` (`openai` or `anthropic`), `SWITCHBACK_MODEL`, and the provider's key (`OPENAI_API_KEY` or `ANTHROPIC_API_KEY`) in a git-ignored `.env`. See `.env.example`. Everything in the browser works without a key.

## AI tools used
This project was built with help from Claude (Anthropic) as a coding assistant. Details before submission.

## Licence
MIT
