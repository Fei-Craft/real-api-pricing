# Contributing to Real API Pricing

Thank you for helping keep subscription quota and real unit-price data transparent and accurate.

## Language Policy

All public GitHub activity in this repository must be written in **English**:

- Git commit messages
- Pull request titles, descriptions, and review comments
- GitHub issue titles, bodies, and comments

> The repository still publishes bilingual (English + Chinese) charts, READMEs, and website content, and `data/research/` archives original evidence in its source language (Chinese screenshots/posts are completely fine as evidence).

## Source-Only Pull Requests

To prevent merge conflicts across concurrent data PRs, **pull requests must only edit source files** and must **not** commit generated outputs:

- Do **not** commit changes to:
  - `data/adopted.csv`
  - `derived/**`
  - `charts/**`
- Do **not** hand-edit `<!-- stat:... -->` blocks in `README.md`, `README.zh.md`, or `data/README.md`, and do **not** manually bump `updatedAt` in `data/conventions.json` unless you are changing another convention field.
- CI automatically runs the full data and chart pipeline on every PR to verify your changes against all checks, website tests, and CLI tests.
- Once a PR is merged into `main`, the `Rebuild derived data and charts` GitHub Action automatically regenerates `data/adopted.csv`, `derived/`, `charts/`, README statistics, and `data/conventions.json` (`updatedAt`), and opens/updates the rolling `bot/rebuild-artifacts` PR.

If you ran the build locally to preview charts before opening a PR, revert the generated outputs before committing:

```sh
git checkout origin/main -- data/adopted.csv derived charts
```

## Contributing Data & Evidence

1. **Research-only PRs** (preferred for new measurements or vendor changes awaiting review):
   - Add a new dated JSON file under `data/research/` without modifying `scripts/build_adopted.py`.
   - Cite verifiable URLs, timestamps, plan/model names, and exact token breakdowns when available.
2. **Adopted data PRs**:
   - Follow the rules in [CONVENTIONS.md](CONVENTIONS.md) and log rationale in [DECISIONS.md](DECISIONS.md).
   - Update `scripts/build_adopted.py` (including `DATA_DATES`) and add/update the corresponding English translations in `data/i18n/adopted.en.json` whenever `source` or `decision_note` changes (`python scripts/checks/verify_i18n.py --sync`).
   - See [BUILD.md](BUILD.md) for local verification commands.
