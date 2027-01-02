import test from "node:test";
import { wheelRange } from "./wheelZoom";
import {
  applyDetailsToRows,
  loadSiteDetails,
  mergeSiteDetails,
  resetSiteDetailsCache,
  unpackData,
} from "./loadData";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";

test("Wheel zoom preserves cursor anchor and reversed logarithmic axis direction", () => {
  for (const range of [[1, -3], [1400, 1700]]) {
    const fraction = 0.27;
    const anchor = range[0] + (range[1] - range[0]) * fraction;
    const zoomed = wheelRange(range, fraction, -100);
    assert.ok(Math.abs(zoomed[0] + (zoomed[1] - zoomed[0]) * fraction - anchor) < 1e-9);
    assert.equal(Math.sign(zoomed[1] - zoomed[0]), Math.sign(range[1] - range[0]));
    assert.ok(Math.abs(zoomed[1] - zoomed[0]) < Math.abs(range[1] - range[0]));
    const restored = wheelRange(zoomed, fraction, 100);
    restored.forEach((n, i) => assert.ok(Math.abs(n - range[i]) < 1e-9));
  }
});
import { readdirSync, readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import {
  matchesFeeBand,
  feeBands,
  allowance,
  applyCacheRate,
  cacheScaleFactor,
  csv,
  dataDateLine,
  defaultState,
  accessLine,
  displayPlan,
  effortLabel,
  firstUrl,
  isCacheAdjustable,
  isThirdParty,
  manufacturer,
  mappingNoteLabel,
  metricLabel,
  frontierPath,
  groups,
  pareto,
  planKey,
  PLAN_SLOT,
  price,
  priceExact,
  restore,
  rowsFor,
  barAxis,
  barWidth,
  type Lock,
  SEARCH_MARK_CAP,
  color,
  colorAlpha,
  modelFamilyLabel,
  searchCandidates,
  searchHits,
  searchMatches,
  serialize,
  tableRows,
  visiblePoints,
  workloadLine,
} from "./domain";
import {
  FRONTIER_RADIUS,
  fitLabel,
  placeTextLabels,
  placementRect,
} from "./chartLabels";
import {
  boxToView,
  formatTickPrice,
  hitTest,
  homeView,
  makeBox,
  niceStep,
  panBy,
  priceTicks,
  scoreTicks,
  toPixel,
  zoomAt,
} from "./chartScene";
import { channelColors, dotColors, luminance } from "./palette";
import { readFileSync as readConfig } from "node:fs";
import type { Group, Point, Row, SiteData } from "./types";
const data: SiteData = unpackData(JSON.parse(
  readFileSync(new URL("../public/data/site.json", import.meta.url), "utf8"),
));

test("Packed website mappings restore every original field without data loss", () => {
  const raw = JSON.parse(readFileSync(new URL("../../derived/benchmark-points.json", import.meta.url), "utf8"));
  // Website-only display fields (translations, provenance inherited from the
  // shared configuration) are added on top of the original mapping records.
  assert.deepEqual(
    data.mappings.map(
      ({
        source_en: _se,
        archive: _a,
        archive_url: _au,
        checked_at: _c,
        board_label: _b,
        record_note_zh: _rz,
        record_note_en: _re,
        ...m
      }) => m,
    ),
    raw,
  );
});
test("Anthropic workload line prices the input share as cache writes", () => {
  const p = { workload: "anthropic" } as Point;
  const m = data.conventions.anthropicTokenMix;
  assert.equal(m.cache + m.cacheWrite + m.output, 1);
  assert.equal(
    workloadLine(p, data.conventions, "zh"),
    "Anthropic 统一负载：缓存读 97% / 缓存写 2.5% / 输出 0.5%",
  );
  assert.equal(
    workloadLine(p, data.conventions, "en"),
    "Anthropic workload: 97% cache reads / 2.5% cache writes / 0.5% output",
  );
  const api = data.points.find((q) => q.id === "anthropic_opus55_api::claude-opus-5.5");
  assert.equal(api?.workload, "anthropic");
  assert.ok(workloadLine(api!, data.conventions, "zh").includes("缓存写"));
});
test("Gemini workload line applies 94% cache mix to active Gemini subscriptions while leaving APIs standard and 3.6 Flash lowCache", () => {
  const m = data.conventions.geminiTokenMix!;
  assert.ok(m);
  assert.equal(m.cache + m.input + m.output, 1);
  const p = { workload: "gemini" } as Point;
  assert.equal(
    workloadLine(p, data.conventions, "zh"),
    "Gemini 负载：缓存读 94% / 输入 5.5% / 输出 0.5%",
  );
  assert.equal(
    workloadLine(p, data.conventions, "en"),
    "Gemini workload: 94% cache reads / 5.5% input / 0.5% output",
  );
  const ultraNeon = data.points.find((q) => q.id === "google_ai_ultra_20x_us::gemini-4-neon");
  assert.equal(ultraNeon?.workload, "gemini");
  assert.equal(ultraNeon?.monthly_yi, 239.95);
  assert.equal(ultraNeon?.confidence, "high");
  const legacy36 = data.points.find((q) => q.id === "google_ai_pro_us::gemini-3.6-flash");
  assert.equal(legacy36?.workload, "lowCache");
  const neonApi = data.points.find((q) => q.id === "google_ai_neon_api::gemini-4-neon");
  assert.equal(neonApi?.workload, "standard");
});
test("Gemini Helium workload line applies independent 90% cache mix", () => {
  const m = data.conventions.geminiHeliumTokenMix!;
  assert.ok(m);
  assert.equal(m.cache + m.input + m.output, 1);
  assert.equal(m.cache, 0.9);
  const p = { workload: "geminiHelium" } as Point;
  assert.equal(
    workloadLine(p, data.conventions, "zh"),
    "Gemini Helium 负载：缓存读 90% / 输入 9.5% / 输出 0.5%",
  );
  assert.equal(
    workloadLine(p, data.conventions, "en"),
    "Gemini Helium workload: 90% cache reads / 9.5% input / 0.5% output",
  );
  const ultraHelium = data.points.find((q) => q.id === "google_ai_ultra_5x_us::gemini-4-helium");
  assert.equal(ultraHelium?.workload, "geminiHelium");
  assert.equal(ultraHelium?.monthly_yi, 91.69);
  assert.equal(ultraHelium?.confidence, "medium");
  const proHelium = data.points.find((q) => q.id === "google_ai_pro_us::gemini-4-helium")!;
  assert.equal(proHelium.workload, "geminiHelium");
  assert.equal(proHelium.monthly_yi, 14.2);
  assert.deepEqual(proHelium.list_price, {
    cached: 0.075,
    input: 1.5,
    output: 7.5,
    currency: "USD",
  });
  const ultra20Helium = data.points.find((q) => q.id === "google_ai_ultra_20x_us::gemini-4-helium")!;
  assert.equal(ultra20Helium.workload, "geminiHelium");
  assert.equal(ultra20Helium.monthly_yi, 369.38);
  assert.equal(ultra20Helium.confidence, "medium");
  assert.ok(ultraHelium?.list_price);
  assert.ok(ultra20Helium.list_price);

  // At 90% cache (baseline), Helium allowance/price stay unchanged while custom blend reflects 90%.
  assert.equal(cacheScaleFactor(proHelium, data.conventions, 0.9), 1);
  const at90 = applyCacheRate(data, 0.9);
  const proAt90 = at90.data.points.find((q) => q.id === proHelium.id)!;
  assert.equal(proAt90.monthly_yi, proHelium.monthly_yi);
  assert.equal(proAt90.real_usd_per_mtok, proHelium.real_usd_per_mtok);
  assert.equal(proAt90.list_blended_usd_per_mtok, 0.2475);

  // At 80% cache (80/19.5/0.5), blended rate rises $0.2475 -> $0.39/MTok.
  const expectedFactor = 0.39 / 0.2475;
  const factor80 = cacheScaleFactor(proHelium, data.conventions, 0.8)!;
  assert.ok(Math.abs(factor80 - expectedFactor) < 1e-12);
  const at80 = applyCacheRate(data, 0.8);
  const proAt80 = at80.data.points.find((q) => q.id === proHelium.id)!;
  assert.ok(Math.abs(proAt80.monthly_yi! - proHelium.monthly_yi! / expectedFactor) < 1e-4);
  assert.ok(
    Math.abs(proAt80.real_usd_per_mtok - proHelium.real_usd_per_mtok * expectedFactor) < 1e-6,
  );
  assert.equal(proAt80.list_blended_usd_per_mtok, 0.39);
});
test("Monthly fee bands have exact non-overlapping boundaries and preserve all eligible allowances", () => {
  for (const [fee, expected] of [
    [0, "0-30"],
    [30, "0-30"],
    [30.01, "30-100"],
    [99.99, "30-100"],
    [100, "30-100"],
    [300, "100-300"],
    [300.01, undefined],
  ] as const) {
    assert.deepEqual(
      feeBands.filter((b) => matchesFeeBand(fee, b.id)).map((b) => b.id),
      expected ? [expected] : [],
    );
  }
  assert.equal(matchesFeeBand(null, "0-30"), false);
  const s = { ...defaultState(), view: "allowance" as const };
  const all = visiblePoints(data, s);
  const split = feeBands.flatMap((b) =>
    visiblePoints(data, { ...s, feeBand: b.id }),
  );
  assert.equal(new Set(split.map((p) => p.id)).size, split.length);
  assert.deepEqual(
    new Set(split.map((p) => p.id)),
    new Set(
      all
        .filter(
          (p) => p.price_usd !== null && p.price_usd >= 0 && p.price_usd <= 300,
        )
        .map((p) => p.id),
    ),
  );
  const filtered = { ...s, feeBand: "100-300" };
  assert.equal(restore(serialize(filtered), data).state.feeBand, "100-300");
  assert.equal(
    visiblePoints(data, { ...filtered, view: "price" }).length,
    data.points.length,
  );
});
const adopted = parse(
  readFileSync(new URL("../../data/adopted.csv", import.meta.url), "utf8"),
  { columns: true, skip_empty_lines: true, bom: true },
) as Record<string, string>[];
test("All source point values and stable IDs survive the adapter, including null API fees", () => {
  assert.equal(data.points.length, adopted.length);
  assert.equal(new Set(data.points.map((p) => p.id)).size, adopted.length);
  for (const a of adopted) {
    const p = data.points.find(
      (p) => p.id === `${a.plan_id}::${a.served_model}`,
    )!;
    assert.ok(p);
    assert.equal(p.real_usd_per_mtok, Number(a.real_usd_per_mtok));
    assert.equal(p.price_usd, a.price_usd === "" ? null : Number(a.price_usd));
    assert.equal(
      p.monthly_tokens,
      a.monthly_tokens === "" ? null : Number(a.monthly_tokens),
    );
  }
});
test("DeepSeek V4.1 Flash uses official USD off-peak and peak API prices", () => {
  const offPeak = data.points.find((p) => p.id === "deepseek_v41_flash_offpeak::deepseek-v4.1-flash")!;
  const peak = data.points.find((p) => p.id === "deepseek_v41_flash_peak::deepseek-v4.1-flash")!;
  // Standard mix 97/2.5/0.5 × list $0.006/$0.30/$1.20 = $0.01932 peak; off-peak is half.
  assert.equal(offPeak.real_usd_per_mtok, 0.00966);
  assert.equal(peak.real_usd_per_mtok, 0.01932);
});
test("Step Plan CN uses official Credit pools and CNY list prices", () => {
  const mini35 = data.points.find((p) => p.id === "stepfun_mini_cn::step-3.5-flash")!;
  const max37 = data.points.find((p) => p.id === "stepfun_max_cn::step-3.7-flash")!;
  const maxOld37 = data.points.find((p) => p.id === "stepfun_max_old_cn::step-3.7-flash")!;
  const plusStep5Off = data.points.find((p) => p.id === "stepfun_plus_cn_offpeak::step-5")!;
  const plusStep5Peak = data.points.find((p) => p.id === "stepfun_plus_cn_peak::step-5")!;
  // Low-cache mix 85/14.5/0.5 × ¥0.14/¥0.70/¥2.10 = ¥0.231/MTok against the ¥400 credit pool.
  assert.equal(mini35.monthly_yi, 17.316);
  // ¥49 ÷ 6.7787 = $7.2285 over 1,731.6 MTok, stored at full precision, shown short.
  assert.equal(mini35.real_usd_per_mtok, 0.0041744772);
  assert.equal(price(mini35.real_usd_per_mtok), "$0.00417");
  assert.equal(mini35.channel, "StepFun");
  assert.equal(max37.monthly_yi, 429.415);
  assert.equal(maxOld37.monthly_yi, 858.83);
  // Step 5 uses standard mix 97/2.5/0.5 × ¥0.70/¥7/¥20 = ¥0.954/MTok (peak = 2x burn).
  assert.equal(plusStep5Off.monthly_yi, 16.771);
  assert.equal(plusStep5Peak.monthly_yi, 8.386);
  assert.equal(accessLine(mini35), "StepFun");
});
test("Devin Pro SWE-2 is an unmetered $0 point that joins and leads a board frontier on a dedicated slot when scored", () => {
  const p = data.points.find((p) => p.id === "devin_pro::swe-2")!;
  assert.ok(p);
  assert.equal(p.real_usd_per_mtok, 0);
  assert.equal(p.unmetered, true);
  assert.equal(p.promo_until, null);
  assert.equal(p.monthly_yi, null);
  assert.equal(p.channel, "Devin");
  assert.equal(accessLine(p), "Devin");
  // SWE-2 has no official TB 4.1 score yet (its prior self-report was TB 4.0), so
  // verify the dedicated $0 frontier slot using a synthetic score mapping.
  const synthetic = {
    ...data,
    mappings: [
      ...data.mappings,
      {
        point_id: p.id,
        board: "terminal_bench_4",
        configuration_id: "synthetic:swe-2-tb41",
        variant: "Devin - SWE-2 [synthetic]",
        score: 27.3,
        score_is_estimated: null,
        score_is_self_reported: true,
        agent_harness: "Devin",
        reasoning_effort: null,
        service_mode: null,
        score_low: null,
        score_high: null,
        mean_cost_usd_per_task: null,
        median_cost_usd_per_task: null,
        source: "https://example.com/swe-2",
        mapping_kind: "agent_configuration_reference",
        mapping_confidence: "low",
        mapping_note: "Exact served-model reference only; product harness and quota-measurement effort are unverified. Not a benchmark measurement of this subscription or API channel. Vendor self-reported score, not an official leaderboard run.",
        quota_effort_matched: null,
      },
    ],
  };
  const rows = rowsFor(synthetic, { ...defaultState(), board: "terminal_bench_4" });
  const gs = groups(rows);
  const zero = gs.find((g) => g.price === 0)!;
  assert.ok(zero, "unmetered group is plotted");
  assert.ok(zero.plotPrice > 0 && zero.plotPrice < Math.min(...gs.filter((g) => g.price > 0).map((g) => g.price)));
  assert.equal(zero.rows[0].mapping?.score_is_self_reported, true);
  const front = pareto(gs);
  assert.equal(front[0].key, zero.key);
  assert.ok(front.every((g, i) => i === 0 || g.price > 0));
  // Allowance ranking has no token denominator for it; price ranking keeps it.
  assert.ok(!rowsFor(data, { ...defaultState(), view: "allowance" }).some((r) => r.point.id === p.id));
  assert.ok(rowsFor(data, { ...defaultState(), view: "price" }).some((r) => r.point.id === p.id));
});
test("DeepSWE keeps effort levels and vendor provenance through the adapter", () => {
  const state = { ...defaultState(), board: "deepswe_1_1", configuration: "all" as const };
  const rows = rowsFor(data, state);
  const astra = rows.filter((r) => r.point.id === "chatgpt_plus::gpt-6-astra");
  assert.equal(astra.length, 5);
  assert.equal(astra.reduce((best, r) => r.score! > best.score! ? r : best).mapping?.reasoning_effort, "xhigh");
  const low = rowsFor(data, { ...state, effort: ["low"] });
  assert.equal(low.filter((r) => r.point.id === "chatgpt_plus::gpt-6-astra").length, 1);
  const deepseek = rows.find((r) => r.point.id === "opencode_go::deepseek-v4.1-flash")!;
  assert.equal(deepseek.score, 74.2);
  assert.equal(deepseek.mapping?.score_is_self_reported, true);
  assert.equal(deepseek.mapping?.agent_harness, "mini-SWE");
});
test("FrontierCode 2.0 (AA) exposes Stirrup harness, effort levels, and newly scored models", () => {
  assert.ok("aa_frontiercode_2" in data.boards);
  assert.equal("frontiercode_2" in data.boards, false);
  assert.equal(metricLabel(data.boards.aa_frontiercode_2.metric, "zh"), "得分 %");

  const fcAll = rowsFor(data, { ...defaultState(), board: "aa_frontiercode_2", configuration: "all" });
  const fable = fcAll.filter((r) => r.point.id === "anthropic_fable52_api::claude-fable-5.2");
  assert.equal(fable.length, 5);
  const fableBest = fable.reduce((best, r) => (r.score! > best.score! ? r : best));
  assert.equal(fableBest.score, 49.1276);
  assert.equal(fableBest.mapping?.agent_harness, "Artificial Analysis (Stirrup)");
  assert.equal(fableBest.mapping?.reasoning_effort, "high");

  const aaRows = rowsFor(data, { ...defaultState(), board: "aa_frontiercode_2" });
  const m4 = aaRows.find((r) => r.point.model === "minimax-m4");
  const glm54 = aaRows.find((r) => r.point.model === "glm-5.4");
  assert.ok(m4 && m4.score === 32.9196);
  assert.equal(m4!.mapping?.agent_harness, "Artificial Analysis (Stirrup)");
  assert.ok(glm54 && glm54.score === 28.2369);

  const helium = aaRows.find((r) => r.point.model === "gemini-4-helium");
  assert.ok(helium && helium.score === 40.1617);
  assert.equal(helium!.mapping?.reasoning_effort, "xhigh");
  assert.equal(fcAll.find((r) => r.point.model === "qwen4-max")?.mapping?.reasoning_effort, "xhigh");
  assert.equal(fcAll.find((r) => r.point.model === "kimi-k3.1-pro")?.mapping?.reasoning_effort, "max");
  const nonReasoning = fcAll.filter((r) => r.mapping?.reasoning_effort === "non-reasoning");
  assert.deepEqual(
    [...new Set(nonReasoning.map((r) => r.point.model))].sort(),
    ["deepseek-v4-pro", "gpt-6-luna"],
  );

  const astra63 = aaRows.find((r) => r.point.id === "chatgpt_plus::gpt-6.3-astra");
  assert.ok(astra63 && astra63.score === 48.362);
  assert.equal(astra63!.point.monthly_yi, 6.31);
  assert.equal(astra63!.point.confidence, "high");
  const astra63Pro10 = data.points.find((p) => p.id === "chatgpt_pro_10x::gpt-6.3-astra")!;
  const astra63Pro20 = data.points.find((p) => p.id === "chatgpt_pro_20x::gpt-6.3-astra")!;
  assert.equal(astra63Pro10.monthly_yi, 63.13);
  assert.equal(astra63Pro10.confidence, "medium");
  assert.equal(astra63Pro20.monthly_yi, 126.27);
  assert.equal(astra63Pro20.confidence, "medium");
});
test("OpenCode Go DeepSeek V4.1 Flash uses the $100 per-model limit", () => {
  const p = data.points.find((p) => p.id === "opencode_go::deepseek-v4.1-flash")!;
  // $100 / ($0.003*0.97 + $0.15*0.025 + $0.60*0.005) = 10,351.97M tokens.
  assert.equal(p.monthly_yi, 103.52);
  assert.equal(p.real_usd_per_mtok, 0.00096599691);
});
test("OpenCode Go includes paid Kimi and MiniMax models at standard workload", () => {
  const kimi = data.points.find((p) => p.id === "opencode_go::kimi-k3.1-pro")!;
  const minimax = data.points.find((p) => p.id === "opencode_go::minimax-m3.1-flash")!;
  // $60 / ($0.20*0.97 + $2.0*0.025 + $10.0*0.005) = 204.08M -> 2.041 亿.
  assert.equal(kimi.monthly_yi, 2.041);
  assert.equal(minimax.monthly_yi, 9.39);
  assert.equal(kimi.real_usd_per_mtok, 0.04899559);
  assert.equal(minimax.real_usd_per_mtok, 0.010649627);
});
test("Command Code GOAT DeepSeek V4.1 Flash uses $80 credits capped by the $70 shared pool", () => {
  const p = data.points.find((p) => p.id === "command_code_goat::deepseek-v4.1-flash")!;
  // min($70 pool, $80 allowance) ÷ off-peak (97/2.5/0.5 × $0.003/$0.15/$0.60 = $0.00966/MTok).
  assert.equal(p.monthly_yi, 72.464);
  assert.equal(p.real_usd_per_mtok, 0.0013799956);
  assert.equal(price(p.real_usd_per_mtok), "$0.00138");
});
test("Default selection includes every adopted point, including unscored models", () => {
  const rows = rowsFor(data, defaultState());
  assert.equal(new Set(rows.map((r) => r.point.id)).size, data.points.length);
  assert.ok(rows.some((r) => r.score === null));
});
test("All boards preserve all references; optional summary takes only matching maximum", () => {
  for (const board of Object.keys(data.boards)) {
    const s = { ...defaultState(), board, configuration: "all" as const };
    const rows = rowsFor(data, s);
    assert.equal(
      rows.filter((r) => r.mapping).length,
      data.mappings.filter((m) => m.board === board).length,
    );
    const summary = rowsFor(data, { ...s, configuration: "summary" });
    assert.equal(summary.length, data.points.length);
    for (const r of summary) {
      const originals = rows.filter(
        (rr) => rr.point.id === r.point.id && rr.score !== null,
      );
      assert.equal(
        r.score,
        originals.length ? Math.max(...originals.map((rr) => rr.score!)) : null,
      );
    }
  }
});
test("Channels and model developers are separate, and filter dimensions intersect", () => {
  const s = {
    ...defaultState(),
    vendors: ["DeepSeek"],
    channels: ["OpenCode"],
    billing: ["subscription"],
  };
  const ps = visiblePoints(data, s);
  assert.ok(ps.length);
  assert.ok(
    ps.every((p) => p.vendor === "DeepSeek" && p.channel === "OpenCode"),
  );
  assert.equal(
    visiblePoints(data, { ...s, confidence: ["not-present"] }).length,
    0,
  );
});
test("Empty model selection stays empty; null selection means all; individual selection is exact", () => {
  assert.equal(rowsFor(data, { ...defaultState(), selected: [] }).length, 0);
  const id = data.points[0].id;
  assert.deepEqual(
    [
      ...new Set(
        rowsFor(data, { ...defaultState(), selected: [id] }).map(
          (r) => r.point.id,
        ),
      ),
    ],
    [id],
  );
});
test("Monthly allowance excludes APIs, preserves unscored subscriptions and does not duplicate configurations", () => {
  const rows = rowsFor(data, { ...defaultState(), view: "allowance" });
  assert.equal(
    rows.length,
    data.points.filter((p) => p.billing !== "metered" && p.monthly_yi !== null)
      .length,
  );
  assert.ok(rows.every((r) => r.point.billing !== "metered"));
  assert.equal(new Set(rows.map((r) => r.point.id)).size, rows.length);
});
test("Harness/effort/mode filters constrain scores without silently losing unscored plans", () => {
  const rows = rowsFor(data, {
    ...defaultState(),
    board: "terminal_bench_4",
    harness: ["Codex"],
    effort: ["xhigh"],
  });
  assert.equal(new Set(rows.map((r) => r.point.id)).size, data.points.length);
  assert.ok(rows.some((r) => r.mapping));
  assert.ok(
    rows
      .filter((r) => r.mapping)
      .every(
        (r) =>
          r.mapping!.agent_harness === "Codex" &&
          r.mapping!.reasoning_effort === "xhigh",
      ),
  );
});
const point = (id: string, price: number): Point => ({
  ...data.points[0],
  id,
  real_usd_per_mtok: price,
});
const row = (id: string, price: number, score: number | null): Row => ({
  key: id,
  point: point(id, price),
  score,
  mapping: null,
});
test("Strict dominance retains both identical plans and drops equal-price lower scores/equal-score dearer plans", () => {
  const rows = [
    row("a", 1, 10),
    row("b", 1, 10),
    row("c", 1, 9),
    row("d", 2, 10),
    row("e", 3, 12),
    row("f", 0.5, null),
  ];
  const gs = groups(rows);
  assert.equal(gs.length, 4);
  const front = pareto(gs);
  assert.deepEqual(
    front.flatMap((g) => g.rows.map((r) => r.key)),
    ["a", "b", "e"],
  );
});
test("All board frontiers agree with independent pairwise dominance", () => {
  for (const board of Object.keys(data.boards)) {
    const gs = groups(rowsFor(data, { ...defaultState(), board }));
    const expected = gs.filter(
      (g) =>
        !gs.some(
          (other) =>
            other.price <= g.price &&
            other.score >= g.score &&
            (other.price < g.price || other.score > g.score),
        ),
    );
    assert.deepEqual(
      pareto(gs)
        .map((g) => g.key)
        .sort(),
      expected.map((g) => g.key).sort(),
    );
  }
});
test("Frontier endpoints extend cheapest score right and highest score left on reversed log axis", () => {
  const f = pareto(groups([row("cheap", 1, 10), row("best", 3, 12)]));
  assert.deepEqual(frontierPath(f, 0.1, 10), {
    x: [0.1, 1, 3, 10],
    y: [10, 10, 12, 12],
  });
  assert.deepEqual(frontierPath([], 1, 2), { x: [], y: [] });
});
test("Share links round-trip language, board, exact empty selection and all view settings", () => {
  const s = {
    ...defaultState(),
    lang: "zh" as const,
    view: "allowance" as const,
    selected: [],
    board: "aa_coding_agent_index",
    channels: ["Cursor", "OpenAI"],
    labels: "none" as const,
    frontier: false,
    query: "Luna / 中文 mix",
    direction: "desc" as const,
  };
  const hash = serialize(s);
  assert.ok(!hash.includes("%7B"), "short params, not a JSON blob");
  const restored = restore(hash, data);
  assert.deepEqual(restored.state, s);
  assert.equal(restored.warning, false);
});
test("Compare slots round-trip through the hash, including a plan-only and an empty slot", () => {
  const p = data.points.find(
    (q) => q.billing !== "metered" && q.monthly_yi !== null,
  )!;
  const cmp = [p.id, PLAN_SLOT + planKey(p), ""];
  const s = {
    ...defaultState(),
    view: "allowance" as const,
    layout: "compare" as const,
    compare: cmp,
  };
  const restored = restore(serialize(s), data);
  assert.equal(restored.warning, false);
  assert.deepEqual(restored.state.compare, cmp);
  // An untouched added slot serializes as a lone cmp= and restores the same.
  const empty = restore(serialize({ ...s, compare: ["", "", ""] }), data);
  assert.equal(empty.warning, false);
  assert.deepEqual(empty.state.compare, ["", "", ""]);
});
test("Default state serializes to a minimal hash and selection states stay distinct", () => {
  assert.equal(serialize(defaultState()), "#lang=en");
  const ids = [data.points[0].id, data.points[1].id];
  assert.deepEqual(
    restore(serialize({ ...defaultState(), selected: ids }), data).state
      .selected,
    ids,
  );
  assert.deepEqual(
    restore(serialize({ ...defaultState(), selected: [] }), data).state
      .selected,
    [],
  );
  assert.equal(
    restore(serialize({ ...defaultState(), frontier: false }), data).state
      .frontier,
    false,
  );
  assert.equal(
    restore(serialize(defaultState()), data).state.selected,
    null,
  );
});
test("Legacy #s=<json> share links still restore with the same validation", () => {
  const legacy =
    "#s=" +
    encodeURIComponent(
      JSON.stringify({ v: 1, view: "price", channels: ["Cursor"] }),
    );
  const restored = restore(legacy, data);
  assert.equal(restored.warning, false);
  assert.equal(restored.state.view, "price");
  assert.deepEqual(restored.state.channels, ["Cursor"]);
});
test("Share links using the old xAI name map to SpaceXAI without a warning", () => {
  const restored = restore("#channels=xAI&vendors=xAI", data);
  assert.equal(restored.warning, false);
  assert.deepEqual(restored.state.channels, ["SpaceXAI"]);
  assert.deepEqual(restored.state.vendors, ["SpaceXAI"]);
  const legacy =
    "#s=" + encodeURIComponent(JSON.stringify({ v: 1, channels: ["xAI"] }));
  const restoredLegacy = restore(legacy, data);
  assert.equal(restoredLegacy.warning, false);
  assert.deepEqual(restoredLegacy.state.channels, ["SpaceXAI"]);
});
test("The full-table view round-trips and keeps the chart's per-configuration rows", () => {
  const restored = restore("#lang=en&view=table", data);
  assert.equal(restored.warning, false);
  assert.equal(restored.state.view, "table");
  assert.equal(serialize(restored.state), "#lang=en&view=table");
  const all = { ...defaultState(), configuration: "all" as const };
  assert.deepEqual(
    rowsFor(data, { ...all, view: "table" }).map((r) => r.key),
    rowsFor(data, all).map((r) => r.key),
  );
});
test("Unknown enum values in a short link warn and fall back to defaults", () => {
  const restored = restore("#lang=zh&view=nope", data);
  assert.equal(restored.warning, true);
  assert.equal(restored.state.view, "pareto");
  assert.equal(restored.state.lang, "zh");
  assert.equal(restore("#board=__proto__", data).warning, true);
  assert.equal(restore("#board=__proto__", data).state.board, "aa_intelligence_index");
});
test("Invalid saved values are ignored with notice; explicit language overrides local preference", () => {
  const s = {
    ...defaultState(),
    selected: [data.points[0].id, "removed-id"],
    channels: ["removed-channel"],
    board: "__proto__",
  };
  const result = restore(serialize(s), data, "zh");
  assert.equal(result.warning, true);
  assert.equal(result.state.lang, "en");
  assert.equal(result.state.board, "aa_intelligence_index");
  assert.deepEqual(result.state.selected, [data.points[0].id]);
  assert.deepEqual(result.state.channels, []);
  assert.equal(restore("#s=%notjson", data).warning, true);
  assert.equal(restore("", data, "zh").state.lang, "zh");
});
test("Table search, numeric ordering and CSV reflect the entire selected table rather than a page", () => {
  const s = {
    ...defaultState(),
    query: "Luna",
    sort: "allowance",
    direction: "desc" as const,
  };
  const rs = tableRows(rowsFor(data, s), s);
  assert.ok(rs.length);
  assert.ok(rs.every((r) => r.point.label.includes("Luna")));
  assert.ok(rs[0].point.monthly_yi! >= rs.at(-1)!.point.monthly_yi!);
  const exported = parse(csv(rs, "en"), { bom: true, columns: true }) as Record<
    string,
    string
  >[];
  assert.equal(exported.length, rs.length);
  assert.equal(
    Number(exported[0]["Real price USD/MTok"]),
    rs[0].point.real_usd_per_mtok,
  );
});
test("Third-party access lines put the reseller before the model manufacturer", () => {
  const muse = data.points.find(
    (p) => p.vendor === "Muse" && p.channel === "OpenCode",
  )!;
  const glm = data.points.find(
    (p) => p.vendor === "Zhipu" && p.channel === "Zhipu",
  )!;
  assert.equal(manufacturer("Muse"), "Meta");
  assert.equal(isThirdParty(muse), true);
  assert.equal(accessLine(muse), "OpenCode | Meta");
  assert.equal(isThirdParty(glm), false);
  assert.equal(accessLine(glm), "Zhipu");
  const step = data.points.find(
    (p) => p.vendor === "StepFun" && p.channel === "Command Code",
  )!;
  assert.equal(step.model_display.includes("Step"), true);
  assert.equal(accessLine(step), "Command Code | StepFun");
});
test("Language conversion only changes display units and labels", () => {
  const p = { ...data.points[0], monthly_yi: 77.37 };
  assert.equal(allowance(p, "en"), "7.737 B");
  assert.equal(allowance(p, "zh"), "77.37 亿");
  assert.equal(
    displayPlan("GLM (老客 ¥149) 闲时", "en"),
    "GLM (v2 ¥149) Off-peak",
  );
  // Every archived reasoning-effort level has a Chinese label.
  for (const e of new Set(data.configurations.map((c) => c.reasoning_effort)))
    if (e !== null) assert.notEqual(effortLabel(e, "zh"), e, `${e} is translated`);
  assert.equal(effortLabel("xhigh", "zh"), "超高");
  assert.equal(effortLabel("persistent", "zh"), "持久");
  assert.equal(effortLabel("persistent", "en"), "Persistent");
  assert.equal(effortLabel("max", "en"), "Max");
  assert.equal(effortLabel(null, "zh"), null);
});
test("Chart names never overlap each other and leave the plot rather than collide", () => {
  const box = { left: 60, top: 20, right: 660, bottom: 420, width: 600, height: 400 };
  const group = (id: string, name: string): Group => {
    const r = row(id, 0.01, 1500);
    r.point = { ...r.point, model_display: name };
    return { key: id, price: 0.01, plotPrice: 0.01, score: 1500, rows: [r] };
  };
  const place = (
    spots: { x: number; y: number }[],
    names: string[],
    area = box,
  ) => {
    const gs = names.map((n, i) => group(`g${i}`, n));
    const markers = gs.map((g, i) => ({
      key: g.key,
      x: spots[i].x,
      y: spots[i].y,
      r: FRONTIER_RADIUS,
    }));
    const anchors = new Map(markers.map((m) => [m.key, m]));
    const placements = placeTextLabels(gs, anchors, markers, area, false);
    const rects = placements.map((p) => {
      const m = anchors.get(p.key)!;
      return placementRect(p, m.x, m.y);
    });
    return { placements, rects, markers };
  };
  const names = [
    "Claude Opus 5",
    "GPT 5.6 Luna",
    "GLM 5.3 Flash",
    "DeepSeek V4 Flash",
    "Kimi K3",
    "月之暗面 K2.7 标准",
  ];
  const spread = names.map((_, i) => ({ x: 120 + i * 95, y: 80 + (i % 3) * 90 }));
  const wide = place(spread, names);
  assert.equal(wide.placements.length, names.length);
  wide.rects.forEach((a, i) => {
    assert.ok(a.left >= box.left && a.right <= box.right, `${i} inside x`);
    assert.ok(a.top >= box.top && a.bottom <= box.bottom, `${i} inside y`);
    wide.rects.slice(i + 1).forEach((b) => {
      const overlap =
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      assert.ok(!overlap, "names must not overlap");
    });
    // The name stays beside its own marker instead of floating away.
    const m = wide.markers[i];
    assert.ok(
      Math.hypot(
        Math.min(Math.abs(a.left - m.x), Math.abs(a.right - m.x)),
        Math.min(Math.abs(a.top - m.y), Math.abs(a.bottom - m.y)),
      ) <= FRONTIER_RADIUS + 60,
    );
  });
  // With no room left, names are dropped instead of stacked on each other.
  const tight = { left: 0, top: 0, right: 220, bottom: 90, width: 220, height: 90 };
  const crowded = place(
    names.map((_, i) => ({ x: 100 + (i % 2) * 10, y: 40 + i * 6 })),
    names,
    tight,
  );
  assert.ok(crowded.placements.length < names.length);
  crowded.rects.forEach((a, i) =>
    crowded.rects.slice(i + 1).forEach((b) => {
      const overlap =
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      assert.ok(!overlap, "crowded names must not overlap");
    }),
  );
});
test("Labels yield to ordinary points when every candidate slot is occupied", () => {
  const r = row("blocked", 0.01, 1500);
  r.point = { ...r.point, model_display: "Claude Opus 5" };
  const g: Group = { key: r.key, price: 0.01, plotPrice: 0.01, score: 1500, rows: [r] };
  const anchor = { key: g.key, x: 120, y: 100, r: FRONTIER_RADIUS };
  const dots = [];
  for (let x = 6; x < 240; x += 12)
    for (let y = 6; y < 200; y += 12)
      dots.push({ key: `dot-${x}-${y}`, x, y, r: 6 });
  assert.deepEqual(placeTextLabels([g], new Map([[g.key, anchor]]), dots,
    { left: 0, top: 0, right: 240, bottom: 200, width: 240, height: 200 }, false), []);
});
test("Third-party labels reserve room for the maker mini-logo", () => {
  const box = { left: 0, top: 0, right: 400, bottom: 240, width: 400, height: 240 };
  const make = (channel: string, vendor: string, name: string): Group => {
    const r = row(`${channel}-${vendor}-${name}`, 0.01, 1500);
    r.point = { ...r.point, channel, vendor, model_display: name };
    return { key: r.key, price: 0.01, plotPrice: 0.01, score: 1500, rows: [r] };
  };
  const place = (g: Group) => {
    const anchor = { key: g.key, x: 200, y: 120, r: FRONTIER_RADIUS };
    return placeTextLabels([g], new Map([[g.key, anchor]]), [anchor], box, false)[0];
  };
  const first = place(make("Zhipu", "Zhipu", "GLM 5.3 Flash"));
  const third = place(make("Factory", "Zhipu", "GLM 5.3 Flash"));
  assert.equal(first.maker, null);
  assert.equal(third.maker, "Zhipu");
  // Desktop label: 12px logo + 4px gap on top of the first-party width.
  assert.equal(third.width, first.width + 16);
  // The same long name truncates earlier once logo room is reserved.
  const long = "GLM 5.3 Flash Ultra Max Pro Turbo Extended Edition";
  assert.ok(fitLabel(long, false, true).length < fitLabel(long, false).length);
});
test("Chart search AND-matches plan, channel and model fields and dedupes points", () => {
  const gs = groups(
    rowsFor(data, { ...defaultState(), board: "arena_code", configuration: "all" }),
  );
  // Multi-token AND is order-independent: the plan tier and vendor must both hit.
  const forward = searchMatches(gs, "kimi 199", "en");
  const backward = searchMatches(gs, "199 kimi", "en");
  const expectedKimi199 = [
    ...new Set(
      gs
        .flatMap((g) => g.rows)
        .filter((r) => r.point.channel === "Kimi" && r.point.plan.includes("199"))
        .map((r) => r.point.id),
    ),
  ].sort();
  assert.ok(expectedKimi199.includes("kimi_allegretto_cn::kimi-k3"));
  assert.ok(expectedKimi199.includes("kimi_pro_cn::kimi-k3"));
  assert.deepEqual(forward.map((r) => r.point.id).sort(), expectedKimi199);
  assert.deepEqual(
    backward.map((r) => r.point.id).sort(),
    forward.map((r) => r.point.id).sort(),
  );
  // Cross-field hits: localized plan name, channel and model slug.
  const allegretto = searchMatches(gs, "Allegretto", "en");
  assert.ok(allegretto.length);
  assert.ok(allegretto.every((r) => r.point.plan_en === "Kimi Allegretto"));
  const opencode = searchMatches(gs, "OpenCode", "en");
  assert.ok(opencode.length);
  assert.ok(opencode.every((r) => r.point.channel === "OpenCode"));
  const deepseek = searchMatches(gs, "deepseek", "en");
  assert.ok(deepseek.length);
  assert.ok(deepseek.every((r) => r.point.id.includes("deepseek")));
  // One row per point id even when a point maps to several configurations.
  const broad = searchMatches(gs, "glm", "en");
  assert.equal(new Set(broad.map((r) => r.point.id)).size, broad.length);
});
test("Chart search lock overrides the live match set and reports a missing lock", () => {
  const gs = groups(
    rowsFor(data, { ...defaultState(), board: "arena_code", configuration: "all" }),
  );
  const lockId = "kimi_allegretto_cn::kimi-k3";
  // A point id can map to several configurations, hence several groups.
  const expectedKeys = new Set(
    gs
      .filter((g) => g.rows.some((r) => r.point.id === lockId))
      .map((g) => g.key),
  );
  const locked = searchHits(gs, "opencode", { kind: "point", value: lockId }, "en");
  assert.deepEqual(locked.keys, expectedKeys);
  assert.equal(locked.total, 1);
  assert.equal(locked.locked?.kind, "point");
  assert.equal(locked.locked?.points, 1);
  assert.equal(locked.lockMissing, false);
  const missing = searchHits(gs, "", { kind: "point", value: "not-a-point" }, "en");
  assert.equal(missing.lockMissing, true);
  assert.equal(missing.keys.size, 0);
  assert.equal(missing.total, 0);
  assert.equal(missing.locked, null);
  // A loose query marks at most SEARCH_MARK_CAP groups but still counts all.
  const broad = searchHits(gs, "5", null, "en");
  assert.ok(broad.total > SEARCH_MARK_CAP);
  assert.ok(broad.keys.size <= SEARCH_MARK_CAP);
  const idle = searchHits(gs, "", null, "en");
  assert.equal(idle.keys.size, 0);
  assert.equal(idle.total, 0);
});
test("Chart search model and plan locks cover every matching group uncapped", () => {
  const gs = groups(
    rowsFor(data, { ...defaultState(), board: "arena_code", configuration: "all" }),
  );
  const modelIds = new Set(
    gs
      .flatMap((g) => g.rows)
      .filter((r) => r.point.model === "glm-5.3")
      .map((r) => r.point.id),
  );
  const modelHit = searchHits(gs, "zzz", { kind: "model", value: "glm-5.3" }, "en");
  assert.deepEqual(
    modelHit.keys,
    new Set(
      gs
        .filter((g) => g.rows.some((r) => r.point.model === "glm-5.3"))
        .map((g) => g.key),
    ),
  );
  assert.equal(modelHit.total, modelIds.size);
  assert.ok(modelHit.total > SEARCH_MARK_CAP);
  assert.equal(modelHit.locked?.kind, "model");
  assert.equal(modelHit.locked?.points, modelIds.size);
  assert.equal(modelHit.locked?.label, "GLM 5.3");
  assert.equal(modelHit.lockMissing, false);
  const planIds = new Set(
    gs
      .flatMap((g) => g.rows)
      .filter((r) => r.point.plan_id === "command_code_goat")
      .map((r) => r.point.id),
  );
  const planHit = searchHits(
    gs,
    "",
    { kind: "plan", value: "command_code_goat" },
    "en",
  );
  assert.deepEqual(
    planHit.keys,
    new Set(
      gs
        .filter((g) => g.rows.some((r) => r.point.plan_id === "command_code_goat"))
        .map((g) => g.key),
    ),
  );
  assert.equal(planHit.total, planIds.size);
  assert.ok(planHit.total > SEARCH_MARK_CAP);
  assert.equal(planHit.locked?.kind, "plan");
  assert.equal(planHit.locked?.points, planIds.size);
  assert.equal(planHit.locked?.label, displayPlan("Command Code GOAT", "en"));
  const gone = searchHits(gs, "", { kind: "model", value: "not-a-model" }, "en");
  assert.equal(gone.lockMissing, true);
  assert.equal(gone.locked, null);
});
test("Chart search candidates match each kind against its own scope", () => {
  const gs = groups(
    rowsFor(data, { ...defaultState(), board: "arena_code", configuration: "all" }),
  );
  // "cursor" is a channel: it must list Cursor plans but never the Grok model,
  // whose model-level lock would mark Grok points on other channels too.
  const cursor = searchCandidates(gs, "cursor", "en");
  assert.ok(cursor.plans.length);
  assert.ok(cursor.plans.every((c) => c.row.point.channel === "Cursor"));
  assert.equal(cursor.models.length, 0);
  assert.ok(searchCandidates(gs, "claude", "en").models.length);
  assert.ok(searchCandidates(gs, "anthropic", "en").models.length);
  const c = searchCandidates(gs, "kimi 199", "en");
  assert.deepEqual(
    c.points.map((r) => r.point.id),
    searchMatches(gs, "kimi 199", "en").map((r) => r.point.id),
  );
});
test("Model family labels strip only the plan-generation tag", () => {
  const k3 = data.points.find((p) => p.model_display === "Kimi K3 (v1)")!;
  assert.equal(k3.plan_gen, "v1");
  assert.equal(modelFamilyLabel(k3), "Kimi K3");
  const untagged = data.points.find((p) => !p.plan_gen)!;
  assert.equal(modelFamilyLabel(untagged), untagged.model_display);
  // A tag that does not match the display suffix is never stripped.
  assert.equal(
    modelFamilyLabel({ ...k3, plan_gen: "v9" }),
    "Kimi K3 (v1)",
  );
});
test("Model lock labels and coverage are generation-independent", () => {
  const gs = groups(
    rowsFor(data, { ...defaultState(), board: "arena_code", configuration: "all" }),
  );
  const candidate = searchCandidates(gs, "glm 5.3", "en").models.find(
    (c) => c.value === "glm-5.3",
  )!;
  const hits = searchHits(gs, "", { kind: "model", value: "glm-5.3" }, "en");
  assert.ok(!candidate.label.includes("(v"));
  assert.equal(candidate.label, hits.locked!.label);
  // A generation-bearing query narrows the matched rows, but the lock still
  // covers the whole family — the candidate's numbers must promise that.
  const genQuery = "glm 5.3 v3";
  const scoped = searchCandidates(gs, genQuery, "en").models.find(
    (c) => c.value === "glm-5.3",
  )!;
  assert.equal(scoped.points, hits.total);
  const matchedRows = gs
    .flatMap((g) => g.rows)
    .filter((r) => r.point.model === "glm-5.3" && r.point.plan_gen === "v3");
  assert.ok(matchedRows.length);
  assert.ok(scoped.points > matchedRows.length);
});
test("Point-level candidates and locks keep the generation tag", () => {
  const gs = groups(
    rowsFor(data, { ...defaultState(), board: "arena_code", configuration: "all" }),
  );
  const pointHits = searchHits(
    gs,
    "",
    { kind: "point", value: "kimi_allegretto_cn::kimi-k3" },
    "en",
  );
  assert.match(pointHits.locked!.label, /\(v\d\)/);
  const tagged = searchCandidates(gs, "allegretto k3", "en").points.find(
    (r) => r.point.id === "kimi_allegretto_cn::kimi-k3",
  )!;
  assert.match(tagged.point.model_display, /\(v\d\)/);
});
test("Share links round-trip the chart search query and lock", () => {
  const locks: Lock[] = [
    { kind: "point", value: data.points[0].id },
    { kind: "model", value: "glm-5.3" },
    { kind: "plan", value: "command_code_goat" },
  ];
  for (const lock of locks) {
    const s = { ...defaultState(), find: "kimi 199", lock };
    const restored = restore(serialize(s), data);
    assert.equal(restored.state.find, "kimi 199");
    assert.deepEqual(restored.state.lock, lock);
    assert.equal(restored.warning, false);
  }
  for (const hash of [
    "#find=x&lock=not-a-point",
    "#lock=bogus:x",
    "#lock=model:not-a-model",
  ]) {
    const bad = restore(hash, data);
    assert.equal(bad.state.lock, null);
    assert.equal(bad.warning, true);
  }
});
test("Forced search labels keep their least-bad slot when every slot is blocked", () => {
  const r = row("blocked", 0.01, 1500);
  r.point = { ...r.point, model_display: "Claude Opus 5" };
  const g: Group = {
    key: r.key,
    price: 0.01,
    plotPrice: 0.01,
    score: 1500,
    rows: [r],
  };
  const anchor = { key: g.key, x: 120, y: 100, r: FRONTIER_RADIUS };
  const dots = [];
  for (let x = 6; x < 240; x += 12)
    for (let y = 6; y < 200; y += 12)
      dots.push({ key: `dot-${x}-${y}`, x, y, r: 6 });
  const box = { left: 0, top: 0, right: 240, bottom: 200, width: 240, height: 200 };
  assert.deepEqual(
    placeTextLabels([g], new Map([[g.key, anchor]]), dots, box, false),
    [],
  );
  const forced = placeTextLabels(
    [g],
    new Map([[g.key, anchor]]),
    dots,
    box,
    false,
    "en",
    new Set([g.key]),
  );
  assert.equal(forced.length, 1);
});
test("CSV escapes formula-like text and embedded quotes without changing numeric source values", () => {
  const r = row("csv", 0.002, 20);
  r.point = { ...r.point, model_display: '=BAD("x")' };
  const parsed = parse(csv([r], "en"), { bom: true, columns: true }) as Record<
    string,
    string
  >[];
  assert.equal(parsed[0].Model, '\'=BAD("x")');
  assert.equal(parsed[0]["Real price USD/MTok"], "0.002");
});
test("colorAlpha renders a channel colour at the requested alpha", () => {
  const p = { ...data.points[0], channel: "SpaceXAI" };
  assert.equal(color(p), "#9333EA");
  assert.equal(colorAlpha(p, 0.3), "rgba(147, 51, 234, 0.3)");
  assert.equal(colorAlpha(p, 0.45), "rgba(147, 51, 234, 0.45)");
  // Unknown channels fall back to color()'s default hex without crashing.
  assert.equal(
    colorAlpha({ ...data.points[0], channel: "NoSuchChannel" }, 0.3),
    "rgba(138, 148, 166, 0.3)",
  );
});
test("Chart scale maps the reversed log price axis and round-trips pan, zoom and box zoom", () => {
  const box = makeBox(900, 500, { l: 60, r: 20, t: 20, b: 60 });
  const gs = groups([row("cheap", 0.001, 20), row("dear", 1, 60)]);
  const v = homeView(gs);
  const cheap = toPixel(v, box, 0.001, 20);
  const dear = toPixel(v, box, 1, 60);
  assert.ok(cheap.x > dear.x, "cheaper sits further right");
  assert.ok(dear.y < cheap.y, "higher scores sit higher");
  for (const p of [cheap, dear]) {
    assert.ok(p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom);
  }
  // Zoom keeps the data under the cursor fixed and is reversible.
  const z = zoomAt(v, box, cheap.x, cheap.y, 0.5);
  const still = toPixel(z, box, 0.001, 20);
  assert.ok(Math.abs(still.x - cheap.x) < 1e-6 && Math.abs(still.y - cheap.y) < 1e-6);
  const back = zoomAt(z, box, cheap.x, cheap.y, 2);
  for (const k of ["xl", "xr", "yb", "yt"] as const) assert.ok(Math.abs(back[k] - v[k]) < 1e-9);
  // Panning moves the data with the pointer.
  const moved = toPixel(panBy(v, box, 40, -25), box, 1, 60);
  assert.ok(Math.abs(moved.x - dear.x - 40) < 1e-6 && Math.abs(moved.y - dear.y + 25) < 1e-6);
  // Box zoom frames exactly the dragged rectangle.
  const framed = boxToView(v, box, dear.x, dear.y, cheap.x, cheap.y);
  const a = toPixel(framed, box, 1, 60);
  const b = toPixel(framed, box, 0.001, 20);
  assert.ok(Math.abs(a.x - box.left) < 1e-6 && Math.abs(a.y - box.top) < 1e-6);
  assert.ok(Math.abs(b.x - box.right) < 1e-6 && Math.abs(b.y - box.bottom) < 1e-6);
});
test("Price ticks use plain decimals, stay in view, keep their spacing and skip the $0 slot", () => {
  assert.equal(formatTickPrice(0.0005), "$0.0005");
  assert.equal(formatTickPrice(0.02), "$0.02");
  assert.equal(formatTickPrice(2), "$2");
  assert.equal(formatTickPrice(1000), "$1,000");
  const box = makeBox(1000, 500, { l: 60, r: 20, t: 20, b: 60 });
  const v = { xl: 0.5, xr: -3.5, yb: 0, yt: 100 };
  const ticks = priceTicks(v, box, 60);
  assert.ok(ticks.length >= 4);
  ticks.forEach((t, i) => {
    assert.ok(t.pos >= box.left - 1e-6 && t.pos <= box.right + 1e-6);
    if (i) assert.ok(t.pos - ticks[i - 1].pos >= 60 - 1e-6, "ticks keep their minimum gap");
  });
  assert.ok(!ticks.some((t) => t.label.includes("e")), "no exponent notation");
  // Nothing cheaper than the fence of the unmetered slot gets a tick.
  const fenced = priceTicks(v, box, 60, Math.log10(0.001));
  assert.ok(fenced.every((t) => Number(t.label.replace(/[$,]/g, "")) >= 0.001));
  // A narrow mobile plot thins whole decades rather than overlapping labels.
  const narrow = priceTicks({ xl: 1, xr: -5, yb: 0, yt: 1 }, makeBox(320, 300, { l: 40, r: 10, t: 10, b: 40 }), 54);
  narrow.forEach((t, i) => i && assert.ok(t.pos - narrow[i - 1].pos >= 54 - 1e-6));
  const y = scoreTicks({ xl: 1, xr: 0, yb: 1403, yt: 1517 }, box, "en");
  assert.ok(y.length >= 3 && y.every((t) => /^1,[45]\d\d$/.test(t.label)));
});
test("Score ticks stay unique and exact at every zoom depth, with decimals derived from the step", () => {
  const box = makeBox(800, 560, { l: 60, r: 20, t: 20, b: 60 }); // plot height 480
  for (const span of [40, 15, 1, 0.1, 0.01, 0.001, 1e-5]) {
    const v = { xl: 1, xr: 0, yb: 40, yt: 40 + span };
    const ticks = scoreTicks(v, box, "en");
    const step = niceStep(span, Math.max(2, Math.round(box.height / 64)));
    const k0 = Math.ceil(v.yb / step);
    const labels = ticks.map((t) => t.label);
    assert.equal(
      new Set(labels).size,
      labels.length,
      `span ${span} produced duplicate labels: ${labels}`,
    );
    ticks.forEach((t, i) => {
      const trueValue = (k0 + i) * step;
      const parsed = Number(t.label.replace(/,/g, ""));
      assert.ok(
        Math.abs(parsed - trueValue) <= 1e-9 * Math.max(1, Math.abs(trueValue)),
        `span ${span} tick ${i}: label ${t.label} vs true ${trueValue}`,
      );
    });
  }
  // span 20 / count 8 → raw 2.5 → step 2.5: ticks 40, 42.5, 45, … must keep
  // the half digit rather than rounding to "43".
  const half = scoreTicks({ xl: 1, xr: 0, yb: 40, yt: 60 }, box, "en");
  assert.ok(half.some((t) => t.label === "42.5"));
});
test("Hit testing prefers the nearest target relative to its size", () => {
  const items = [
    { key: "badge", x: 100, y: 100, r: 17 },
    { key: "dot", x: 108, y: 100, r: 9 },
  ];
  assert.equal(hitTest(items, 104, 100)?.key, "badge");
  assert.equal(hitTest(items, 110, 100)?.key, "dot");
  assert.equal(hitTest(items, 200, 200), null);
});
test("Channel palette is shared with the Python charts and keeps pale colours legible", () => {
  const config = JSON.parse(readConfig(new URL("../../config/channel-colors.json", import.meta.url), "utf8"));
  assert.deepEqual(channelColors, config.colors);
  assert.equal(channelColors.StepFun, "#00F4E5", "CONVENTIONS pins StepFun");
  for (const channel of new Set(data.points.map((p) => p.channel)))
    assert.ok(channelColors[channel], `${channel} has a colour`);
  for (const hex of Object.values(channelColors)) {
    const light = dotColors(hex, false);
    // Every dot outline is darker than its fill on white.
    assert.ok(luminance(light.stroke) < luminance(light.fill) || luminance(hex) < 0.05);
    // No dot disappears into the dark surface.
    assert.ok(luminance(dotColors(hex, true).fill) > 0.02);
  }
});
test("Real prices keep full precision for ordering; summaries stay short, details show the exact value", () => {
  // Every stored price reproduces fee ÷ tokens to 8 significant digits.
  for (const p of data.points)
    if (p.billing === "subscription" && p.monthly_tokens && p.price_usd && p.real_usd_per_mtok > 0) {
      const exact = (p.price_usd / p.monthly_tokens) * 1e6;
      assert.ok(Math.abs(exact - p.real_usd_per_mtok) / exact < 0.003, `${p.id} reproduces fee ÷ tokens`);
    }
  // Short display: at most 5 decimals / 4 significant digits; exact: 6 significant digits.
  assert.equal(price(0.000595501), "$0.0006");
  assert.equal(price(0.11574074), "$0.1157");
  assert.equal(price(103.117), "$103.1");
  assert.equal(priceExact(0.000595501), "$0.000595501");
  assert.equal(priceExact(0), "≈$0");
  // Two prices that look identical when shortened still sort by their true values.
  const s = { ...defaultState(), view: "price" as const, sort: "price", direction: "asc" as const };
  const ordered = tableRows(rowsFor(data, s), s).map((r) => r.point.real_usd_per_mtok);
  ordered.forEach((v, i) => i && assert.ok(v >= ordered[i - 1], "ascending by exact price"));
  // Since the $100 Pro tier moved to 10x Plus (2026-10-30), its per-token price
  // matches the 20x tier's ($0.0014/MTok) instead of Plus's ($0.0028/MTok).
  const pro10 = data.points.find((p) => p.id === "chatgpt_pro_10x::gpt-5.6-luna")!;
  const pro20 = data.points.find((p) => p.id === "chatgpt_pro_20x::gpt-5.6-luna")!;
  assert.equal(price(pro10.real_usd_per_mtok), price(pro20.real_usd_per_mtok));
  assert.notEqual(pro10.real_usd_per_mtok, pro20.real_usd_per_mtok);
});
test("Ranking bars sit on a fixed decade-aligned log axis, independent of filters", () => {
  for (const view of ["allowance", "price"] as const) {
    const axis = barAxis(data, view);
    const lo = Math.log10(axis.low),
      hi = Math.log10(axis.high);
    assert.ok(Number.isInteger(Math.round(lo * 1e9) / 1e9) && Number.isInteger(Math.round(hi * 1e9) / 1e9));
    assert.ok(hi > lo);
    const s = { ...defaultState(), view };
    for (const r of rowsFor(data, s)) {
      const v = view === "allowance" ? r.point.monthly_yi! : r.point.real_usd_per_mtok;
      if (v > 0) assert.ok(v >= axis.low && v <= axis.high, r.point.id);
    }
  }
  const axis = { low: 0.1, high: 10000 };
  assert.equal(barWidth(0.1, axis), 0);
  assert.equal(barWidth(10000, axis), 100);
  assert.ok(Math.abs(barWidth(10, axis) - 40) < 1e-9);
  assert.equal(barWidth(0, axis), 0);
  // Equal ratios give equal gaps: 10x apart is always one decade (20% here).
  assert.ok(Math.abs(barWidth(51.63, axis) - barWidth(5.163, axis) - 20) < 1e-9);
});
test("Data date line renders the sample/official/derived kinds and stays empty without a date", () => {
  const p = data.points[0];
  assert.equal(
    dataDateLine({ ...p, data_date: "2026-09-27~2026-09-28", data_date_kind: "sample" }, "zh"),
    "2026-09-27 ~ 2026-09-28 · 实测采样",
  );
  assert.equal(
    dataDateLine({ ...p, data_date: "2026-09-27~2026-09-28", data_date_kind: "sample" }, "en"),
    "2026-09-27 – 2026-09-28 · sampled",
  );
  assert.equal(
    dataDateLine({ ...p, data_date: "2026-09-05", data_date_kind: "official" }, "zh"),
    "2026-09-05 · 官方来源日期",
  );
  assert.equal(
    dataDateLine({ ...p, data_date: "2026-09-05", data_date_kind: "official" }, "en"),
    "2026-09-05 · official source date",
  );
  const derived = {
    ...p,
    data_date: "2026-07-30",
    data_date_kind: "derived",
    data_date_from: "ChatGPT Plus · gpt-5.6-sol",
  };
  assert.equal(
    dataDateLine(derived, "zh"),
    "2026-07-30 · 派生，沿用 ChatGPT Plus · gpt-5.6-sol 的数据日期",
  );
  assert.equal(
    dataDateLine(derived, "en"),
    "2026-07-30 · derived; uses the data date of ChatGPT Plus · gpt-5.6-sol",
  );
  assert.equal(dataDateLine({ ...p, data_date: null }, "zh"), "");
  assert.equal(dataDateLine({ ...p, data_date: null }, "en"), "");
});
test("Every published point carries a data date of a known kind", () => {
  const kinds = new Set(["sample", "official", "derived"]);
  const re = /^\d{4}-\d{2}(-\d{2})?(~\d{4}-\d{2}(-\d{2})?)?$/;
  for (const p of data.points) {
    assert.ok(p.data_date && re.test(p.data_date), p.id);
    assert.ok(p.data_date_kind && kinds.has(p.data_date_kind), p.id);
    assert.equal(p.data_date_kind === "derived", Boolean(p.data_date_from), p.id);
    assert.ok(dataDateLine(p, "zh") !== "" && dataDateLine(p, "en") !== "", p.id);
  }
});
const i18n = JSON.parse(
  readFileSync(new URL("../../data/i18n/adopted.en.json", import.meta.url), "utf8"),
) as { keepCJK: string[] };
const stripKeep = (s: string) =>
  (i18n.keepCJK ?? []).reduce((t, k) => t.replaceAll(k, ""), s);
const CJK_CHAR = /[㐀-鿿]/;
const FULLWIDTH = /[　-︰＀-￯]/;
test("Every point's English plan/adoption fields contain no untranslated Chinese", () => {
  for (const p of data.points)
    for (const v of [
      displayPlan(p.plan, "en"),
      p.source_en,
      p.decision_note_en,
      p.note_en,
    ])
      if (v)
        assert.ok(
          !CJK_CHAR.test(stripKeep(v)) && !FULLWIDTH.test(stripKeep(v)),
          `${p.id}: ${v.slice(0, 80)}`,
        );
});
test("Every mapping note has a Chinese label and every mapping source yields a clean URL", () => {
  for (const m of data.mappings) {
    if (m.mapping_note)
      assert.notEqual(
        mappingNoteLabel(m.mapping_note, "zh"),
        m.mapping_note,
        m.mapping_note,
      );
    const url = firstUrl(m.source);
    assert.ok(url, `no URL in: ${m.source}`);
    assert.ok(!CJK_CHAR.test(url) && !FULLWIDTH.test(url), url);
  }
});
test("English CSV export has no Chinese in the Plan or source columns", () => {
  const rs: Row[] = data.points.map((p) => ({
    key: p.id,
    point: p,
    mapping: data.mappings.find((m) => m.point_id === p.id) ?? null,
    score: null,
  }));
  const out = parse(csv(rs, "en"), { bom: true, columns: true }) as Record<
    string,
    string
  >[];
  for (const r of out)
    for (const col of ["Plan", "Adoption source", "Score source"])
      assert.ok(
        !CJK_CHAR.test(stripKeep(r[col] ?? "")),
        `${r["Point ID"]} ${col}: ${(r[col] ?? "").slice(0, 80)}`,
      );
});

test("Every mapping exposes score provenance: checked date, archive file, board label, localized record note", () => {
  const evidenceDir = new Set(
    readdirSync(new URL("../public/data/evidence", import.meta.url)),
  );
  const researchDir = new Set(
    readdirSync(new URL("../../data/research", import.meta.url)),
  );
  for (const m of data.mappings) {
    assert.ok(m.checked_at, `${m.point_id}/${m.board}`);
    assert.ok(m.board_label, `${m.point_id}/${m.board}`);
    assert.ok(m.archive, `${m.point_id}/${m.board}`);
    assert.equal(m.archive_url, `/data/evidence/${m.archive}`);
    assert.ok(
      evidenceDir.has(m.archive!) || researchDir.has(m.archive!),
      `archive not shipped: ${m.archive}`,
    );
    if (m.record_note_en != null || m.record_note_zh != null) {
      assert.ok(
        m.record_note_en && !CJK_CHAR.test(m.record_note_en),
        `record_note_en: ${m.record_note_en}`,
      );
      assert.ok(
        m.record_note_zh && CJK_CHAR.test(m.record_note_zh),
        `record_note_zh: ${m.record_note_zh}`,
      );
    }
  }
});

test("Model filter intersects with plan filter and round-trips through the hash", () => {
  const s = {
    ...defaultState(),
    models: ["claude-opus-5.5", "deepseek-v4.1-flash"],
    plans: ["OpenCode Go", "Devin Max"],
  };
  const pts = visiblePoints(data, s);
  assert.ok(pts.length > 0);
  assert.ok(
    pts.every(
      (p) =>
        s.models.includes(p.model) && s.plans.includes(p.plan),
    ),
  );
  const restored = restore(serialize(s), data);
  assert.equal(restored.warning, false);
  assert.deepEqual(restored.state.models, s.models);
  assert.deepEqual(restored.state.plans, s.plans);
});

test("Picked list items and custom cache hit rate round-trip through the hash and reject invalid inputs", () => {
  const ids = [data.points[0].id, data.points[1].id];
  const s = {
    ...defaultState(),
    view: "price" as const,
    picked: ids,
    cacheRate: 0.8,
  };
  const hash = serialize(s);
  assert.ok(hash.includes("cache=80"));
  assert.ok(hash.includes("pick="));
  const restored = restore(hash, data);
  assert.equal(restored.warning, false);
  assert.deepEqual(restored.state.picked, ids);
  assert.equal(restored.state.cacheRate, 0.8);

  const badCache = restore("#cache=150&pick=missing-id", data);
  assert.equal(badCache.warning, true);
  assert.equal(badCache.state.cacheRate, null);
  assert.deepEqual(badCache.state.picked, []);
});

test("Custom cache hit rate rescales workload-normalized points accurately and preserves raw/unmetered/unpriced points", () => {
  // Null returns the original dataset unchanged.
  const noop = applyCacheRate(data, null);
  assert.equal(noop.data, data);
  assert.equal(noop.adjustedCount, 0);

  // At 97% cache, standard and anthropic points keep their exact adopted prices.
  const at97 = applyCacheRate(data, 0.97);
  assert.ok(at97.adjustedCount > 200);
  const dsOff = data.points.find((p) => p.id === "deepseek_v41_flash_offpeak::deepseek-v4.1-flash")!;
  const dsOff97 = at97.data.points.find((p) => p.id === dsOff.id)!;
  assert.equal(dsOff97.real_usd_per_mtok, dsOff.real_usd_per_mtok);

  const anthApi = data.points.find((p) => p.id === "anthropic_opus5_api::claude-opus-5")!;
  const anthApi97 = at97.data.points.find((p) => p.id === anthApi.id)!;
  assert.equal(anthApi97.real_usd_per_mtok, anthApi.real_usd_per_mtok);

  // At the configured Gemini mix cache rate, Gemini workload points match their adopted value.
  const geminiSub = data.points.find((p) => p.workload === "gemini" && p.list_price)!;
  assert.equal(cacheScaleFactor(geminiSub, data.conventions, data.conventions.geminiTokenMix!.cache), 1);

  // At 85% cache, lowCache points match their adopted value.
  const lowSub = data.points.find((p) => p.workload === "lowCache" && p.list_price)!;
  assert.equal(cacheScaleFactor(lowSub, data.conventions, 0.85), 1);

  // At 50% cache, metered APIs scale by exact 3-tier re-weighting (preserving off-peak 0.5x discount).
  const at50 = applyCacheRate(data, 0.5);
  const dsOff50 = at50.data.points.find((p) => p.id === dsOff.id)!;
  // Peak list $0.006/$0.30/$1.20 -> at 50/49.5/0.5 = 0.003 + 0.1485 + 0.006 = $0.1575; off-peak = half = $0.07875.
  assert.ok(Math.abs(dsOff50.real_usd_per_mtok - 0.07875) < 1e-6);

  // Subscription with list_price: monthly_yi shrinks by 1/factor, real_usd_per_mtok grows by factor, pool fee stays invariant.
  const opencodeDs = data.points.find((p) => p.id === "opencode_go::deepseek-v4.1-flash")!;
  const opencodeDs50 = at50.data.points.find((p) => p.id === opencodeDs.id)!;
  const f = cacheScaleFactor(opencodeDs, data.conventions, 0.5)!;
  assert.ok(f > 1);
  assert.ok(Math.abs(opencodeDs50.real_usd_per_mtok / opencodeDs.real_usd_per_mtok - f) < 1e-4);
  assert.ok(Math.abs(opencodeDs.monthly_yi! / opencodeDs50.monthly_yi! - f) < 1e-4);

  // Raw measured, unmetered, and unpriced rows stay completely untouched.
  const measured = data.points.find((p) => p.workload === "measured")!;
  const unmetered = data.points.find((p) => p.unmetered)!;
  const unpriced = data.points.find((p) => !p.list_price && !p.unmetered && p.workload === "standard")!;
  for (const fixed of [measured, unmetered, unpriced]) {
    assert.equal(isCacheAdjustable(fixed), false);
    const after = at50.data.points.find((p) => p.id === fixed.id)!;
    assert.equal(after.real_usd_per_mtok, fixed.real_usd_per_mtok);
    assert.equal(after.monthly_yi, fixed.monthly_yi);
  }

  // Custom workloadLine reflects the active custom cache rate.
  assert.ok(workloadLine(anthApi, data.conventions, "zh", 0.8).includes("80%"));
  assert.ok(workloadLine(anthApi, data.conventions, "zh", 0.8).includes("缓存写"));
  assert.ok(workloadLine(dsOff, data.conventions, "en", 0.8).includes("80%"));
});

test("Deduplicated site.json omits redundant note/note_en and hoisted mapping_* fields while unpackData restores them", () => {
  const packed = JSON.parse(
    readFileSync(new URL("../public/data/site.json", import.meta.url), "utf8"),
  );
  // Every point whose note equals decision_note omits redundant note and note_en on the wire.
  assert.ok(packed.points.every((p: Record<string, unknown>) => !("note" in p) && !("note_en" in p)));
  // Every mapping drops hoisted mapping_* fields that match its configuration.
  for (const field of ["mapping_kind", "mapping_confidence", "mapping_note", "quota_effort_matched"]) {
    assert.ok(packed.mappings.every((m: Record<string, unknown>) => !(field in m)), `mapping should omit hoisted ${field}`);
  }
  // unpackData restores all omitted fields losslessly.
  assert.ok(data.points.every((p) => p.note === p.decision_note && p.note_en === p.decision_note_en));
  assert.ok(data.mappings.every((m) =>
    typeof m.mapping_kind === "string" && m.mapping_kind.length > 0 &&
    typeof m.mapping_confidence === "string" && m.mapping_confidence.length > 0 &&
    typeof m.mapping_note === "string" && m.mapping_note.length > 0 &&
    "quota_effort_matched" in m,
  ));
});

test("site-core.json + site-details.json hydrate to identical SiteData and CSV output", () => {
  const corePacked = JSON.parse(
    readFileSync(new URL("../public/data/site-core.json", import.meta.url), "utf8"),
  );
  const details = JSON.parse(
    readFileSync(new URL("../public/data/site-details.json", import.meta.url), "utf8"),
  );
  // Core omits point and configuration detail prose.
  for (const field of ["source", "source_en", "decision_note", "decision_note_en", "note", "note_en", "evidence"]) {
    assert.ok(corePacked.points.every((p: Record<string, unknown>) => !(field in p)), `site-core point should omit ${field}`);
  }
  for (const field of ["source", "source_en", "record_note_zh", "record_note_en", "mapping_note", "archive", "archive_url", "checked_at"]) {
    assert.ok(corePacked.configurations.every((c: Record<string, unknown>) => !(field in c)), `site-core config should omit ${field}`);
  }
  const coreData = unpackData(corePacked);
  const hydrated = mergeSiteDetails(coreData, details);
  assert.deepEqual(hydrated, data);

  // CSV output from hydrated core rows matches full site.json byte-for-byte in both languages.
  for (const lang of ["en", "zh"] as const) {
    const state = { ...defaultState(), lang };
    const fullRows = tableRows(rowsFor(data, state), state);
    const coreRows = tableRows(rowsFor(coreData, state), state);
    assert.equal(
      csv(applyDetailsToRows(coreRows, details), lang),
      csv(fullRows, lang),
    );
  }
});

test("loadSiteDetails memoizes requests and clears failed fetches for retry", async () => {
  resetSiteDetailsCache();
  const sample = { version: 1, generatedAt: "2026-01-01", points: {}, configurations: {} };
  let calls = 0;
  // First attempt fails -> promise is cleared so retry triggers a new fetch.
  await assert.rejects(
    loadSiteDetails(async () => {
      calls++;
      return new Response("boom", { status: 503 });
    }),
    /HTTP 503/,
  );
  assert.equal(calls, 1);

  // Concurrent retries share one in-flight request and cache the resolved value.
  let resolveFetch!: (value: Response) => void;
  const fetcher: typeof fetch = async () => {
    calls++;
    return await new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });
  };
  const p1 = loadSiteDetails(fetcher);
  const p2 = loadSiteDetails(fetcher);
  resolveFetch(Response.json(sample));
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.deepEqual(r1, sample);
  assert.deepEqual(r2, sample);
  assert.equal(calls, 2);

  // Subsequent calls hit the in-memory cache without fetching again.
  const r3 = await loadSiteDetails(async () => {
    calls++;
    return Response.json(sample);
  });
  assert.deepEqual(r3, sample);
  assert.equal(calls, 2);
  resetSiteDetailsCache();
});

