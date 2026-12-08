import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import { Check } from "@phosphor-icons/react";
import type { Lang, Row, State } from "./types";
import type { ChartHandle } from "./Chart";
import { BrandMarks } from "./ProviderLogo";
import ResizeHandle from "./ResizeHandle";
import { useIncremental } from "./useIncremental";
import { useTheme } from "./theme";
import { dotColors } from "./palette";
import {
  accessLine,
  allowance,
  barWidth,
  color,
  displayPlan,
  price,
  tableRows,
  feeBands,
  unmeteredNote,
} from "./domain";

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );

const RankingRowItem = memo(function RankingRowItem({
  row,
  rank,
  isPrice,
  lang,
  dark,
  decades,
  barPct,
  faded,
  isPicked,
  hasPick,
  onTogglePick,
  onOpenDetail,
}: {
  row: Row;
  rank: number;
  isPrice: boolean;
  lang: Lang;
  dark: boolean;
  decades: number;
  barPct: number;
  faded: boolean;
  isPicked: boolean;
  hasPick: boolean;
  onTogglePick?: (id: string) => void;
  onOpenDetail: (row: Row) => void;
}) {
  const zh = lang === "zh";
  const p = row.point;
  const fill = dotColors(color(p), dark).fill;
  const val = isPrice ? p.real_usd_per_mtok : p.monthly_yi!;
  const planName = displayPlan(p.plan, lang);

  return (
    <div
      className={`ranking-row-wrap${hasPick ? " has-pick" : ""}${faded ? " is-faded" : ""}${isPicked ? " is-picked" : ""}`}
    >
      {hasPick && onTogglePick && (
        <button
          type="button"
          className="rank-check-btn"
          role="checkbox"
          aria-checked={isPicked}
          aria-label={`${zh ? "对比选择" : "Select to compare"} ${p.model_display} · ${planName}`}
          title={
            isPicked
              ? zh
                ? "移出对比"
                : "Remove from comparison"
              : zh
                ? "加入对比"
                : "Add to comparison"
          }
          onClick={() => onTogglePick(p.id)}
        >
          <span className={`ui-check${isPicked ? " is-checked" : ""}`} aria-hidden="true">
            {isPicked && <Check size={11} weight="bold" />}
          </span>
        </button>
      )}
      <button
        type="button"
        className="ranking-row"
        onClick={() => onOpenDetail(row)}
      >
        <span className="rank-number">{rank}</span>
        <span className="rank-identity">
          <strong className="model-with-logo">
            <BrandMarks point={p} size={24} />
            <span className="model-name">
              {p.model_display}
              <span className="rank-plan">{planName}</span>
            </span>
          </strong>
          <small>
            <i style={{ background: fill }} />
            {accessLine(p)}
          </small>
        </span>
        <span
          className="rank-bar"
          aria-hidden="true"
          style={{ "--decade": `${100 / decades}%` } as React.CSSProperties}
        >
          <span style={{ width: `${barPct}%`, background: fill }} />
        </span>
        <span className="rank-value">
          <strong>{isPrice ? price(val) : allowance(p, lang)}</strong>
          <small>
            {isPrice
              ? p.billing === "metered"
                ? zh
                  ? "按量计费"
                  : "Pay as you go"
                : p.monthly_yi === null
                  ? unmeteredNote(p, lang) + " · " + price(p.price_usd) + (zh ? " / 月" : " / mo")
                  : allowance(p, lang) + (zh ? " token / 月" : " tokens / mo")
              : price(p.price_usd) + (zh ? " / 月" : " / mo")}
          </small>
        </span>
      </button>
    </div>
  );
});

