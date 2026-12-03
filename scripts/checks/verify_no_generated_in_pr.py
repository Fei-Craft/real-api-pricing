# -*- coding: utf-8 -*-
"""Reject source pull requests that commit generated pipeline outputs.

Source PRs should only modify source files (scripts/, data/research/,
data/i18n/, config/, docs, web/, cli/, etc.). Derived data and charts are
rebuilt automatically after merge by `.github/workflows/rebuild-artifacts.yml`.
"""
from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GENERATED_EXACT = {"data/adopted.csv"}
GENERATED_PREFIXES = ("derived/", "charts/")


def is_generated_path(path: str) -> bool:
    norm = path.replace("\\", "/")
    return norm in GENERATED_EXACT or norm.startswith(GENERATED_PREFIXES)


def _git(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", "-C", str(ROOT), *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )


def changed_files(base: str | None) -> list[str]:
    # Use -z so Git emits raw NUL-delimited UTF-8 paths without quoting
    # non-ASCII filenames (such as Chinese chart names under charts/zh/).
    if base:
        proc = _git("diff", "--name-only", "-z", f"{base}...HEAD")
        if proc.returncode != 0:
            proc = _git("diff", "--name-only", "-z", base, "HEAD")
    elif _git("rev-parse", "--verify", "--quiet", "HEAD^2").returncode == 0:
        # GitHub Actions pull_request checkouts use a synthetic merge commit
        # whose first parent is the base branch and second parent is the PR head.
        proc = _git("diff", "--name-only", "-z", "HEAD^1", "HEAD")
    else:
        proc = _git("diff", "--name-only", "-z", "origin/main...HEAD")
    if proc.returncode != 0:
        sys.exit(f"verify_no_generated_in_pr: git diff failed: {proc.stderr.strip()}")
    return [path for path in proc.stdout.split("\0") if path]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--base",
        default=None,
        help="Optional git ref to diff against (defaults to PR merge-commit parent HEAD^1, or origin/main).",
    )
    args = parser.parse_args()
    files = changed_files(args.base)
    offending = [path for path in files if is_generated_path(path)]
    if offending:
        shown = offending[:25]
        extra = len(offending) - len(shown)
        print("ERROR: Source PRs must not commit generated pipeline outputs:", file=sys.stderr)
        for path in shown:
            print(f"  - {path}", file=sys.stderr)
        if extra > 0:
            print(f"  ... and {extra} more generated file(s)", file=sys.stderr)
        print(
            "\nThese files are rebuilt automatically after merge by "
            ".github/workflows/rebuild-artifacts.yml.\n"
            "Revert them before pushing:\n"
            "  git checkout origin/main -- data/adopted.csv derived charts",
            file=sys.stderr,
        )
        sys.exit(1)
    print(f"PASS: PR contains no generated outputs (checked {len(files)} changed file(s))")


if __name__ == "__main__":
    main()
