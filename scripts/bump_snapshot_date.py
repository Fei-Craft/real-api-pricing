# -*- coding: utf-8 -*-
"""Advance data/conventions.json updatedAt when data/adopted.csv changed.

Intended for automated post-merge artifact rebuilds so source PRs do not need
to touch updatedAt and conflict with one another.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ADOPTED_REL = "data/adopted.csv"
CONVENTIONS_PATH = ROOT / "data" / "conventions.json"
UPDATED_AT_RE = re.compile(r'("updatedAt"\s*:\s*")([^"]*)(")')


def git_show(ref: str, rel_path: str) -> str | None:
    proc = subprocess.run(
        ["git", "-C", str(ROOT), "show", f"{ref}:{rel_path}"],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    return proc.stdout if proc.returncode == 0 else None


def today_utc8() -> date:
    return (datetime.now(timezone.utc) + timedelta(hours=8)).date()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--base",
        default="HEAD",
        help="Git ref to compare data/adopted.csv against (default: HEAD).",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Advance updatedAt even if data/adopted.csv is unchanged vs --base.",
    )
    args = parser.parse_args()

    work_adopted = (ROOT / ADOPTED_REL).read_text(encoding="utf-8").replace("\r\n", "\n")
    base_adopted = git_show(args.base, ADOPTED_REL)
    if not args.force and base_adopted is not None and base_adopted.replace("\r\n", "\n") == work_adopted:
        print(f"OK: {ADOPTED_REL} unchanged vs {args.base}; keeping conventions.json updatedAt")
        return

    raw = CONVENTIONS_PATH.read_text(encoding="utf-8")
    parsed = json.loads(raw)
    existing_str = parsed.get("updatedAt", "")
    try:
        existing_date = date.fromisoformat(existing_str)
    except ValueError:
        existing_date = None

    target_date = today_utc8()
    if existing_date is not None and existing_date >= target_date:
        print(f"OK: conventions.json updatedAt is already {existing_str} (>= {target_date.isoformat()})")
        return

    new_str = target_date.isoformat()
    updated, count = UPDATED_AT_RE.subn(rf"\g<1>{new_str}\g<3>", raw, count=1)
    if count != 1:
        sys.exit("bump_snapshot_date: could not locate updatedAt field in data/conventions.json")
    # Verify JSON remains valid after single-line replacement.
    assert json.loads(updated)["updatedAt"] == new_str
    CONVENTIONS_PATH.write_text(updated, encoding="utf-8", newline="\n")
    print(f"Updated conventions.json updatedAt: {existing_str} -> {new_str}")


if __name__ == "__main__":
    main()