export default memo(function Ranking({
  rows,
  state,
  axis,
  highlight,
  onSelect,
  handle,
  onQuery,
  picked = [],
  onTogglePick,
  onlyPicked = false,
}: {
  rows: Row[];
  state: State;
  axis: { low: number; high: number };
  highlight: string | null;
  onSelect: (rows: Row[]) => void;
  handle: React.RefObject<ChartHandle | null>;
  onQuery: (query: string) => void;
  picked?: string[];
  onTogglePick?: (id: string) => void;
  onlyPicked?: boolean;
}) {
  const zh = state.lang === "zh",
    isPrice = state.view === "price";
  const dark = useTheme() === "dark";
  const scrollRef = useRef<HTMLDivElement>(null);
  const pickedSet = useMemo(() => new Set(picked), [picked]);
  const openDetail = useCallback((r: Row) => onSelect([r]), [onSelect]);

  const baseSorted = useMemo(
    () =>
      tableRows(rows, {
        ...state,
        sort: isPrice ? "price" : "allowance",
        direction: isPrice ? "asc" : "desc",
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, state.query, state.lang, isPrice],
  );
  const sorted = useMemo(
    () =>
      onlyPicked && pickedSet.size > 0
        ? baseSorted.filter((r) => pickedSet.has(r.point.id))
        : baseSorted,
    [baseSorted, onlyPicked, pickedSet],
  );

  // Reset scroll position ONLY when switching views (Price <-> Allowance),
  // never when toggling subscriptions/models, adjusting cache hit rate, or picking rows.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    el.scrollLeft = 0;
  }, [state.view]);

  const { limit, sentinel } = useIncremental(sorted.length, state.view, scrollRef, 80);
  const value = (r: Row) => (isPrice ? r.point.real_usd_per_mtok : r.point.monthly_yi!);
  const bar = (r: Row) => barWidth(value(r), axis);
  const decades = Math.round(Math.log10(axis.high / axis.low));
  const scaleNote = zh ? "对数刻度 · 每格 10 倍" : "log scale · 10× per tick";
  const formatted = (r: Row) =>
    isPrice
      ? price(value(r)) + (value(r) === 0 ? " · " + unmeteredNote(r.point, state.lang) : "")
      : allowance(r.point, state.lang);
  const unit = isPrice ? "USD / MTok" : zh ? "token / 月" : "tokens / month";
  const heading = isPrice
    ? zh
      ? "真实单价排名"
      : "Real price ranking"
    : zh
      ? "月额度排名"
      : "Monthly allowance ranking";
  const band = feeBands.find((b) => b.id === state.feeBand);
  const title = heading + (!isPrice && band ? ` · ${zh ? "月费" : "Monthly fee"} ${band.label}` : "");
  const regionLabel = zh ? `${title}，可滚动列表` : `${title}, scrollable list`;

  useEffect(() => {
    handle.current = {
      download: async (format) => {
        const bg = dark ? "#15181c" : "#ffffff";
        const ink = dark ? "#eceef1" : "#16191d";
        const muted = dark ? "#a0a8b3" : "#5b636e";
        const rule = dark ? "#262b31" : "#edf0f3";
        const track = dark ? "#23282e" : "#f0f2f5";
        const width = 1100,
          rowH = sorted.length > 40 ? 54 : 86,
          height = 130 + Math.max(sorted.length, 1) * rowH;
        const scale =
          format === "png"
            ? Math.max(1, Math.min(2, Math.floor(16384 / Math.max(height, 1))))
            : 1;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${bg}"/><g font-family="DM Sans, Segoe UI, PingFang SC, Microsoft YaHei, sans-serif" fill="${ink}"><text x="32" y="44" font-size="23" font-weight="600">${escape(title)}</text><text x="32" y="72" font-size="12" fill="${muted}">${escape(`${sorted.length} ${zh ? "条筛选结果" : "filtered rows"} · ${unit} · ${zh ? "条形为对数刻度，每格 10 倍" : "Bars use a logarithmic scale, 10× per tick"} · Real API Pricing`)}</text>${sorted
          .map((r, i) => {
            const y = 112 + i * rowH;
            const titleSize = rowH < 70 ? 14 : 16,
              metaSize = rowH < 70 ? 11 : 12,
              valueSize = rowH < 70 ? 16 : 18;
            const fill = dotColors(color(r.point), dark).fill;
            return `<text x="32" y="${y}" fill="${muted}" font-size="13">${i + 1}</text><text x="75" y="${y}" font-size="${titleSize}" font-weight="600">${escape(r.point.model_display)}</text><text x="75" y="${y + 20}" font-size="${metaSize}" fill="${muted}">${escape(displayPlan(r.point.plan, state.lang) + " · " + accessLine(r.point))}</text><rect x="580" y="${y - 9}" width="280" height="7" rx="3.5" fill="${track}"/><rect x="580" y="${y - 9}" width="${bar(r) * 2.8}" height="7" rx="3.5" fill="${fill}"/>${Array.from({ length: decades - 1 }, (_, k) => `<line x1="${580 + (280 * (k + 1)) / decades}" x2="${580 + (280 * (k + 1)) / decades}" y1="${y - 11}" y2="${y}" stroke="${muted}" stroke-opacity="0.35"/>`).join("")}<text x="1068" y="${y}" text-anchor="end" font-size="${valueSize}" font-weight="600">${escape(formatted(r))}</text><line x1="32" x2="1068" y1="${y + Math.min(40, rowH - 12)}" y2="${y + Math.min(40, rowH - 12)}" stroke="${rule}"/>`;
          })
          .join("")}</g></svg>`;
        const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
        let url = URL.createObjectURL(blob);
        try {
          if (format === "png") {
            const img = new Image();
            img.src = url;
            await img.decode();
            const canvas = document.createElement("canvas");
            canvas.width = width * scale;
            canvas.height = height * scale;
            const ctx = canvas.getContext("2d")!;
            ctx.scale(scale, scale);
            ctx.drawImage(img, 0, 0);
            const png = await new Promise<Blob>((resolve, reject) =>
              canvas.toBlob(
                (b) => (b ? resolve(b) : reject(new Error("PNG export failed"))),
                "image/png",
              ),
            );
            URL.revokeObjectURL(url);
            url = URL.createObjectURL(png);
          }
          const link = document.createElement("a");
          link.href = url;
          link.download = `real-api-pricing-${state.view}-${state.lang}${!isPrice ? `-fee-${state.feeBand}` : ""}.${format}`;
          link.click();
        } finally {
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      },
    };
    return () => {
      handle.current = null;
    };
  });

  const hasPick = Boolean(onTogglePick);

  return (
    <section className="web-ranking" aria-label={title}>
      <div
        className="ranking-scroll"
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label={regionLabel}
      >
        <div className={`ranking-columns${hasPick ? " has-pick" : ""}`} aria-hidden={sorted.length === 0}>
          {hasPick && <span className="rank-check-head">{zh ? "对比" : "Pick"}</span>}
          <span>#</span>
          <span>{zh ? "模型 · 套餐与渠道" : "Model · plan & channel"}</span>
          <span>
            {(isPrice
              ? zh
                ? "由低到高"
                : "Cheapest first"
              : zh
                ? "由多到少"
                : "Largest first") +
              " · " +
              scaleNote}
          </span>
          <span>{unit}</span>
        </div>
        {sorted.length ? (
          <>
            {sorted.slice(0, limit).map((r, i) => (
              <RankingRowItem
                key={r.key}
                row={r}
                rank={i + 1}
                isPrice={isPrice}
                lang={state.lang}
                dark={dark}
                decades={decades}
                barPct={bar(r)}
                faded={highlight !== null && r.point.channel !== highlight}
                isPicked={pickedSet.has(r.point.id)}
                hasPick={hasPick}
                onTogglePick={onTogglePick}
                onOpenDetail={openDetail}
              />
            ))}
            {limit < sorted.length && (
              <div className="sentinel-row" aria-hidden="true">
                <span ref={(el) => void (sentinel.current = el)}>
                  {zh ? "正在加载更多…" : "Loading more…"}
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="empty">
            <h3>{zh ? "没有匹配的结果" : "No matching results"}</h3>
            <button onClick={() => onQuery("")}>
              {zh ? "清除搜索" : "Clear search"}
            </button>
          </div>
        )}
      </div>
      <ResizeHandle
        target={scrollRef}
        label={
          zh
            ? "拖动调整列表高度，双击恢复"
            : "Drag to resize the list · double-click to reset"
        }
      />
      <small className="ranking-scale-note" aria-hidden="true">
        {scaleNote}
      </small>
    </section>
  );
});
