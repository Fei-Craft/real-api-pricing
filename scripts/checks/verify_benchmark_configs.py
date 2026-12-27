"""Check lossless records, exact modes, explicit mappings and unchanged price inputs."""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from compute import SCORE_FILES, BOARDS, current_score_records
from benchmark_configs import candidates, configuration

def read(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))

configs = read("derived/benchmark-configurations.json")
links = read("derived/benchmark-points.json")
points = read("derived/points.json")["points"]
expected = current_score_records([(file, read("data/research/" + file)) for file in SCORE_FILES])
# Updating a benchmark replaces the full snapshot, even when a removed model had
# a higher old score. Other boards and all efforts of the new snapshot survive.
old = {"boards": [{"boardId": "aa_intelligence_index"}, {"boardId": "arena_code"}],
       "scores": [{"boardId": "aa_intelligence_index", "model": "removed", "score": 99},
                  {"boardId": "arena_code", "model": "keep", "score": 1000}]}
new = {"boards": [{"boardId": "aa_intelligence_index"}],
       "scores": [{"boardId": "aa_intelligence_index", "model": "new", "score": 40},
                  {"boardId": "aa_intelligence_index", "model": "new", "score": 30}]}
assert current_score_records([("old", old), ("new", new)]) == [
    ("old", old["scores"][1]), *(('new', r) for r in new["scores"])]
assert current_score_records([("old", old), ("empty", {"boards": new["boards"], "scores": []})]) == [
    ("old", old["scores"][1])]
assert len(configs) == len(expected)
supplement = {"boards": new["boards"], "supplement": True, "baseSnapshot": "old",
              "scores": [{"boardId": "aa_intelligence_index", "model": "new", "score": 90}]}
assert ("extra", supplement["scores"][0]) in current_score_records([("old", old), ("extra", supplement)])
assert current_score_records([("old", old), ("extra", supplement), ("new", new)]) == current_score_records([
    ("old", old), ("new", new)])
assert current_score_records([("old", old), ("extra", supplement),
                              ("empty", {"boards": new["boards"], "scores": []})]) == [("old", old["scores"][1])]
# A supplement without baseSnapshot belongs to the snapshot current at its position:
# a later full snapshot of the same (routed) board supersedes it, an earlier one does not.
loose = {"boards": new["boards"], "supplement": True,
         "scores": [{"boardId": "aa_intelligence_index", "model": "loose", "score": 70}]}
assert ("loose", loose["scores"][0]) in current_score_records([("old", old), ("loose", loose)])
assert current_score_records([("old", old), ("loose", loose), ("new", new)]) == current_score_records([("old", old), ("new", new)])
aa_row = {"boardId": "terminal_bench_4", "model": "m", "score": 1, "secondary": {"agentHarness": "Artificial Analysis"}}
tb_row = {"boardId": "terminal_bench_4", "model": "m", "score": 2, "secondary": {"agentHarness": "Codex"}}
routed = {"boards": [], "supplement": True, "scores": [aa_row, tb_row]}
assert current_score_records([("sup", routed), ("tb", {"boards": [{"boardId": "terminal_bench_4"}], "scores": []})]) == [("sup", aa_row)]
assert current_score_records([("sup", routed), ("aa", {"boards": [{"boardId": "aa_terminal_bench_4"}], "scores": []})]) == [("sup", tb_row)]
assert len({c["configuration_id"] for c in configs}) == len(configs)
for c, (file, record) in zip(configs, expected):
    assert c["archive"] == file and c["raw_record"] == record
    sec = record.get("secondary", {})
    assert c["score_is_estimated"] == sec.get("intelligenceIndexIsEstimated", record.get("scoreIsEstimated"))
    assert c["mean_cost_usd_per_task"] == sec.get("meanCostUsdPerTask", sec.get("cost"))
    assert c["median_cost_usd_per_task"] == sec.get("medianCostPerTaskUsd")
    assert c["score_low"] == (record["score"] - sec["ciMinus"] if "ciMinus" in sec else None)
    assert c["score_high"] == (record["score"] + sec["ciPlus"] if "ciPlus" in sec else None)

adopted = list(csv.DictReader((ROOT / "data/adopted.csv").open(encoding="utf-8-sig")))
indexed = {p["id"]: p for p in points}
by_id = {c["configuration_id"]: c for c in configs}
expected_links = set()
for row in adopted:
    pid = row["plan_id"] + "::" + row["served_model"]
    p = indexed[pid]
    assert p["real_usd_per_mtok"] == float(row["real_usd_per_mtok"])
    for board in BOARDS:
        matches = candidates(row, configs, board)
        expected_links.update((pid, board, c["configuration_id"]) for c in matches)
        assert p[board + "__configuration_count"] == len(matches)
        assert p[board + "__score"] == max((c["score"] for c in matches), default=None)
        if matches:
            selected = by_id[p[board + "__configuration_id"]]
            assert selected in matches
            assert p[board + "__variant"] == selected["variant"]
assert expected_links == {(p["point_id"], p["board"], p["configuration_id"]) for p in links}
assert len(expected_links) == len(links)
assert all(p["mapping_note"] and p["mapping_confidence"] and p["quota_effort_matched"] is None for p in links)

