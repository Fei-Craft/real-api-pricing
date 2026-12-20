import { memo, startTransition, useEffect, useRef, useState } from "react";
import { ArrowCounterClockwise, Info } from "@phosphor-icons/react";
import type { Lang, SiteData } from "./types";
import { customMixParts } from "./domain";

const PRESETS: { value: number | null; labelZh: string; labelEn: string }[] = [
  { value: null, labelZh: "默认", labelEn: "Default" },
  { value: 0.5, labelZh: "50%", labelEn: "50%" },
  { value: 0.8, labelZh: "80%", labelEn: "80%" },
  { value: 0.9, labelZh: "90%", labelEn: "90%" },
  { value: 0.97, labelZh: "97%", labelEn: "97%" },
];

export default memo(function CacheRateSlider({
  cacheRate,
  onChange,
  adjustedCount,
  totalCount,
  conventions,
  lang,
}: {
  cacheRate: number | null;
  onChange: (next: number | null) => void;
  adjustedCount: number;
  totalCount: number;
  conventions: SiteData["conventions"];
  lang: Lang;
}) {
  const zh = lang === "zh";
  const stdPct = Math.round(conventions.standardTokenMix.cache * 100);
  const gemPct = Math.round(
    (conventions.geminiTokenMix?.cache ?? conventions.lowCacheTokenMix.cache) * 100,
  );
  const heliumPct = conventions.geminiHeliumTokenMix
    ? Math.round(conventions.geminiHeliumTokenMix.cache * 100)
    : null;
  const lowPct = Math.round(conventions.lowCacheTokenMix.cache * 100);

  // Local optimistic state keeps thumb & readout at 0ms latency while heavy
  // chart/table updates run inside startTransition once per animation frame.
  const [draft, setDraft] = useState<number | null>(cacheRate);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    setDraft(cacheRate);
  }, [cacheRate]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const commit = (next: number | null, immediate = false) => {
    setDraft(next);
    cancelAnimationFrame(rafRef.current);
    if (immediate) {
      startTransition(() => onChange(next));
      return;
    }
    rafRef.current = requestAnimationFrame(() => {
      startTransition(() => onChange(next));
    });
  };

  const custom = draft !== null;
  const pct = custom ? Math.round(draft * 100) : stdPct;
  const mix = customMixParts(custom ? draft : conventions.standardTokenMix.cache);
  const formatPct = (n: number) => `${+(n * 100).toFixed(1)}%`;

  const helpText = zh
    ? "拖动滑条模拟不同缓存命中率下的真实单价与月额度（输出占比固定 0.5%，余量归未命中输入；Anthropic 模型按 5 分钟缓存写价 1.25× 计）。仅重算带三段公开标价且按负载折算的数据点，缺标价、未折算 raw 与不计额度项保持原采用值。"
    : "Drag to model effective unit price and monthly allowance at any cache hit rate (output fixed at 0.5%, remainder billed as fresh input; Anthropic models price fresh input at 1.25× 5-min cache write). Rescales workload-normalized points with 3-tier list prices; raw measured, unmetered, and unpriced rows stay unchanged.";

  return (
    <section
      className={`wb-cache${custom ? " is-custom" : ""}`}
      aria-label={zh ? "缓存命中率假设" : "Cache hit rate assumption"}
    >
      <div className="wb-cache-head">
        <span className="wb-section-title">
          {zh ? "缓存命中率" : "Cache hit rate"}
          <span className="fee-note" tabIndex={0} role="note" title={helpText} aria-label={helpText}>
            <Info size={13} />
          </span>
        </span>
        <div className="wb-cache-readout">
          {custom && (
            <button
              type="button"
              className="wb-cache-reset"
              onClick={() => commit(null, true)}
              title={zh ? "恢复各渠道默认口径" : "Restore per-channel defaults"}
            >
              <ArrowCounterClockwise size={12} />
              {zh ? "恢复默认" : "Reset"}
            </button>
          )}
          <strong className={custom ? "wb-cache-badge is-custom" : "wb-cache-badge"}>
            {custom ? `${pct}%` : zh ? "默认口径" : "Default"}
          </strong>
        </div>
      </div>

      <div className="wb-slider-row">
        <input
          type="range"
          className="cache-range"
          min={0}
          max={99}
          step={1}
          value={pct}
          style={{ "--pct": `${(pct / 99) * 100}%` } as React.CSSProperties}
          aria-label={zh ? "自定义缓存命中率（百分比）" : "Custom cache hit rate percentage"}
          onChange={(e) => commit(Number(e.target.value) / 100)}
        />
      </div>

      <div className="wb-mix-strip" aria-hidden="true">
        <span className="mix-seg-cache" style={{ width: `${mix.cache * 100}%` }} />
        <span className="mix-seg-input" style={{ width: `${mix.input * 100}%` }} />
        <span className="mix-seg-output" style={{ width: `${Math.max(1.5, mix.output * 100)}%` }} />
      </div>

      <div className="wb-cache-presets" role="group" aria-label={zh ? "常用缓存命中率预设" : "Presets"}>
        {PRESETS.map((preset) => {
          const active =
            preset.value === null
              ? draft === null
              : draft !== null && Math.abs(draft - preset.value) < 0.0005;
          return (
            <button
              key={preset.labelEn}
              type="button"
              className={active ? "is-active" : undefined}
              aria-pressed={active}
              onClick={() => commit(preset.value, true)}
            >
              {zh ? preset.labelZh : preset.labelEn}
            </button>
          );
        })}
      </div>

      <p className="wb-cache-foot">
        {custom ? (
          zh ? (
            <>
              缓存读 <b>{pct}%</b> · 新输入 <b>{formatPct(mix.input)}</b> · 输出 <b>0.5%</b>
              <span>实时折算 {adjustedCount}/{totalCount} 项公开标价池与 API；raw 实测与免费项保持原值</span>
            </>
          ) : (
            <>
              Cache <b>{pct}%</b> · Fresh <b>{formatPct(mix.input)}</b> · Out <b>0.5%</b>
              <span>{adjustedCount}/{totalCount} list-priced points rescaled; raw & unmetered unchanged</span>
            </>
          )
        ) : zh ? (
          <>
            默认按渠道负载口径：标准 <b>{stdPct}%</b> · Gemini <b>{gemPct}%</b>
            {heliumPct !== null && (
              <>
                {" "}· Helium <b>{heliumPct}%</b>
              </>
            )}{" "}· 低缓存 <b>{lowPct}%</b>
            <span>拖动滑块可统一模拟任意缓存命中率</span>
          </>
        ) : (
          <>
            Per-channel defaults: Standard <b>{stdPct}%</b> · Gemini <b>{gemPct}%</b>
            {heliumPct !== null && (
              <>
                {" "}· Helium <b>{heliumPct}%</b>
              </>
            )}{" "}· Low <b>{lowPct}%</b>
            <span>Drag slider to simulate any unified cache hit rate</span>
          </>
        )}
      </p>
    </section>
  );
});
