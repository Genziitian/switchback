# Relate 1.6.0 API notes (verified on this machine, 9 Dec 2026)

Every item below was run, not read from docs. Source of truth when code and these notes disagree: the tool. Raw briefing: `NOTES_API_raw.txt` (`relate agent-context`). The full skill bundle is installed at `~/.claude/skills/relate/`.

## Versions
| Surface | Package | Version | Install |
|---|---|---|---|
| CLI | `relate` binary | **1.6.0** (darwin/arm64) | `curl -sSfL https://relatedb.ai/install.sh \| bash` → `~/.local/bin/relate` (signed release) |
| Python | `relate-db` (import `relate`) | **1.6.0** | `pip install relate-db==1.6.0` (wheel works on Python 3.12; venv in `.venv`) |
| Browser / Node | `@relate/relate-wasm` | **1.6.0** | `npm i @relate/relate-wasm@1.6.0` |

Note: Relate CLI prints "relate collects anonymous usage metrics; disable anytime: `relate telemetry off`" on first use. `verify.sh` can set it off for judges.

## CLI
- Build a `.rl` from a script: `relate query -d data/switchback.rl < data/seed.cypher` (each statement ends with `;`; pipe mode stops on the first failure, exit code ≠ 0).
- Read-only query: `relate query -d data/switchback.rl --read-only --mode envelope "<stmt>" --param id=ent_fox_news --param 'd="2019-03-18"'`
  - **`--param` values are parsed as JSON scalars.** A bare word is a string, but `2019-03-18` is *not* a bare word (JSON parse fails: "trailing characters"). **Quote dates**: `--param 'd="2019-03-18"'`.
- Envelope (`--mode envelope`), one JSON object per statement: `{columns, columnTypes, rows:[{col:val}], truncated, notifications, timings:{elapsed_ms, parse_ms, plan_ms, execute_ms, ...}, planCache}`. Dates come back as ISO strings `"2013-06-28"`, column type `DATE`.
- **Classify**: `relate query -d <store> --read-only --classify --mode envelope "<stmt>" [--param ...]` → same envelope with no rows and a top-level **`queryType`** field: `"r"`, `"w"`, `"rw"` or `"s"`. Verified: a MATCH → `r`, `CREATE` → `w`. Params referenced by the statement must still be supplied.
- `--timeout 2s` per statement (exit 7). `--max-rows N` (default 100 under an agent harness; use `LIMIT`).
- Exit codes: 0 ok, 1 runtime, 2 usage, 5 locked/conflict, 6 rejected statement (syntax/type), 7 timeout.
- `.rl` lock: a `.rl` bundle admits **one process at a time**. Never run a reader while the build holds it.

## Python (`relate-db` 1.6.0)
```python
import relate
conn = relate.connect("data/switchback.rl", read_only=True)   # signature: connect(database=':memory:', namespace='neo4j', read_only=False, preview=None)
conn.statement_timeout = 2          # seconds; past it raises relate.OperationalError; None/0 clears
cur = conn.execute(stmt, {"id": "ent_fox_news", "d": "2019-03-18"})
rows = [r.data() for r in cur]      # DATE → datetime.date
s = cur.consume()                   # ResultSummary: query_type, elapsed_ms, execute_ms, parse_ms, plan_ms, counters, notifications, plan, bookmark
conn.classify(stmt, params).query_type   # 'r' | 'w' | 'rw' | 's', never executes
conn.close()
```
- `execute()` runs **one statement**: a `;`-separated script is a syntax error. `build_graph.py` renders one statement per line and executes them one by one (or pipes the file to the CLI).
- A write on a `read_only=True` connection raises `OperationalError` ("WriteOnReadOnlyAccessDatabase").
- Connections are thread-affine.

## WASM (`@relate/relate-wasm` 1.6.0)
```ts
import init, { RelateDb } from '@relate/relate-wasm';           // browser: import from `${BASE_URL}relate/relate.js`
import { parseEnvelope } from '@relate/relate-wasm/envelope.js';
await init();                                  // Node: await init({ module_or_path: fs.readFileSync('.../relate_bg.wasm') })
const db = new RelateDb();                     // :memory:; constructor(read_only?, preview?, options?)
const envs: string[] = db.executeScript(seedCypher, null);   // one JSON string per statement; check each .error
db.setStatementTimeout(2000);                  // ms; timed-out statement returns an error envelope, handle stays usable
const env = parseEnvelope(db.execute(stmt, JSON.stringify(params), { readOnly: true }));  // returns a STRING → parse
db.classify(stmt, JSON.stringify(params))      // string envelope with queryType
```
- `execute()` returns a **string**; engine errors do **not** throw, they come back as `env.error` (string|null). Always check it.
- **Timings differ from the CLI**: the WASM envelope has `execute_ms` and `elapsed_ms` at the **top level** (no `timings` object). Envelope keys: `columns, columnTypes, rows, stats, notifications, error, execute_ms, elapsed_ms, ...`.
- Per-call `{ readOnly: true }` refuses writes as an error envelope ("AccessMode: Writing in read access mode not allowed").
- Same seed script via `executeScript` builds an identical graph (verified on the probe seed: same rows as native for the date-flip query).
- **Works in plain Node**, so the parity test can run native (Python) vs WASM (Node) without Playwright.
- Rust panic / stack overflow traps the instance: classify with `isWasmTrap` from `trap.js`, then recreate the worker.
- Files to copy for the browser: `relate.js`, `relate_bg.wasm`, `trap.js`, `envelope.js`, `snippets/`.
- Transactions are `db.begin()/commit()/rollback()`, not Cypher.

## Cypher (all verified on 1.6.0)
- Constraint: `CREATE CONSTRAINT ent_id FOR (e:Entity) REQUIRE e.id IS UNIQUE;`
- Full-text index: `CREATE FULLTEXT INDEX ent_ft FOR (e:Entity) ON EACH [e.name, e.aliases_text];`
- Full-text query, either form works (native + WASM):
  - `MATCH (e:Entity) SEARCH e IN (FULLTEXT INDEX ent_ft FOR $q LIMIT 5) SCORE AS s RETURN e.id, s`
  - `CALL db.index.fulltext.queryNodes('ent_ft', $q) YIELD node, score RETURN node.id, score`
- Dates: write `date('YYYY-MM-DD')` literals in the seed; compare with `date($d)` where `$d` is an ISO string param. A null property is just absent (`valid_to:null` in CREATE stores nothing; `r.valid_to IS NULL` is true).
- **Predicate-aware shortest path (ultimate owner)**, verified:
  ```cypher
  MATCH p = SHORTEST 1 (a:Entity {id:$id})-[r:OWNED_BY WHERE r.status='completed' AND r.valid_from <= date($d) AND (r.valid_to IS NULL OR date($d) < r.valid_to)]->+(top:Entity)
  WHERE NOT EXISTS { (top)-[r2:OWNED_BY WHERE r2.status='completed' AND r2.valid_from <= date($d) AND (r2.valid_to IS NULL OR date($d) < r2.valid_to)]->() }
  RETURN [n IN nodes(p) | n.id] AS ids
  ```
- 1.6.0 breaking changes to respect: quoted string map keys are syntax errors (use backticks); type mismatches fail at compile time.
- `MATCH (n)` without a label gives an `AllNodesScan` performance notification: always name the label.
