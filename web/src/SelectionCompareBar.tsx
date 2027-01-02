import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { CaretDown, CaretUp, ChartScatter, FunnelSimple, Scales, X } from "@phosphor-icons/react";
import type { Lang, Point, Row, View } from "./types";
import { BrandMarks } from "./ProviderLogo";
import { useTheme } from "./theme";
import { dotColors, mix } from "./palette";
import { compareAxis } from "./AllowanceCompare";
import {
  allowance,
  color,
  displayPlan,
  isUnmetered,
  number,
  price,
  unmeteredNote,
} from "./domain";

const LANE_H = 24;
const LANE_GAP = 8;
const LANE_STEP = LANE_H + LANE_GAP;

type CompareMode = "price" | "allowance" | "matrix";

function itemLetter(index: number) {
  return String.fromCharCode(65 + (index % 26)) + (index >= 26 ? String(Math.floor(index / 26)) : "");
}

export default memo(function SelectionCompareBar({
  points,
  rows,
  picked,
  view,
  lang,
  onlyPicked,
  onToggleOnlyPicked,
  onRemove,
  onClear,
  onSelect,
  onViewInChart,
}: {
  points: Point[];
  rows: Row[];
  picked: string[];
  view: View;
  lang: Lang;
  onlyPicked: boolean;
  onToggleOnlyPicked: () => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onSelect: (rows: Row[]) => void;
  onViewInChart: () => void;
}) {
  const zh = lang === "zh";
  const dark = useTheme() === "dark";
  const [expanded, setExpanded] = useState(true);
  const [zoom, setZoom] = useState(true);
  const defaultMode: CompareMode =
    view === "allowance" ? "allowance" : view === "table" ? "matrix" : "price";
  const [mode, setMode] = useState<CompareMode>(defaultMode);
  const [plotW, setPlotW] = useState(0);

  useEffect(() => {
    setMode(view === "allowance" ? "allowance" : view === "table" ? "matrix" : "price");
  }, [view]);

  const dockRef = useCallback((el: HTMLElement | null) => {
    const root = document.documentElement;
    if (!el) {
      root.style.removeProperty("--compare-dock-offset");
      return;
    }
    const update = () => {
      const rect = el.getBoundingClientRect();
      const bottomGap = parseFloat(getComputedStyle(el).bottom) || 16;
      const offset = Math.ceil(rect.height + bottomGap + 16);
      root.style.setProperty("--compare-dock-offset", `${offset}px`);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--compare-dock-offset");
    };
  }, []);

  const plotRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) {
      setPlotW(0);
      return;
    }
    const update = () => setPlotW(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const byId = useMemo(() => new Map(points.map((p) => [p.id, p])), [points]);
  const rowById = useMemo(() => {
    const map = new Map<string, Row>();
    for (const r of rows) {
      const prev = map.get(r.point.id);
      if (!prev || (r.score ?? -Infinity) > (prev.score ?? -Infinity)) {
        map.set(r.point.id, r);
      }
    }
    return map;
  }, [rows]);

  const items = useMemo(() => {
    const raw = picked.flatMap((id) => {
      const p = byId.get(id);
      return p ? [p] : [];
    });
    const fills = raw.map((p) => dotColors(color(p), dark).fill);
    fills.forEach((f, i) => {
      if (f && fills.slice(0, i).includes(f)) {
        fills[i] = mix(f, dark ? "#ffffff" : "#000000", 0.28 * ((i % 3) + 1));
      }
    });
    return raw.map((p, i) => ({
      p,
      row: rowById.get(p.id) ?? { key: p.id, point: p, mapping: null, score: null },
      fill: fills[i],
      letter: itemLetter(i),
    }));
  }, [picked, byId, rowById, dark]);

  if (!items.length) return null;

  const yi = (v: number) =>
    zh ? `${number(v, "zh", 3)} 亿` : `${number(v / 10, "en", 3)} B`;

  const allowanceItems = items.filter(
    (x) => x.p.monthly_yi !== null && x.p.billing !== "metered",
  );
  const canCompare = items.length >= 2;
  const activeMode =
    mode === "allowance" && allowanceItems.length < 2 ? "price" : mode;

  const renderAllowanceComparison = () => {
    const values = allowanceItems.map((x) => x.p.monthly_yi!);
    const axis = compareAxis(values, zoom);
    const tickDigits = Math.max(0, Math.ceil(-Math.log10(zh ? axis.step : axis.step / 10)));
    const max = Math.max(...values);
    const min = Math.min(...values);
    const base = values[0];
    const plotH = allowanceItems.length * LANE_H + (allowanceItems.length - 1) * LANE_GAP;

    const delta = (v: number) => {
      const diff = v - base;
      if (diff === 0) return zh ? "基准" : "baseline";
      return `${diff > 0 ? "+" : "−"}${yi(Math.abs(diff))} (${diff > 0 ? "+" : "−"}${number(
        Math.abs((100 * diff) / base),
        lang,
        1,
      )}%)`;
    };

    return (
      <div className="dock-body">
        <div className="dock-subhead">
          <span>
            {max > min ? (
              <>
                {zh ? "月额度差距 " : "Gap "}
                <strong>{yi(max - min)}</strong>
                {" · "}
                {max / min >= 1.1
                  ? `${zh ? "最高为最低的 " : "largest is "}${number(max / min, lang, 2)}×`
                  : `${zh ? "最高比最低多 " : "largest is "}${number((100 * (max - min)) / min, lang, 1)}%${zh ? "" : " more"}`}
              </>
            ) : zh ? (
              "月额度相同"
            ) : (
              "Same monthly allowance"
            )}
            {axis.start > 0 && (
              <em className="inline-cmp-trunc">
                {zh ? ` · 轴从 ${yi(axis.start)} 起` : ` · axis from ${yi(axis.start)}`}
              </em>
            )}
          </span>
          <div className="segmented compare-scale" role="group" aria-label={zh ? "坐标轴" : "Axis"}>
            <button type="button" aria-pressed={zoom} onClick={() => setZoom(true)}>
              {zh ? "放大差距" : "Zoom to gap"}
            </button>
            <button type="button" aria-pressed={!zoom} onClick={() => setZoom(false)}>
              {zh ? "从 0 开始" : "From zero"}
            </button>
          </div>
        </div>
        <div className="compare-track inline-cmp-track">
          <div className="compare-plot" ref={plotRef} style={{ height: plotH }}>
            {axis.ticks.map((v) => (
              <i key={v} className="compare-grid" style={{ left: `${axis.pct(v)}%` }} />
            ))}
            {max > min && (
              <span
                className="compare-gap"
                style={{ left: `${axis.pct(min)}%`, width: `${axis.pct(max) - axis.pct(min)}%` }}
              />
            )}
            {allowanceItems.map(({ p, row, fill, letter }, i) => {
              const value = p.monthly_yi!;
              return (
                <button
                  type="button"
                  key={p.id}
                  className="compare-bar"
                  style={{
                    top: i * LANE_STEP,
                    height: LANE_H,
                    width: `${axis.pct(value)}%`,
                    background: fill,
                    borderRadius: axis.start > 0 ? "0 6px 6px 0" : "6px",
                  }}
                  title={`${letter} · ${p.model_display} · ${displayPlan(p.plan, lang)} · ${yi(value)}`}
                  onClick={() => onSelect([row])}
                />
              );
            })}
            {allowanceItems.map(({ p, letter }, i) => {
              const value = p.monthly_yi!;
              const pct = axis.pct(value);
              const inside = pct > 78 || (plotW > 0 && ((100 - pct) / 100) * plotW < 108);
              return (
                <span
                  key={p.id}
                  className={`compare-tag${inside ? " compare-tag-in" : ""}`}
                  style={{ left: `${pct}%`, top: i * LANE_STEP + LANE_H / 2 }}
                >
                  <small>{letter}</small>
                  {yi(value)}
                </span>
              );
            })}
            {axis.start > 0 && (
              <svg className="compare-break" width="14" height={plotH + 8} aria-hidden="true">
                <path d={`M3 0 L11 ${(plotH + 8) / 2} L3 ${plotH + 8}`} />
              </svg>
            )}
          </div>
          <div className="compare-axis" aria-hidden="true">
            {axis.ticks.map((v) => (
              <span key={v} style={{ left: `${axis.pct(v)}%` }}>
                {number(zh ? v : v / 10, lang, tickDigits)}
              </span>
            ))}
          </div>
        </div>
        <div className="inline-cmp-legend">
          {allowanceItems.map(({ p, row, fill, letter }, i) => (
            <button
              type="button"
              key={p.id}
              className="inline-cmp-item"
              onClick={() => onSelect([row])}
            >
              <span className="compare-key">
                <i style={{ background: fill }} />
                {letter}
              </span>
              <BrandMarks point={p} size={18} />
              <span className="inline-cmp-name">
                <strong>{p.model_display}</strong>
                <small>
                  {displayPlan(p.plan, lang)} · {price(p.price_usd)}
                  {zh ? "/月" : "/mo"} · {price(p.real_usd_per_mtok)}/MTok
                </small>
              </span>
              <span className="inline-cmp-stat">
                <strong>{yi(p.monthly_yi!)}</strong>
                <small>{i === 0 ? (zh ? "基准" : "baseline") : delta(p.monthly_yi!)}</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderPriceComparison = () => {
    const priced = items.filter((x) => x.p.real_usd_per_mtok > 0);
    const maxPrice = priced.length ? Math.max(...priced.map((x) => x.p.real_usd_per_mtok)) : 1;
    const minPrice = priced.length ? Math.min(...priced.map((x) => x.p.real_usd_per_mtok)) : 0;
    const sorted = [...items].sort(
      (a, b) => a.p.real_usd_per_mtok - b.p.real_usd_per_mtok,
    );

    return (
      <div className="dock-body">
        <div className="dock-subhead">
          <span>
            {priced.length >= 2 && maxPrice > minPrice ? (
              <>
                {zh ? "最低单价 " : "Cheapest "}
                <strong>{price(minPrice)}</strong>
                {" · "}
                {zh
                  ? `最高为最低的 ${number(maxPrice / minPrice, lang, 2)}×`
                  : `highest is ${number(maxPrice / minPrice, lang, 2)}× cheapest`}
              </>
            ) : zh ? (
              "按真实单价由低到高排列"
            ) : (
              "Ordered by real unit price, cheapest first"
            )}
          </span>
        </div>
        <div className="inline-cmp-bars">
          {sorted.map(({ p, row, fill }) => {
            const val = p.real_usd_per_mtok;
            const widthPct = val > 0 && maxPrice > 0 ? Math.max(3, (val / maxPrice) * 100) : 0;
            const isCheapest = val === sorted[0].p.real_usd_per_mtok;
            const diffText = isUnmetered(p)
              ? unmeteredNote(p, lang)
              : isCheapest
                ? zh
                  ? "最省"
                  : "cheapest"
                : minPrice > 0
                  ? `${number(val / minPrice, lang, 2)}×`
                  : "";
            return (
              <button
                type="button"
                key={p.id}
                className={`inline-cmp-price-row${isCheapest ? " is-best" : ""}`}
                onClick={() => onSelect([row])}
              >
                <span className="inline-cmp-price-id">
                  <BrandMarks point={p} size={20} />
                  <span>
                    <strong>{p.model_display}</strong>
                    <small>
                      {displayPlan(p.plan, lang)}
                      {p.billing === "metered"
                        ? zh
                          ? " · 按量 API"
                          : " · Metered API"
                        : p.monthly_yi !== null
                          ? ` · ${price(p.price_usd)}${zh ? "/月" : "/mo"} · ${allowance(p, lang)}`
                          : ` · ${price(p.price_usd)}${zh ? "/月" : "/mo"}`}
                    </small>
                  </span>
                </span>
                <span className="inline-cmp-price-track" aria-hidden="true">
                  <span style={{ width: `${widthPct}%`, background: fill }} />
                </span>
                <span className="inline-cmp-price-val">
                  <strong>{price(val)}</strong>
                  <small>{diffText}</small>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderMatrixComparison = () => {
    const priced = items.map((x) => x.p.real_usd_per_mtok).filter((v) => v >= 0);
    const bestPrice = priced.length ? Math.min(...priced) : null;
    const allowances = items.map((x) => x.p.monthly_yi).filter((v): v is number => v !== null);
    const bestAllowance = allowances.length ? Math.max(...allowances) : null;
    const scores = items.map((x) => x.row.score).filter((v): v is number => v !== null);
    const bestScore = scores.length ? Math.max(...scores) : null;

    return (
      <div className="dock-body">
        <div className="inline-cmp-matrix">
          {items.map(({ p, row, fill }) => (
            <button
              type="button"
              key={p.id}
              className="inline-cmp-card"
              onClick={() => onSelect([row])}
            >
              <div className="inline-cmp-card-head">
                <BrandMarks point={p} size={22} />
                <span>
                  <strong>{p.model_display}</strong>
                  <small>
                    <i className="vendor-dot" style={{ background: fill }} />
                    {displayPlan(p.plan, lang)}
                  </small>
                </span>
              </div>
              <dl className="inline-cmp-card-metrics">
                <div className={bestPrice !== null && p.real_usd_per_mtok === bestPrice ? "is-best" : undefined}>
                  <dt>{zh ? "真实单价" : "Real price"}</dt>
                  <dd>{price(p.real_usd_per_mtok)}</dd>
                </div>
                <div>
                  <dt>{zh ? "月费" : "Monthly fee"}</dt>
                  <dd>{p.billing === "metered" ? (zh ? "按量" : "Metered") : price(p.price_usd)}</dd>
                </div>
                <div className={bestAllowance !== null && p.monthly_yi === bestAllowance ? "is-best" : undefined}>
                  <dt>{zh ? "月额度" : "Allowance"}</dt>
                  <dd>{allowance(p, lang)}</dd>
                </div>
                <div className={bestScore !== null && row.score === bestScore ? "is-best" : undefined}>
                  <dt>{zh ? "榜单分数" : "Score"}</dt>
                  <dd>{number(row.score, lang, 2)}</dd>
                </div>
              </dl>
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <section
      ref={dockRef}
      className={`compare-dock${expanded && canCompare ? " is-expanded" : ""}`}
      aria-label={zh ? "对比台" : "Comparison dock"}
    >
      <div className="dock-head">
        <div className="dock-left">
          <span className="dock-title">
            <Scales size={15} weight="duotone" />
            {zh ? `对比台 (${items.length})` : `Compare (${items.length})`}
          </span>
          <div className="pick-bar-pills">
            {items.map(({ p, fill }) => (
              <span key={p.id} className="pick-pill">
                <i className="vendor-dot" style={{ background: fill }} />
                <span>
                  {p.model_display} · {displayPlan(p.plan, lang)}
                </span>
                <button
                  type="button"
                  aria-label={zh ? `移出 ${p.model_display}` : `Remove ${p.model_display}`}
                  onClick={() => onRemove(p.id)}
                >
                  <X size={11} weight="bold" />
                </button>
              </span>
            ))}
          </div>
          {!canCompare && (
            <span className="dock-hint">
              {zh ? "再勾选 1 项即可展开并排对比" : "Pick 1 more row to compare side by side"}
            </span>
          )}
        </div>
        <div className="dock-actions">
          {canCompare && expanded && (
            <div className="segmented dock-mode-switch" role="group" aria-label={zh ? "对比维度" : "Compare metric"}>
              <button
                type="button"
                aria-pressed={activeMode === "price"}
                onClick={() => setMode("price")}
              >
                {zh ? "比单价" : "Price"}
              </button>
              {allowanceItems.length >= 2 && (
                <button
                  type="button"
                  aria-pressed={activeMode === "allowance"}
                  onClick={() => setMode("allowance")}
                >
                  {zh ? "比月额度" : "Allowance"}
                </button>
              )}
              <button
                type="button"
                aria-pressed={activeMode === "matrix"}
                onClick={() => setMode("matrix")}
              >
                {zh ? "多维卡片" : "Overview"}
              </button>
            </div>
          )}
          {view !== "pareto" && (
            <button
              type="button"
              className={onlyPicked ? "pick-action is-active" : "pick-action"}
              aria-pressed={onlyPicked}
              onClick={onToggleOnlyPicked}
            >
              <FunnelSimple size={13} />
              {zh ? "只看已选" : "Picked only"}
            </button>
          )}
          {view !== "pareto" && (
            <button
              type="button"
              className="pick-action"
              onClick={onViewInChart}
              title={zh ? "在价格 × 能力散点图中聚焦查看" : "Focus picked items on the Pareto chart"}
            >
              <ChartScatter size={13} />
              {zh ? "散点图聚焦" : "Plot"}
            </button>
          )}
          {canCompare && (
            <button
              type="button"
              className="pick-action"
              aria-expanded={expanded}
              onClick={() => setExpanded((e) => !e)}
            >
              {expanded ? <CaretDown size={13} /> : <CaretUp size={13} />}
              {expanded ? (zh ? "收起" : "Collapse") : zh ? "展开对比" : "Expand"}
            </button>
          )}
          <button type="button" className="pick-clear" onClick={onClear}>
            {zh ? "清空" : "Clear"}
          </button>
        </div>
      </div>

      {canCompare && expanded && (
        activeMode === "allowance"
          ? renderAllowanceComparison()
          : activeMode === "matrix"
            ? renderMatrixComparison()
            : renderPriceComparison()
      )}
    </section>
  );
});
