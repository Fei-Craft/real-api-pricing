import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  CaretDown,
  Check,
  CheckSquare,
  Cpu,
  CreditCard,
  FunnelSimple,
  MagnifyingGlass,
  Sliders,
  X,
} from "@phosphor-icons/react";
import type { FilterKey, Lang, Point, SiteData, State } from "./types";
import ProviderLogo from "./ProviderLogo";
import CacheRateSlider from "./CacheRateSlider";
import { dotColors, FALLBACK_COLOR } from "./palette";
import {
  colors,
  displayPlan,
  effortLabel,
  manufacturer,
  modelFamilyLabel,
  price,
} from "./domain";

type ActivePop = "models" | "plans" | "cache" | "more" | null;

type PopoverDiv = HTMLDivElement & {
  showPopover?: () => void;
  hidePopover?: () => void;
};

interface Box {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

function placeFloating(
  anchor: HTMLElement,
  desiredWidth: number,
  maxHeight: number,
  alignRight = false,
): Box {
  const r = anchor.getBoundingClientRect();
  const margin = 12;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(desiredWidth, vw - margin * 2);
  const rawLeft = alignRight ? r.right - width : r.left;
  const left = Math.min(Math.max(margin, rawLeft), Math.max(margin, vw - width - margin));
  const below = vh - r.bottom - margin - 6;
  const flipUp = below < 250 && r.top > below;
  const avail = Math.max(200, flipUp ? r.top - margin - 6 : below);
  const cappedHeight = Math.min(maxHeight, avail);
  return flipUp
    ? { left, width, bottom: vh - r.top + 6, maxHeight: cappedHeight }
    : { left, width, top: r.bottom + 6, maxHeight: cappedHeight };
}

function FloatingGlassWindow({
  open,
  anchor,
  width,
  maxHeight,
  alignRight = false,
  className = "",
  ariaLabel,
  onClose,
  triggerGroupRef,
  children,
}: {
  open: boolean;
  anchor: HTMLElement | null;
  width: number;
  maxHeight: number;
  alignRight?: boolean;
  className?: string;
  ariaLabel: string;
  onClose: (refocus?: boolean) => void;
  triggerGroupRef: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}) {
  const popRef = useRef<PopoverDiv>(null);
  const [box, setBox] = useState<Box | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useLayoutEffect(() => {
    const el = popRef.current;
    if (!open || !el || !anchor) return;
    el.setAttribute("popover", "manual");
    try {
      el.showPopover?.();
    } catch {
      /* Fallback to fixed positioning when Popover API is unavailable */
    }
    const update = () => setBox(placeFloating(anchor, width, maxHeight, alignRight));
    const onScroll = (e: Event) => {
      // Ignore internal scrolls inside the floating window so scrolling 120 rows stays 120fps.
      if (el.contains(e.target as Node)) return;
      update();
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", onScroll, true);
      try {
        el.hidePopover?.();
      } catch {
        /* Already hidden */
      }
    };
  }, [open, anchor, width, maxHeight, alignRight]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (popRef.current?.contains(target)) return;
      if (triggerGroupRef.current?.contains(target)) return;
      onCloseRef.current(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current(true);
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, triggerGroupRef]);

  if (!open || !anchor) return null;

  return createPortal(
    <div
      ref={popRef}
      role="dialog"
      aria-label={ariaLabel}
      className={`lg-pop${className ? ` ${className}` : ""}`}
      style={{
        left: box?.left,
        width: box?.width,
        maxHeight: box?.maxHeight,
        ...(box?.bottom !== undefined ? { bottom: box.bottom } : { top: box?.top }),
        visibility: box ? "visible" : "hidden",
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

interface ModelOptionItem {
  slug: string;
  name: string;
  maker: string;
  planCount: number;
  search: string;
}

interface PlanOptionItem {
  plan: string;
  display: string;
  channel: string;
  billing: string;
  fee: number | null;
  unmetered: boolean;
  modelCount: number;
  search: string;
}

const ListOptionRow = memo(function ListOptionRow({
  value,
  checked,
  title,
  sub,
  meta,
  icon,
  onlyLabel,
  onToggle,
  onOnly,
}: {
  value: string;
  checked: boolean;
  title: string;
  sub: string;
  meta: string;
  icon: React.ReactNode;
  onlyLabel: string;
  onToggle: (val: string) => void;
  onOnly: (val: string) => void;
}) {
  return (
    <div className={`lg-row${checked ? " is-checked" : ""}`}>
      <button
        type="button"
        role="option"
        aria-selected={checked}
        className="lg-row-main"
        onClick={() => onToggle(value)}
      >
        <span className={`ui-check${checked ? " is-checked" : ""}`} aria-hidden="true">
          {checked && <Check size={10} weight="bold" />}
        </span>
        <span className="gs-ic">{icon}</span>
        <span className="lg-row-text">
          <span className="lg-row-title">{title}</span>
          <span className="lg-row-sub">{sub}</span>
        </span>
        <span className="lg-row-meta">{meta}</span>
      </button>
      <button
        type="button"
        className="lg-row-only"
        onClick={(e) => {
          e.stopPropagation();
          onOnly(value);
        }}
        title={`${onlyLabel} ${title}`}
      >
        {onlyLabel}
      </button>
    </div>
  );
});

const EXTRA_KEYS: FilterKey[] = ["billing", "confidence", "effort", "harness", "modes"];

export default memo(function FloatingWorkbench({
  baseData,
  activeData,
  state,
  theme,
  opts,
  adjustedCount,
  totalCount,
  selectedCount,
  onPatch,
  onToggleFilter,
  onOpenExactModal,
  onResetAll,
}: {
  baseData: SiteData;
  activeData: SiteData;
  state: State;
  theme: "light" | "dark";
  opts: Record<FilterKey, string[]>;
  adjustedCount: number;
  totalCount: number;
  selectedCount: number;
  onPatch: (update: Partial<State>) => void;
  onToggleFilter: (k: FilterKey, v: string) => void;
  onOpenExactModal: () => void;
  onResetAll: () => void;
}) {
  const zh = state.lang === "zh";
  const dark = theme === "dark";
  const [openPop, setOpenPop] = useState<ActivePop>(null);
  const [modelSearch, setModelSearch] = useState("");
  const [modelMaker, setModelMaker] = useState("all");
  const [planSearch, setPlanSearch] = useState("");
  const [planChannel, setPlanChannel] = useState("all");
  const [planBillingScope, setPlanBillingScope] = useState<"all" | "subscription" | "metered">("all");

  const barRef = useRef<HTMLDivElement>(null);
  const modelsBtnRef = useRef<HTMLButtonElement>(null);
  const plansBtnRef = useRef<HTMLButtonElement>(null);
  const cacheBtnRef = useRef<HTMLButtonElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);

  const cheapestByModel = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of activeData.points) {
      const prev = map.get(p.model);
      if (prev === undefined || p.real_usd_per_mtok < prev) {
        map.set(p.model, p.real_usd_per_mtok);
      }
    }
    return map;
  }, [activeData.points]);

  // Catalogs stay strictly in deterministic order — never re-ordered on click!
  const modelCatalog = useMemo(() => {
    const bySlug = new Map<string, Point[]>();
    for (const p of baseData.points) {
      const list = bySlug.get(p.model);
      if (list) list.push(p);
      else bySlug.set(p.model, [p]);
    }
    const items: ModelOptionItem[] = [];
    const makers = new Map<string, number>();
    const bySlugItem = new Map<string, ModelOptionItem>();
    for (const [slug, ps] of bySlug) {
      const maker = manufacturer(ps[0].vendor);
      makers.set(maker, (makers.get(maker) ?? 0) + 1);
      const item: ModelOptionItem = {
        slug,
        name: modelFamilyLabel(ps[0]),
        maker,
        planCount: ps.length,
        search: `${modelFamilyLabel(ps[0])} ${slug} ${maker} ${ps[0].vendor}`.toLowerCase(),
      };
      items.push(item);
      bySlugItem.set(slug, item);
    }
    items.sort((a, b) => b.planCount - a.planCount || a.name.localeCompare(b.name));
    const makerList = [...makers].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return { items, makerList, bySlugItem };
  }, [baseData]);

  const planCatalog = useMemo(() => {
    const byPlan = new Map<string, Point[]>();
    for (const p of baseData.points) {
      if (state.view === "allowance" && (p.billing === "metered" || p.monthly_yi === null))
        continue;
      const list = byPlan.get(p.plan);
      if (list) list.push(p);
      else byPlan.set(p.plan, [p]);
    }
    const items: PlanOptionItem[] = [];
    const channelStats = new Map<string, { total: number; subs: number }>();
    const byPlanItem = new Map<string, PlanOptionItem>();
    for (const [plan, ps] of byPlan) {
      const sample = ps[0];
      const cur = channelStats.get(sample.channel) ?? { total: 0, subs: 0 };
      cur.total += 1;
      if (sample.billing === "subscription") cur.subs += 1;
      channelStats.set(sample.channel, cur);
      const disp = displayPlan(plan, state.lang);
      const item: PlanOptionItem = {
        plan,
        display: disp,
        channel: sample.channel,
        billing: sample.billing,
        fee: sample.price_usd,
        unmetered: Boolean(sample.unmetered),
        modelCount: ps.length,
        search: `${disp} ${plan} ${sample.plan_en ?? ""} ${sample.channel} ${sample.local_price ?? ""}`.toLowerCase(),
      };
      items.push(item);
      byPlanItem.set(plan, item);
    }
    // Subscriptions always come first (sorted by channel, then monthly fee low->high), APIs second.
    items.sort((a, b) => {
      if (a.billing !== b.billing) return a.billing === "subscription" ? -1 : 1;
      return (
        a.channel.localeCompare(b.channel) ||
        (a.fee ?? Infinity) - (b.fee ?? Infinity) ||
        a.display.localeCompare(b.display)
      );
    });
    // Channels with subscriptions appear at the top of the left rail!
    const channelList = [...channelStats].sort((a, b) => {
      const aHasSub = a[1].subs > 0 ? 0 : 1;
      const bHasSub = b[1].subs > 0 ? 0 : 1;
      if (aHasSub !== bHasSub) return aHasSub - bHasSub;
      return b[1].subs - a[1].subs || b[1].total - a[1].total || a[0].localeCompare(b[0]);
    });
    return { items, channelList, byPlanItem };
  }, [baseData, state.view, state.lang]);

  const selectedModelsSet = useMemo(() => new Set(state.models), [state.models]);
  const selectedPlansSet = useMemo(() => new Set(state.plans), [state.plans]);

  const makerSelectedCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const slug of state.models) {
      const item = modelCatalog.bySlugItem.get(slug);
      if (item) map.set(item.maker, (map.get(item.maker) ?? 0) + 1);
    }
    return map;
  }, [state.models, modelCatalog.bySlugItem]);

  const channelSelectedCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const plan of state.plans) {
      const item = planCatalog.byPlanItem.get(plan);
      if (item) map.set(item.channel, (map.get(item.channel) ?? 0) + 1);
    }
    return map;
  }, [state.plans, planCatalog.byPlanItem]);

  const modelTokens = useMemo(
    () => modelSearch.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [modelSearch],
  );
  const planTokens = useMemo(
    () => planSearch.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [planSearch],
  );

  // Deterministic order: NEVER re-sorted when checking/unchecking!
  const visibleModels = useMemo(
    () =>
      modelCatalog.items.filter(
        (m) =>
          (modelMaker === "all" || m.maker === modelMaker) &&
          modelTokens.every((tk) => m.search.includes(tk)),
      ),
    [modelCatalog.items, modelMaker, modelTokens],
  );

  const visiblePlans = useMemo(
    () =>
      planCatalog.items.filter(
        (p) =>
          (planChannel === "all" || p.channel === planChannel) &&
          (planBillingScope === "all" || p.billing === planBillingScope) &&
          planTokens.every((tk) => p.search.includes(tk)),
      ),
    [planCatalog.items, planChannel, planBillingScope, planTokens],
  );

  const visibleSubPlans = useMemo(
    () => visiblePlans.filter((p) => p.billing === "subscription"),
    [visiblePlans],
  );
  const visibleApiPlans = useMemo(
    () => visiblePlans.filter((p) => p.billing !== "subscription"),
    [visiblePlans],
  );

  const toggleModel = useMemo(
    () => (slug: string) => onToggleFilter("models", slug),
    [onToggleFilter],
  );
  const onlyModel = useMemo(
    () => (slug: string) => onPatch({ models: [slug] }),
    [onPatch],
  );
  const togglePlan = useMemo(
    () => (plan: string) => onToggleFilter("plans", plan),
    [onToggleFilter],
  );
  const onlyPlan = useMemo(
    () => (plan: string) => onPatch({ plans: [plan] }),
    [onPatch],
  );

  const toggleBatchModels = (list: ModelOptionItem[]) => {
    const slugs = list.map((m) => m.slug);
    const allChecked = slugs.length > 0 && slugs.every((s) => selectedModelsSet.has(s));
    if (allChecked) {
      const drop = new Set(slugs);
      onPatch({ models: state.models.filter((s) => !drop.has(s)) });
    } else {
      const next = [...state.models];
      for (const s of slugs) if (!selectedModelsSet.has(s)) next.push(s);
      onPatch({ models: next });
    }
  };

  const toggleBatchPlans = (list: PlanOptionItem[]) => {
    const names = list.map((p) => p.plan);
    const allChecked = names.length > 0 && names.every((n) => selectedPlansSet.has(n));
    if (allChecked) {
      const drop = new Set(names);
      onPatch({ plans: state.plans.filter((n) => !drop.has(n)) });
    } else {
      const next = [...state.plans];
      for (const n of names) if (!selectedPlansSet.has(n)) next.push(n);
      onPatch({ plans: next });
    }
  };

  const extraActiveCount =
    EXTRA_KEYS.reduce((n, k) => n + state[k].length, 0) +
    state.vendors.length +
    (state.selected !== null ? 1 : 0);

  const hasAnyFilter =
    state.models.length > 0 ||
    state.plans.length > 0 ||
    state.channels.length > 0 ||
    state.cacheRate !== null ||
    extraActiveCount > 0;

  const firstModelName = state.models.length
    ? (modelCatalog.bySlugItem.get(state.models[0])?.name ?? state.models[0])
    : "";
  const firstPlanName = state.plans.length
    ? (planCatalog.byPlanItem.get(state.plans[0])?.display ?? displayPlan(state.plans[0], state.lang))
    : "";

  const togglePop = (which: Exclude<ActivePop, null>) => {
    setOpenPop((cur) => (cur === which ? null : which));
  };

  const closePop = (refocus?: boolean) => {
    const prev = openPop;
    setOpenPop(null);
    if (refocus) {
      if (prev === "models") modelsBtnRef.current?.focus();
      else if (prev === "plans") plansBtnRef.current?.focus();
      else if (prev === "cache") cacheBtnRef.current?.focus();
      else if (prev === "more") moreBtnRef.current?.focus();
    }
  };

  const formatExtraValue = (k: FilterKey, v: string, lang: Lang) => {
    const isZh = lang === "zh";
    if (k === "effort" && v !== "unknown") return effortLabel(v, lang) ?? v;
    if (v === "unknown") return isZh ? "未知" : "Unknown";
    if (v === "subscription") return isZh ? "订阅套餐" : "Subscription";
    if (v === "metered") return isZh ? "按量 API" : "Metered API";
    if (v === "high") return isZh ? "高" : "High";
    if (v === "medium") return isZh ? "中" : "Medium";
    if (v === "low") return isZh ? "低" : "Low";
    return v;
  };

  const extraTitles: Record<string, [string, string]> = {
    billing: ["Billing", "计费方式"],
    confidence: ["Quota confidence", "额度置信度"],
    effort: ["Reasoning effort", "推理强度"],
    harness: ["Agent harness", "Agent 框架"],
    modes: ["Service mode", "服务模式"],
  };

  const allVisibleModelsChecked =
    visibleModels.length > 0 && visibleModels.every((m) => selectedModelsSet.has(m.slug));
  const allVisiblePlansChecked =
    visiblePlans.length > 0 && visiblePlans.every((p) => selectedPlansSet.has(p.plan));

  const formatPlanMeta = (p: PlanOptionItem) =>
    p.billing === "metered"
      ? zh
        ? "按量 API"
        : "API"
      : p.fee === 0 && p.unmetered
        ? zh
          ? "免费"
          : "Free"
        : `${price(p.fee)}${zh ? "/月" : "/mo"}`;

  return (
    <div className="lg-bar" ref={barRef}>
      {/* 1. Models Trigger Pill */}
      <button
        ref={modelsBtnRef}
        type="button"
        className={`lg-pill${state.models.length > 0 ? " is-active" : ""}`}
        aria-expanded={openPop === "models"}
        aria-haspopup="dialog"
        onClick={() => togglePop("models")}
      >
        <span className="lg-pill-ic">
          <Cpu size={14} />
        </span>
        <span className="lg-pill-label">{zh ? "模型" : "Models"}</span>
        <span className="lg-pill-val">
          {state.models.length > 0 ? firstModelName : zh ? "全部" : "All"}
        </span>
        {state.models.length > 1 && (
          <span className="lg-pill-plus">+{state.models.length - 1}</span>
        )}
        {state.models.length > 0 ? (
          <span
            role="button"
            tabIndex={-1}
            className="lg-pill-clear"
            title={zh ? "清空已选模型" : "Clear selected models"}
            aria-label={zh ? "清空已选模型" : "Clear selected models"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onPatch({ models: [] });
            }}
          >
            <X size={11} weight="bold" />
          </span>
        ) : (
          <CaretDown size={12} className="lg-pill-caret" />
        )}
      </button>

      {/* 2. Subscriptions / Plans Trigger Pill */}
      <button
        ref={plansBtnRef}
        type="button"
        className={`lg-pill${state.plans.length > 0 ? " is-active" : ""}`}
        aria-expanded={openPop === "plans"}
        aria-haspopup="dialog"
        onClick={() => togglePop("plans")}
      >
        <span className="lg-pill-ic">
          <CreditCard size={14} />
        </span>
        <span className="lg-pill-label">{zh ? "订阅" : "Plans"}</span>
        <span className="lg-pill-val">
          {state.plans.length > 0 ? firstPlanName : zh ? "全部" : "All"}
        </span>
        {state.plans.length > 1 && (
          <span className="lg-pill-plus">+{state.plans.length - 1}</span>
        )}
        {state.plans.length > 0 ? (
          <span
            role="button"
            tabIndex={-1}
            className="lg-pill-clear"
            title={zh ? "清空已选订阅" : "Clear selected plans"}
            aria-label={zh ? "清空已选订阅" : "Clear selected plans"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onPatch({ plans: [] });
            }}
          >
            <X size={11} weight="bold" />
          </span>
        ) : (
          <CaretDown size={12} className="lg-pill-caret" />
        )}
      </button>

      {/* 3. Cache Hit Rate Studio Trigger Pill */}
      <button
        ref={cacheBtnRef}
        type="button"
        className={`lg-pill${state.cacheRate !== null ? " is-active" : ""}`}
        aria-expanded={openPop === "cache"}
        aria-haspopup="dialog"
        onClick={() => togglePop("cache")}
      >
        <span className="lg-pill-ic">
          <Sliders size={14} />
        </span>
        <span className="lg-pill-label">{zh ? "缓存" : "Cache"}</span>
        <span className="lg-pill-val">
          {state.cacheRate !== null
            ? `${Math.round(state.cacheRate * 100)}%`
            : zh
              ? "默认"
              : "Default"}
        </span>
        {state.cacheRate !== null ? (
          <span
            role="button"
            tabIndex={-1}
            className="lg-pill-clear"
            title={zh ? "恢复默认缓存口径" : "Restore default cache rate"}
            aria-label={zh ? "恢复默认缓存口径" : "Restore default cache rate"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onPatch({ cacheRate: null });
            }}
          >
            <X size={11} weight="bold" />
          </span>
        ) : (
          <CaretDown size={12} className="lg-pill-caret" />
        )}
      </button>

      {/* 4. Extra Filters Trigger Pill */}
      <button
        ref={moreBtnRef}
        type="button"
        className={`lg-pill${extraActiveCount > 0 ? " is-active" : ""}`}
        aria-expanded={openPop === "more"}
        aria-haspopup="dialog"
        onClick={() => togglePop("more")}
        title={zh ? "计费方式、置信度与评测配置筛选" : "Billing, confidence & benchmark filters"}
      >
        <span className="lg-pill-ic">
          <FunnelSimple size={14} />
        </span>
        <span className="lg-pill-val">{zh ? "筛选" : "Filters"}</span>
        {extraActiveCount > 0 && (
          <span className="lg-pill-plus">{extraActiveCount}</span>
        )}
      </button>

      {/* ==================== FLOATING WINDOW 1: MODELS ==================== */}
      <FloatingGlassWindow
        open={openPop === "models"}
        anchor={modelsBtnRef.current}
        width={512}
        maxHeight={430}
        alignRight
        ariaLabel={zh ? "选择模型" : "Select models"}
        onClose={closePop}
        triggerGroupRef={barRef}
      >
        <div className="lg-head">
          <label className="lg-search">
            <MagnifyingGlass size={14} />
            <input
              type="search"
              autoFocus
              value={modelSearch}
              onChange={(e) => setModelSearch(e.target.value)}
              placeholder={
                zh
                  ? "搜索模型或厂商（如 opus, neon, deepseek）…"
                  : "Search models or makers (e.g. opus, neon)…"
              }
              aria-label={zh ? "搜索模型" : "Search models"}
            />
            {modelSearch && (
              <button
                type="button"
                className="lg-search-clear"
                onClick={() => setModelSearch("")}
                aria-label={zh ? "清空搜索" : "Clear search"}
              >
                <X size={12} />
              </button>
            )}
          </label>
        </div>

        {state.models.length > 0 && (
          <div className="lg-picked-strip">
            <div className="lg-picked-chips">
              {state.models.map((slug) => {
                const name = modelCatalog.bySlugItem.get(slug)?.name ?? slug;
                return (
                  <button
                    key={slug}
                    type="button"
                    className="lg-chip"
                    onClick={() => toggleModel(slug)}
                    title={zh ? `移除 ${name}` : `Remove ${name}`}
                  >
                    <span>{name}</span>
                    <X size={11} />
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="lg-text-btn"
              onClick={() => onPatch({ models: [] })}
            >
              {zh ? "清空" : "Clear"}
            </button>
          </div>
        )}

        <div className="lg-columns" style={{ height: 340 }}>
          <div className="lg-rail" role="tablist" aria-label={zh ? "按模型厂商浏览" : "Browse by maker"}>
            <button
              type="button"
              role="tab"
              aria-selected={modelMaker === "all"}
              className={modelMaker === "all" ? "lg-rail-btn is-active" : "lg-rail-btn"}
              onClick={() => setModelMaker("all")}
            >
              <span className="lg-rail-name">{zh ? "全部厂商" : "All makers"}</span>
              <span className={`lg-rail-count${state.models.length > 0 ? " has-sel" : ""}`}>
                {state.models.length || modelCatalog.items.length}
              </span>
            </button>
            {modelCatalog.makerList.map(([maker, count]) => {
              const sel = makerSelectedCounts.get(maker) ?? 0;
              return (
                <button
                  key={maker}
                  type="button"
                  role="tab"
                  aria-selected={modelMaker === maker}
                  className={modelMaker === maker ? "lg-rail-btn is-active" : "lg-rail-btn"}
                  onClick={() => setModelMaker(maker)}
                >
                  <ProviderLogo provider={maker} size={15} />
                  <span className="lg-rail-name">{maker}</span>
                  <span className={`lg-rail-count${sel > 0 ? " has-sel" : ""}`}>
                    {sel > 0 ? sel : count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg-pane">
            <div className="lg-pane-bar">
              <span>
                {modelMaker === "all"
                  ? zh
                    ? `共 ${visibleModels.length} 款模型`
                    : `${visibleModels.length} models`
                  : `${modelMaker} · ${visibleModels.length}`}
              </span>
              {visibleModels.length > 0 && (
                <div className="lg-pane-actions">
                  <button
                    type="button"
                    className="lg-text-btn"
                    onClick={() => toggleBatchModels(visibleModels)}
                  >
                    {allVisibleModelsChecked
                      ? zh
                        ? "取消当前全选"
                        : "Deselect listed"
                      : zh
                        ? `全选当前 (${visibleModels.length})`
                        : `Select listed (${visibleModels.length})`}
                  </button>
                </div>
              )}
            </div>

            <div className="lg-list" role="listbox" aria-multiselectable="true">
              {visibleModels.length === 0 ? (
                <div className="gs-empty">
                  {zh ? "没有匹配的模型" : "No matching models"}
                </div>
              ) : (
                visibleModels.map((m) => {
                  const cheapest = cheapestByModel.get(m.slug) ?? 0;
                  return (
                    <ListOptionRow
                      key={m.slug}
                      value={m.slug}
                      checked={selectedModelsSet.has(m.slug)}
                      title={m.name}
                      sub={`${m.maker} · ${m.planCount}${zh ? " 个套餐/渠道" : " plans"}`}
                      meta={cheapest === 0 ? (zh ? "免费" : "Free") : `${zh ? "最低 " : ""}${price(cheapest)}`}
                      icon={<ProviderLogo provider={m.maker} size={20} />}
                      onlyLabel={zh ? "只看" : "Only"}
                      onToggle={toggleModel}
                      onOnly={onlyModel}
                    />
                  );
                })
              )}
            </div>
          </div>
        </div>
      </FloatingGlassWindow>

      {/* ==================== FLOATING WINDOW 2: PLANS / SUBSCRIPTIONS ==================== */}
      <FloatingGlassWindow
        open={openPop === "plans"}
        anchor={plansBtnRef.current}
        width={556}
        maxHeight={440}
        alignRight
        ariaLabel={zh ? "选择订阅或套餐" : "Select subscriptions or plans"}
        onClose={closePop}
        triggerGroupRef={barRef}
      >
        <div className="lg-head">
          <label className="lg-search">
            <MagnifyingGlass size={14} />
            <input
              type="search"
              autoFocus
              value={planSearch}
              onChange={(e) => setPlanSearch(e.target.value)}
              placeholder={
                zh
                  ? "搜订阅、套餐或渠道（如 max, pro, opencode）…"
                  : "Search subscriptions or channels…"
              }
              aria-label={zh ? "搜索订阅或套餐" : "Search plans"}
            />
            {planSearch && (
              <button
                type="button"
                className="lg-search-clear"
                onClick={() => setPlanSearch("")}
                aria-label={zh ? "清空搜索" : "Clear search"}
              >
                <X size={12} />
              </button>
            )}
          </label>

          {state.view !== "allowance" && (
            <div className="lg-seg" role="group" aria-label={zh ? "计费筛选" : "Billing scope"}>
              {(
                [
                  ["all", zh ? "全部" : "All"],
                  ["subscription", zh ? "订阅" : "Subs"],
                  ["metered", "API"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={planBillingScope === val ? "is-active" : undefined}
                  aria-pressed={planBillingScope === val}
                  onClick={() => setPlanBillingScope(val)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {state.plans.length > 0 && (
          <div className="lg-picked-strip">
            <div className="lg-picked-chips">
              {state.plans.map((plan) => {
                const disp = planCatalog.byPlanItem.get(plan)?.display ?? displayPlan(plan, state.lang);
                return (
                  <button
                    key={plan}
                    type="button"
                    className="lg-chip"
                    onClick={() => togglePlan(plan)}
                    title={zh ? `移除 ${disp}` : `Remove ${disp}`}
                  >
                    <span>{disp}</span>
                    <X size={11} />
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="lg-text-btn"
              onClick={() => onPatch({ plans: [] })}
            >
              {zh ? "清空" : "Clear"}
            </button>
          </div>
        )}

        <div className="lg-columns" style={{ height: 348 }}>
          <div className="lg-rail" role="tablist" aria-label={zh ? "按订阅渠道浏览" : "Browse by channel"}>
            <button
              type="button"
              role="tab"
              aria-selected={planChannel === "all"}
              className={planChannel === "all" ? "lg-rail-btn is-active" : "lg-rail-btn"}
              onClick={() => setPlanChannel("all")}
            >
              <span className="lg-rail-name">{zh ? "全部渠道" : "All channels"}</span>
              <span className={`lg-rail-count${state.plans.length > 0 ? " has-sel" : ""}`}>
                {state.plans.length || planCatalog.items.length}
              </span>
            </button>
            {planCatalog.channelList.map(([ch, stat]) => {
              const sel = channelSelectedCounts.get(ch) ?? 0;
              return (
                <button
                  key={ch}
                  type="button"
                  role="tab"
                  aria-selected={planChannel === ch}
                  className={planChannel === ch ? "lg-rail-btn is-active" : "lg-rail-btn"}
                  onClick={() => setPlanChannel(ch)}
                >
                  <i
                    className="gs-dot"
                    style={{ background: dotColors(colors[ch] ?? FALLBACK_COLOR, dark).fill }}
                  />
                  <span className="lg-rail-name">{ch}</span>
                  <span className={`lg-rail-count${sel > 0 ? " has-sel" : ""}`}>
                    {sel > 0 ? sel : stat.total}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg-pane">
            <div className="lg-pane-bar">
              <span>
                {planChannel === "all"
                  ? zh
                    ? `共 ${visiblePlans.length} 个套餐`
                    : `${visiblePlans.length} plans`
                  : `${planChannel} · ${visiblePlans.length}`}
              </span>
              {visiblePlans.length > 0 && (
                <div className="lg-pane-actions">
                  {visibleSubPlans.length > 0 && visibleApiPlans.length > 0 && (
                    <button
                      type="button"
                      className="lg-text-btn"
                      onClick={() => toggleBatchPlans(visibleSubPlans)}
                    >
                      {visibleSubPlans.every((p) => selectedPlansSet.has(p.plan))
                        ? zh
                          ? "取消订阅全选"
                          : "Deselect subs"
                        : zh
                          ? `全选订阅 (${visibleSubPlans.length})`
                          : `Select subs (${visibleSubPlans.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    className="lg-text-btn"
                    onClick={() => toggleBatchPlans(visiblePlans)}
                  >
                    {allVisiblePlansChecked
                      ? zh
                        ? "取消全选"
                        : "Deselect all"
                      : zh
                        ? `全选 (${visiblePlans.length})`
                        : `Select all (${visiblePlans.length})`}
                  </button>
                </div>
              )}
            </div>

            <div className="lg-list" role="listbox" aria-multiselectable="true">
              {visiblePlans.length === 0 ? (
                <div className="gs-empty">
                  {zh ? "没有匹配的订阅或套餐" : "No matching plans"}
                </div>
              ) : (
                <>
                  {visibleSubPlans.length > 0 && visibleApiPlans.length > 0 && (
                    <div className="lg-section-label">
                      {zh ? `订阅套餐 (${visibleSubPlans.length})` : `Subscriptions (${visibleSubPlans.length})`}
                    </div>
                  )}
                  {visibleSubPlans.map((p) => (
                    <ListOptionRow
                      key={p.plan}
                      value={p.plan}
                      checked={selectedPlansSet.has(p.plan)}
                      title={p.display}
                      sub={`${p.channel} · ${p.modelCount}${zh ? " 款模型" : " models"}`}
                      meta={formatPlanMeta(p)}
                      icon={
                        <i
                          className="gs-dot"
                          style={{ background: dotColors(colors[p.channel] ?? FALLBACK_COLOR, dark).fill }}
                        />
                      }
                      onlyLabel={zh ? "只看" : "Only"}
                      onToggle={togglePlan}
                      onOnly={onlyPlan}
                    />
                  ))}
                  {visibleSubPlans.length > 0 && visibleApiPlans.length > 0 && (
                    <div className="lg-section-label">
                      {zh ? `按量计费 API (${visibleApiPlans.length})` : `Metered APIs (${visibleApiPlans.length})`}
                    </div>
                  )}
                  {visibleApiPlans.map((p) => (
                    <ListOptionRow
                      key={p.plan}
                      value={p.plan}
                      checked={selectedPlansSet.has(p.plan)}
                      title={p.display}
                      sub={`${p.channel} · ${p.modelCount}${zh ? " 款模型" : " models"}`}
                      meta={formatPlanMeta(p)}
                      icon={
                        <i
                          className="gs-dot"
                          style={{ background: dotColors(colors[p.channel] ?? FALLBACK_COLOR, dark).fill }}
                        />
                      }
                      onlyLabel={zh ? "只看" : "Only"}
                      onToggle={togglePlan}
                      onOnly={onlyPlan}
                    />
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      </FloatingGlassWindow>

      {/* ==================== FLOATING WINDOW 3: CACHE HIT RATE STUDIO ==================== */}
      <FloatingGlassWindow
        open={openPop === "cache"}
        anchor={cacheBtnRef.current}
        width={368}
        maxHeight={360}
        alignRight
        className="lg-cache-pop"
        ariaLabel={zh ? "自定义缓存命中率" : "Customize cache hit rate"}
        onClose={closePop}
        triggerGroupRef={barRef}
      >
        <CacheRateSlider
          cacheRate={state.cacheRate}
          onChange={(cacheRate) => onPatch({ cacheRate })}
          adjustedCount={adjustedCount}
          totalCount={totalCount}
          conventions={activeData.conventions}
          lang={state.lang}
        />
      </FloatingGlassWindow>

      {/* ==================== FLOATING WINDOW 4: EXTRA FILTERS ==================== */}
      <FloatingGlassWindow
        open={openPop === "more"}
        anchor={moreBtnRef.current}
        width={356}
        maxHeight={440}
        alignRight
        className="lg-more-pop"
        ariaLabel={zh ? "更多筛选条件" : "More filters"}
        onClose={closePop}
        triggerGroupRef={barRef}
      >
        {EXTRA_KEYS.map((k) => (
          <div key={k} className="lg-more-group">
            <div className="lg-more-head">
              <span>{extraTitles[k][zh ? 1 : 0]}</span>
              {state[k].length > 0 && (
                <button
                  type="button"
                  className="lg-text-btn"
                  onClick={() => onPatch({ [k]: [] })}
                >
                  {zh ? "清除" : "Clear"}
                </button>
              )}
            </div>
            <div className="lg-more-pills">
              {opts[k].map((v) => {
                const active = state[k].includes(v);
                return (
                  <button
                    key={v}
                    type="button"
                    className={active ? "lg-filter-chip is-active" : "lg-filter-chip"}
                    aria-pressed={active}
                    onClick={() => onToggleFilter(k, v)}
                  >
                    {formatExtraValue(k, v, state.lang)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div className="lg-more-foot">
          <button
            type="button"
            className="lg-filter-chip"
            onClick={() => {
              setOpenPop(null);
              onOpenExactModal();
            }}
          >
            <CheckSquare size={14} />
            {zh
              ? `逐点精细勾选 (${selectedCount}/${totalCount})`
              : `Exact points (${selectedCount}/${totalCount})`}
          </button>
          {hasAnyFilter && (
            <button
              type="button"
              className="lg-text-btn"
              onClick={() => {
                onResetAll();
                setOpenPop(null);
              }}
            >
              {zh ? "重置全部" : "Reset all"}
            </button>
          )}
        </div>
      </FloatingGlassWindow>
    </div>
  );
});
