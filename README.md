# Switchback

**Ask who owned a media outlet on any date and get the walk and the SEC filing, never a guess.**

> 🚧 Work in progress for the Relate by Neo4j Hackathon 2026. Video and results table land here before submission.

**Live page (no install, no key):** https://genziitian.github.io/switchback/ — currently the Relate WASM smoke test; the workbench replaces it in Phase 5.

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

## Bring your own key
Only live agent runs and the benchmark need a key. Set `SWITCHBACK_PROVIDER` (`openai` or `anthropic`), `SWITCHBACK_MODEL`, and the provider's key (`OPENAI_API_KEY` or `ANTHROPIC_API_KEY`) in a git-ignored `.env`. See `.env.example`. Everything in the browser works without a key.

## AI tools used
This project was built with help from Claude (Anthropic) as a coding assistant. Details before submission.

## Licence
MIT