test("Payload size ceilings hold for deduplicated site.json and split site-core.json", () => {
  const fullBuf = readFileSync(new URL("../public/data/site.json", import.meta.url));
  const coreBuf = readFileSync(new URL("../public/data/site-core.json", import.meta.url));
  const detailsBuf = readFileSync(new URL("../public/data/site-details.json", import.meta.url));
  const fullGzip = gzipSync(fullBuf).length;
  const coreGzip = gzipSync(coreBuf).length;
  // Deduplicated site.json stays well below the original 3.39 MB snapshot.
  assert.ok(fullBuf.length < 2_600_000, `site.json raw too large: ${fullBuf.length}`);
  assert.ok(fullGzip < 200_000, `site.json gzip too large: ${fullGzip}`);
  // Initial boot payload site-core.json stays lean (< 1.2 MB raw, < 100 kB gzip) and < 50% of full raw.
  assert.ok(coreBuf.length < 1_200_000, `site-core.json raw too large: ${coreBuf.length}`);
  assert.ok(coreGzip < 100_000, `site-core.json gzip too large: ${coreGzip}`);
  assert.ok(coreBuf.length < fullBuf.length * 0.5, "site-core.json should be under half of site.json raw");
  assert.ok(detailsBuf.length > 0, "site-details.json must be non-empty");
});
