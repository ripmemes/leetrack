"""Copies the SQLite database to BACKUP_TARGET with scp. Settings come from .env.

The copy is named after the day of the month, so the last month is kept without any cleanup.
"""
import gzip
import os
import shutil
import sqlite3
import subprocess
import tempfile
from contextlib import closing
from datetime import date
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    load_dotenv(ROOT / ".env")
    url, target = os.getenv("DATABASE_URL", ""), os.getenv("BACKUP_TARGET", "")
    if not url.startswith("sqlite:///"):
        raise SystemExit("DATABASE_URL must be a SQLite URL")
    if not target:
        raise SystemExit("BACKUP_TARGET is not set")
    database = ROOT / "instance" / url.removeprefix("sqlite:///")  # an absolute path stays as it is
    name = f"leetrack-{date.today():%d}.sqlite3.gz"

    with tempfile.TemporaryDirectory() as folder:
        copy, packed = Path(folder) / "copy.sqlite3", Path(folder) / name
        # The backup API gives a consistent copy while the app is writing
        with closing(sqlite3.connect(f"{database.as_uri()}?mode=ro", uri=True)) as source:
            with closing(sqlite3.connect(copy)) as destination:
                source.backup(destination)
                if destination.execute("PRAGMA integrity_check").fetchone() != ("ok",):
                    raise SystemExit("The copy of the database is damaged; nothing was sent")
        with copy.open("rb") as data, gzip.open(packed, "wb") as out:
            shutil.copyfileobj(data, out)
        separator = "" if target.endswith((":", "/")) else "/"
        # -B fails instead of asking for a password
        subprocess.run(["scp", "-q", "-B", str(packed), f"{target}{separator}{name}"], check=True, timeout=600)


if __name__ == "__main__":
    main()
