"""The ONLY module that touches the Relate Python API (relate-db 1.6.0).

If Relate's API differs from what we expect, this one file changes. See NOTES_API.md.
"""
from __future__ import annotations

import datetime as _dt
from dataclasses import dataclass, field
from typing import Any

import relate

RELATE_VERSION = "1.6.0"
DEFAULT_TIMEOUT_S = 2.0


class StatementTimeout(Exception):
    """A statement ran past the store's statement timeout."""


@dataclass
class Result:
    rows: list[dict[str, Any]]
    execute_ms: float | None = None
    elapsed_ms: float | None = None
    query_type: str | None = None
    columns: list[str] = field(default_factory=list)


def _norm(v: Any) -> Any:
    """Normalise Relate values to JSON-friendly Python: dates become ISO strings."""
    if isinstance(v, (_dt.date, _dt.datetime)):
        return v.isoformat()
    if isinstance(v, list):
        return [_norm(x) for x in v]
    if isinstance(v, dict):
        return {k: _norm(x) for k, x in v.items()}
    return v


class Store:
    def __init__(self, conn: "relate.Connection", path: str, read_only: bool):
        self._conn = conn
        self.path = path
        self.read_only = read_only

    def run(self, stmt: str, params: dict | None = None) -> Result:
        try:
            cur = self._conn.execute(stmt, params or {})
            rows = [{k: _norm(v) for k, v in r.data().items()} for r in cur]
            s = cur.consume()
        except relate.OperationalError as e:
            if "timed out" in str(e):
                raise StatementTimeout(str(e)) from e
            raise
        return Result(
            rows=rows,
            execute_ms=getattr(s, "execute_ms", None),
            elapsed_ms=getattr(s, "elapsed_ms", None),
            query_type=getattr(s, "query_type", None),
            columns=list(rows[0].keys()) if rows else [],
        )

    def classify(self, stmt: str, params: dict | None = None) -> str:
        """Plan without executing; returns 'r' | 'w' | 'rw' | 's'."""
        return self._conn.classify(stmt, params or {}).query_type

    def run_script(self, statements: list[str]) -> int:
        """Execute statements one by one (relate-db runs one statement per call)."""
        n = 0
        for st in statements:
            st = st.strip().rstrip(";").strip()
            if st:
                self._conn.execute(st, {})
                n += 1
        return n

    def close(self) -> None:
        self._conn.close()

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


def open_store(path: str = ":memory:", read_only: bool = True, timeout_s: float | None = DEFAULT_TIMEOUT_S) -> Store:
    conn = relate.connect(path, read_only=read_only)
    if timeout_s:
        conn.statement_timeout = timeout_s
    return Store(conn, path, read_only)


def split_script(text: str) -> list[str]:
    """Split a generated seed script into statements.

    Our generator writes exactly one statement per line, ending with ';', and
    comment lines starting with '//'. Nothing else is supported on purpose.
    """
    out = []
    for line in text.splitlines():
        s = line.strip()
        if not s or s.startswith("//"):
            continue
        out.append(s)
    return out
