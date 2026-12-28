"""Verify selected AA records against the separately preserved public raw payload."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from compute import SCORE_FILES, current_score_records

archives = [(name, json.loads((ROOT / "data/research" / name).read_text(encoding="utf-8")))
            for name in SCORE_FILES]
raw_archives = {name: archive for name, archive in archives if "rawRecords" in archive}
count = 0
for name, row in current_score_records(archives):
    if name not in raw_archives or not row["boardId"].startswith("aa_"):
        continue
    secondary = row["secondary"]
    raw = raw_archives[name]["rawRecords"]["aa_intelligence_index" if row["boardId"] == "aa_terminal_bench_4" else row["boardId"]]
    if row["boardId"] == "aa_terminal_bench_4":
        source = next(r for r in raw if (r.get("id") == secondary["modelId"] if "modelId" in secondary else r["slug"] == secondary["slug"]))
        if "terminalBench40" in source:
            tb4 = source["terminalBench40"]
        elif "terminalbench-4-1" in source.get("scores", {}) and "terminalBench41Fraction" in secondary:
            tb4 = source["scores"]["terminalbench-4-1"]
        else:
            tb4 = source["scores"]["terminalbench-4-0"]
        expected = tb4 * 100
        assert secondary["agentHarness"] == "Artificial Analysis"
        assert row["variantLabel"] == "Artificial Analysis - " + (source.get("shortName") or source["name"])
    elif row["boardId"] == "aa_intelligence_index":
        source = next(r for r in raw if (r.get("id") == secondary["modelId"] if "modelId" in secondary else r["slug"] == secondary["slug"]))
        expected = source["intelligenceIndex"]
        assert secondary["intelligenceIndexIsEstimated"] == bool(source.get("intelligenceIndexIsEstimated", False))
        assert row["variantLabel"] == (source.get("shortName") or source["name"])
        if source.get("intelligenceIndexCostPerTask") is not None:
            assert secondary.get("meanCostUsdPerTask") is not None
            assert abs(secondary["meanCostUsdPerTask"] - source["intelligenceIndexCostPerTask"]) <= 0.0001
    elif row["boardId"] == "aa_omniscience":
        source = next(r for r in raw if (r.get("id") == secondary["modelId"] if "modelId" in secondary else r["slug"] == secondary["slug"]))
        expected = source["omniscience"]
        assert row["variantLabel"] == (source.get("shortName") or source["name"])
        assert abs(secondary["omniscienceAccuracy"] - source["scores"]["omniscience-accuracy"] * 100) <= 0.0001
        assert abs(secondary["omniscienceNonHallucination"] - source["scores"]["omniscience-non-hallucination"] * 100) <= 0.0001
    elif row["boardId"] == "aa_frontiercode_2":
        source = next(r for r in raw if r.get("id") == secondary["modelId"])
        expected = source["scores"]["frontiercode-2-0"] * 100
        assert secondary["agentHarness"] == "Artificial Analysis (Stirrup)"
        assert row["variantLabel"] == "Artificial Analysis - " + (source.get("shortName") or source["name"])
        if source.get("isReasoning") is False:
            assert secondary["reasoningEffort"] == "non-reasoning"
        evaluation = next(
            (r for r in raw_archives[name]["rawRecords"].get("aa_frontiercode_2_evaluation_page", [])
             if r.get("id") == secondary["modelId"]),
            None,
        )
        effort = (evaluation or {}).get("effort")
        if isinstance(effort, dict) and effort.get("slug"):
            assert secondary["reasoningEffort"] == effort["slug"]
    else:
        source = next(r for r in raw if r["id"] == secondary["hostConfigId"])
        expected = source["indexScore"] * 100
        assert secondary["agentHarness"] == source["agentName"]
        assert row["variantLabel"] == source["displayLabel"]
        if "model" in source and isinstance(source["model"], dict) and "effort" in source["model"]:
            eff = source["model"]["effort"]
            assert secondary["reasoningEffort"] == (eff["slug"].lower() if isinstance(eff, dict) and eff.get("slug") else None)
        mean_cost = (source.get("mean") or {}).get("costUsd")
        if mean_cost is not None:
            assert secondary.get("meanCostUsdPerTask") is not None
            assert abs(secondary["meanCostUsdPerTask"] - mean_cost) <= 0.0001
        median_cost = ((source.get("percentiles") or {}).get("costUsd") or {}).get("p50")
        if median_cost is not None:
            assert secondary.get("medianCostPerTaskUsd") is not None
            assert abs(secondary["medianCostPerTaskUsd"] - median_cost) <= 0.0001
    assert abs(row["score"] - expected) <= 0.000051, (row, expected)
    assert row["checkedAt"] == raw_archives[name]["collectedAt"]
    assert row["source"].startswith("https://artificialanalysis.ai/")
    count += 1
assert count, "No current AA raw snapshot checked"
print(f"PASS: {count} AA configurations match raw scores, variants, harnesses and estimate flags")
