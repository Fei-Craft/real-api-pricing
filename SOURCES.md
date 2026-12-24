# Sources and third-party notices

The project's original software is licensed under [MIT](LICENSE). This does not relicense third-party material, quotations, or source datasets. Their applicable terms and attribution continue to apply.

## Awesome Coding Plan

- Work: [awesome-coding-plan](https://github.com/mahonzhan/awesome-coding-plan)
- Creator identification requested by the upstream license: mahonzhan@gmail.com
- License notice: Licensed under the Creative Commons Attribution 4.0 International License.
- [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [upstream LICENCE](https://github.com/mahonzhan/awesome-coding-plan/blob/main/LICENCE)
- Used for: historical ChatGPT Plus / Codex Sol and Claude Pro / Opus 4.8 usage measurements. See `data/research/quotas-web-2026-09.json` and `scripts/build_adopted.py`.
- Changes: selected measurements are mapped to this project's served-model identities, normalized to four-week months, combined with separate quota evidence, and transformed into real unit prices and charts. Derived plan estimates and adoption decisions are this project's work, not upstream endorsements. Other upstream figures were not necessarily adopted.

## 《财经》 / Caijing

- Article: 《Token经济，中国账本｜〈财经〉封面》
- Authors and date recorded in the project's evidence: 吴俊宇、周源; 2026-08-17.
- [Archived source URL on NetEase](https://www.163.com/dy/article/L4ILFQL60519DDOA.html)
- Used for: comparison of saturated subscription usage, corroboration of the ChatGPT/Codex estimate, and the Alibaba flagship-model cost estimate. The Alibaba plan tier is an assumption documented in the adoption script, not a confirmed claim of the article.
- Reference record: `data/research/caijing-2026-08.json`. Its historical statements may differ from current adoption decisions.
- No open-content license has been verified. Article text, illustrations and other protected material are not covered by this project's MIT license. Attribution does not itself grant republication permission. The article URL could not be retrieved during the 2026-09-06 license check; its bibliographic details above come from the existing evidence record.

## Lobe Icons / Simple Icons

- [lobehub/lobe-icons](https://github.com/lobehub/lobe-icons), MIT, Copyright (c) 2023 LobeHub. Used for most provider SVG marks in `web/src/assets/provider-logos/`.
- [Simple Icons](https://github.com/simple-icons/simple-icons), CC0. Used for the Xiaomi mark.
- Command Code uses the official commandcode.ai/brand symbol (dark plate + rounded frame + ⌘).
- StepFun five-square mark follows the icon in [stepfun.com](https://www.stepfun.com/assets/logo-B0FsyLQP.svg); the lime–cyan gradient follows the current public avatar.
- Alibaba uses the official Qwen blue mark cut from the chat.qwen.ai lockup; MiniMax uses the official Brand VI (2026-09-14) vector with the gradient rebuilt as #E21680 → #FF633A; OpenCode is cut from the opencode.ai/brand ornate logo in light and dark variants; Zhipu uses the official z.ai mark; SpaceXAI (formerly xAI, rebranded July 2026) uses the official SpaceXAI symbol (squared variant).
- Kimi uses the official Kimi Logomark tile from the Kimi brand kit (Light variant for light theme, Dark variant for dark theme); Devin uses the official Devin mark from the Devin design system (dark-ink and white variants).
- OpenDesign uses the official logo mark from the OpenDesign Cloud console (`open-design.ai/cloud/assets/logo-mark-nav-*.svg`), recoloured to the near-black ink the other mono marks use.
- Factory uses the official favicon tile from [factory.ai](https://factory.ai/favicon.svg); Cursor uses the official cursor-brand-assets Avatars/Square 2D tiles (dark tile for light theme, light tile for dark theme); Ollama uses the official apple-touch-icon tile from ollama.com for dark theme.
- Brand logos remain trademarks of their owners and are used only to identify the corresponding model developer.

## Leaderboards and other evidence

- [Code Arena](https://arena.ai/leaderboard/code) and [Agent Arena](https://arena.ai/leaderboard/agent): separate score snapshots sourced from the official CC BY 4.0 Hugging Face dataset `lmarena-ai/leaderboard-dataset`. Code Arena: `scores-code-arena-round6-2026-12-24.json` (snapshot 2026-12-21, commit `f75317c18490a8c9b37ec514b6812d2223fb4f00`). Agent Arena: `scores-agent-arena-round5-2026-12-20.json` (snapshot 2026-12-18, commit `89fca2b172af5547b5a42d9bf00dbd719fc05545`). Agent Arena switched from Net Improvement % to Agent Arena Index on 2026-11-18.
- [Artificial Analysis Intelligence Index](https://artificialanalysis.ai/leaderboards/models) (v5.1), [AA-Omniscience v1.1](https://artificialanalysis.ai/evaluations/omniscience) (Net Score, -100 to 100), and [Coding Agent Index](https://artificialanalysis.ai/agents/coding-agents) (v2.1): separate score snapshots archived in `data/research/scores-aa-round10-2026-12-20.json` (snapshot 2026-12-20); coding-agent configuration names are retained.
- [Terminal-Bench 4.1](https://www.tbench.ai/leaderboard): official 66-task leaderboard hosted by Stanford / Harbor / the Laude Institute; every harness × model × effort row is retained with its 95% interval and run cost. See `data/research/scores-terminal-bench41-round2-2026-12-20.json` for the current official snapshot (latest run 2026-12-18).
- Terminal-Bench 4.1 (AA): Artificial Analysis independently benchmarks the same 66 tasks on its own `Artificial Analysis` harness (its pages note "Independently benchmarked by Artificial Analysis"); scored as a separate board because same-task results are not interchangeable with official-harness runs. Source site: [artificialanalysis.ai](https://artificialanalysis.ai/). Archived under `boardId=aa_terminal_bench_4` in `data/research/scores-aa-round10-2026-12-20.json` (snapshot 2026-12-20).
- [FrontierCode 2.0 (AA)](https://artificialanalysis.ai/evaluations/frontiercode-2-0): Artificial Analysis's independent implementation (`FrontierCode-AA 2.0`) of Cognition's 132-task FrontierCode 2.0 benchmark on its open-source `Stirrup` harness, graded on pull-request mergeability; archived under `boardId=aa_frontiercode_2` in `data/research/scores-aa-frontiercode2-round1-2026-12-20.json` (snapshot 2026-12-20; 82 mapped configurations across 31 models).
- [FrontierCS 2](https://frontier-cs.org/): 48-task computer science R&D benchmark hosted by UC Berkeley BAIR; uses the headline FrontierCS Capabilities Index (FCI) with pass rates, 90% bootstrap intervals, and per-run costs retained. See `data/research/scores-frontier-cs2-round2-2026-12-20.json` (snapshot 2026-12-19).
- [DeepSWE v1.1](https://deepswe.datacurve.ai/): 113 tasks, Pass@1 %; official rows run on the mini-swe-agent harness; snapshot 2026-09-22 (verified unchanged 2026-12-20). Additional vendor self-reported supplement rows are marked self-reported. Files: `data/research/scores-deepswe-1.1-2026-10-13.json`, `scores-deepswe-selfreport-carry-2026-10-30.json`.
- Retired board — OpenDesign Arena: removed from active charts and site on 2026-12-03; historical snapshots (`data/research/scores-open-design-round1-2026-09-09.json`, `scores-open-design-round2-2026-10-01.json`) remain archived for traceability. OpenDesign Go remains an active subscription channel.
- Official pricing and quota documents, community reports and aggregate local usage measurements: individual sources and adoption rationale are recorded in the data and adoption script.

See [PUBLICATION.md](PUBLICATION.md) for the redaction scope.