# Removing a mode must leave that mode unscored, never borrow the other mode.
# Synthetic fixtures: AA Coding Agent Index v1.5 dropped Cursor CLI, so no live
# configuration carries a service mode any more. The rule still governs the six
# Composer rows in adopted.csv, which keep their price and allowance but score
# nowhere until a board covers Composer again.
composer = [configuration(dict(boardId="aa_coding_agent_index", model="composer-2.5",
                               variantLabel=label, score=38.3008), "test")
            for label in ("Cursor CLI - Composer 2.5", "Cursor CLI - Composer 2.5 Fast")]
for mode in ("standard", "fast"):
    row = dict(served_model="composer-2.5", plan_id="cursor_ultra" + ("_composer_fast" if mode == "fast" else ""))
    assert candidates(row, composer, "aa_coding_agent_index")
    assert not candidates(row, [c for c in composer if c["service_mode"] != mode], "aa_coding_agent_index")
unknown = configuration(dict(boardId="arena_code", model="unknown", variantLabel="unknown-preview", score=1), "test")
assert unknown["reasoning_effort"] is None and unknown["agent_harness"] is None
assert unknown["score_low"] is None and unknown["mean_cost_usd_per_task"] is None
unknown_mode = configuration(dict(boardId="aa_coding_agent_index", model="composer-2.5", variantLabel="Cursor CLI - Composer 2.5 Turbo", score=99), "test")
assert unknown_mode["service_mode"] is None
assert not candidates(dict(served_model="composer-2.5", plan_id="cursor_ultra"), [unknown_mode], "aa_coding_agent_index")
assert configuration(dict(boardId="arena_code", model="a", variantLabel="a-xHigh (codex-harness)", score=1), "test")["reasoning_effort"] == "xhigh"
assert not any(c["board"] == "open_design_arena" for c in configs)
assert indexed["deepseek_v41_flash_offpeak::deepseek-v4.1-flash"]["real_usd_per_mtok"] == 0.00966
assert indexed["deepseek_v41_flash_peak::deepseek-v4.1-flash"]["real_usd_per_mtok"] == 0.01932
# DeepSeek V4.1 Flash 1214 (2026-12-14) is a dated build of the same served model;
# its AA v5.1.1 and official Terminal-Bench 4.1 rows map to deepseek-v4.1-flash, while older models
# absent from the AA v5.1.1 snapshot (such as GPT-6 Astra or rotated-out Claude 5.5) stay unscored on AA v5.1.1.
assert indexed["opencode_go::deepseek-v4.1-flash"]["aa_intelligence_index__score"] == 39.565
assert indexed["opencode_go::deepseek-v4.1-flash"]["terminal_bench_4__score"] == 56.97
assert indexed["opencode_go::deepseek-v4.1-flash"]["terminal_bench_4__score_is_self_reported"] is False
assert indexed["chatgpt_plus::gpt-6-astra"]["aa_intelligence_index__score"] is None
assert indexed["claude_pro::claude-opus-5.5"]["aa_intelligence_index__score"] is None
assert indexed["claude_pro::claude-opus-5.5"]["aa_coding_agent_index__score"] == 58.1586
assert indexed["stepfun_plus_cn_offpeak::step-5"]["aa_intelligence_index__score"] == 36.5511
assert indexed["stepfun_plus_cn_offpeak::step-5"]["aa_terminal_bench_4__score"] == 45.4545
assert indexed["google_ai_ultra_5x_us::gemini-4-helium"]["aa_intelligence_index__score"] == 55.3116
assert indexed["google_ai_ultra_5x_us::gemini-4-helium"]["terminal_bench_4__score"] == 60.61
assert indexed["google_ai_ultra_5x_us::gemini-4-helium"]["frontier_cs_2__score"] == 55.3
# GPT-6.3 Astra (adopted 2026-12-27): Plus full-window measurement, strict 10x/20x Pro tiers, metered API, and 9 live boards.
assert indexed["chatgpt_plus::gpt-6.3-astra"]["monthly_yi"] == 6.31
assert indexed["chatgpt_pro_10x::gpt-6.3-astra"]["monthly_yi"] == 63.13
assert indexed["chatgpt_pro_20x::gpt-6.3-astra"]["monthly_yi"] == 126.27
assert indexed["openai_astra63_api::gpt-6.3-astra"]["real_usd_per_mtok"] == 0.788
assert indexed["chatgpt_plus::gpt-6.3-astra"]["aa_intelligence_index__score"] == 61.4583
assert indexed["chatgpt_plus::gpt-6.3-astra"]["aa_intelligence_index__configuration_count"] == 6
assert any(
    c["board"] == "aa_intelligence_index"
    and c["model"] == "gpt-6.3-astra"
    and c["reasoning_effort"] == "persistent"
    for c in configs
)
assert indexed["chatgpt_plus::gpt-6.3-astra"]["aa_omniscience__score"] == 44.9
assert indexed["chatgpt_plus::gpt-6.3-astra"]["terminal_bench_4__score"] == 68.18
assert indexed["chatgpt_plus::gpt-6.3-astra"]["aa_terminal_bench_4__score"] == 66.6667
assert indexed["chatgpt_plus::gpt-6.3-astra"]["aa_frontiercode_2__score"] == 48.362
assert indexed["chatgpt_plus::gpt-6.3-astra"]["frontier_cs_2__score"] == 68.1
assert indexed["chatgpt_plus::gpt-6.3-astra"]["arena_code__score"] == 1938
assert indexed["chatgpt_plus::gpt-6.3-astra"]["arena_agent_mode__score"] == 1395
assert indexed["chatgpt_plus::gpt-6.3-astra"]["aa_coding_agent_index__score"] == 55.2876
# Normalized per-task costs are preserved on AA Intelligence, AA Coding Agent, and official Terminal-Bench 4.1.
assert indexed["chatgpt_plus::gpt-6.3-astra"]["aa_intelligence_index__mean_cost_usd_per_task"] == 8.7051
assert indexed["chatgpt_plus::gpt-6.3-astra"]["aa_coding_agent_index__mean_cost_usd_per_task"] == 6.1972
assert indexed["chatgpt_plus::gpt-6.3-astra"]["aa_coding_agent_index__median_cost_usd_per_task"] == 5.2222
tb4_official = [c for c in configs if c["board"] == "terminal_bench_4"]
assert len(tb4_official) == 76
for c in tb4_official:
    sec = c["raw_record"].get("secondary", {})
    if sec.get("totalCostUsd") is not None and (sec.get("nTrials") or 0) > 0:
        expected_mean = sec["totalCostUsd"] / sec["nTrials"]
        assert c["mean_cost_usd_per_task"] is not None
        assert abs(c["mean_cost_usd_per_task"] - expected_mean) <= 1e-5, (c["variant"], c["mean_cost_usd_per_task"], expected_mean)
