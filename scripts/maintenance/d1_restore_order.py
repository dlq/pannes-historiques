"""Prepare a private D1 SQL export for restore, placing views before triggers.

Streams table/data statements; buffers only view and trigger definitions. The
source is never modified, and the output is created exclusively with mode 0600.
This prepares SQL only: it never connects to or modifies a database.
"""

from __future__ import annotations

import argparse
import os
import re
import sqlite3
from pathlib import Path

from scripts.maintenance.shared_geometry_migrate import statements


def ordered_restore(source, output) -> None:
    views, triggers = [], []
    pending = ""
    for line in source:
        pending += line
        if not sqlite3.complete_statement(pending):
            continue
        # D1 emits one statement per line except multiline schema objects.
        complete = [pending] if pending.count(";") == 1 else statements(pending)
        pending = ""
        for statement in complete:
            sql = re.sub(r"(?m)^\s*--[^\n]*", "", statement).lstrip().upper()
            if sql.startswith("CREATE VIEW"):
                views.append(statement)
            elif sql.startswith("CREATE TRIGGER"):
                triggers.append(statement)
            else:
                output.write(statement.rstrip() + "\n")
    if pending.strip() and not all(
        not line.strip() or line.lstrip().startswith("--") for line in pending.splitlines()
    ):
        raise ValueError("Incomplete SQL export; do not use the partial output")
    for statement in views + triggers:
        output.write(statement.rstrip() + "\n")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.source.resolve() == args.output.resolve():
        parser.error("source and output must differ")
    with args.source.open() as source:
        descriptor = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "w") as output:
            ordered_restore(source, output)


if __name__ == "__main__":
    main()