# AA-Omniscience v1.1 (Net Score, -100..100) and FrontierCS 2 (FCI, agent board).
omni = [c for c in configs if c["board"] == "aa_omniscience"]
assert len(omni) == 78 and any(c["score"] < 0 for c in omni)
assert indexed["anthropic_fable52_api::claude-fable-5.2"]["aa_omniscience__score"] > 0
fcs2 = [c for c in configs if c["board"] == "frontier_cs_2"]
assert len(fcs2) == 31 and all(c["agent_harness"] for c in fcs2)
# Upstream omits COST for MiniMax M4 and Step 5 in the Dec 20, 2026 FrontierCS 2 snapshot.
assert all(
    c["mean_cost_usd_per_task"] is not None
    or c["model"] in {"minimax-m4", "step-5"}
    for c in fcs2
)
assert indexed["openai_astra62_api::gpt-6.2-astra"]["frontier_cs_2__score"] == 64.7
# FrontierCode 2.0 (AA, Stirrup harness).
aa_fc2 = [c for c in configs if c["board"] == "aa_frontiercode_2"]
assert len(aa_fc2) == 78 and all(c["agent_harness"] == "Artificial Analysis (Stirrup)" for c in aa_fc2)
assert indexed["anthropic_fable52_api::claude-fable-5.2"]["aa_frontiercode_2__score"] == 49.1276
assert indexed["opencode_go::minimax-m4"]["aa_frontiercode_2__score"] == 32.9196
assert indexed["opencode_go::glm-5.4"]["aa_frontiercode_2__score"] == 28.2369
assert indexed["google_ai_ultra_5x_us::gemini-4-helium"]["aa_frontiercode_2__score"] == 40.1617
assert next(c for c in aa_fc2 if c["model"] == "qwen4-max")["reasoning_effort"] == "xhigh"
assert next(c for c in aa_fc2 if c["model"] == "kimi-k3.1-pro")["reasoning_effort"] == "max"
assert {c["reasoning_effort"] for c in aa_fc2 if c["model"] in {"deepseek-v4-pro", "gpt-6-luna"} and "non-reasoning" in c["variant"]} == {"non-reasoning"}
# Archived reasoningEffort fields win over display labels, and "Max" in a Qwen model
# name never leaks into reasoning_effort when no effort suffix is declared.
assert next(c for c in configs if c["board"] == "aa_coding_agent_index" and c["model"] == "kimi-k3.1-pro")["reasoning_effort"] == "max"
assert next(c for c in configs if c["board"] == "aa_intelligence_index" and c["model"] == "qwen4-max")["reasoning_effort"] is None
assert next(c for c in configs if c["board"] == "aa_coding_agent_index" and c["model"] == "qwen3.8-max")["reasoning_effort"] is None
assert next(c for c in configs if c["board"] == "deepswe_1_1" and c["model"] == "qwen3.8-max")["reasoning_effort"] == "xhigh"
assert next(c for c in configs if c["board"] == "frontier_cs_2" and c["model"] == "qwen4-max")["reasoning_effort"] is None
print(f"PASS: {len(configs)} configurations preserved, {len(links)} explicit mappings, exact modes, source CIs/costs and price inputs verified")
