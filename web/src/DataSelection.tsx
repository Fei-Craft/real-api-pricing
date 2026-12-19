import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowCounterClockwise, CaretDown, CaretRight, MagnifyingGlass, Scales, SidebarSimple, SlidersHorizontal, X } from "@phosphor-icons/react";
import type { Point, State } from "./types";
import ProviderLogo from "./ProviderLogo";
import {
  filterChoices,
  newComparisonIds,
  selectionGroups,
  selectionScope,
  toggleChoices,
  type Choice,
  type Dimension,
} from "./selection";

const dimensions = ["models", "plans", "selected"] as const;

const initialPane = { query: "", toggledGroups: [] as string[] };
type Pane = typeof initialPane;
const AUTO_EXPAND_LIMIT = 10;

function BatchCheck({ label, choices, chosen, toggle }: {
  label: string;
  choices: Choice[];
  chosen: Set<string>;
  toggle: (choices: Choice[]) => void;
}) {
  const count = choices.filter((c) => chosen.has(c.id)).length;
  return (
    <input type="checkbox" aria-label={label} disabled={!choices.length}
      checked={count > 0 && count === choices.length}
      ref={(el) => { if (el) el.indeterminate = count > 0 && count < choices.length; }}
      onChange={() => toggle(choices)} />
  );
}

export default function DataSelection({
  points, allPoints, matches, state, patch, reset, more, extraCount, onDone, onCollapse, resultCount,
}: {
  points: Point[];
  allPoints: Point[];
  matches: Point[];
  state: State;
  patch: (update: Partial<State>) => void;
  reset: () => void;
  more: () => void;
  extraCount: number;
  onDone?: () => void;
  onCollapse?: () => void;
  resultCount: number;
}) {
  const zh = state.lang === "zh";
  const labels = zh ? { models: "模型", plans: "套餐", selected: "组合" }
    : { models: "Models", plans: "Plans", selected: "Points" };
  const [tab, setTab] = useState<Dimension>(
    state.selected !== null ? "selected" : state.plans.length && !state.models.length ? "plans" : "models",
  );
  const [panes, setPanes] = useState<Partial<Record<Dimension, Pane>>>({});
  const [only, setOnly] = useState(false);
  const [review, setReview] = useState(initialPane);
  const list = useRef<HTMLDivElement>(null);
  const scroll = useRef<Partial<Record<Dimension, number>>>({});
  const selection = state[tab];
  const chosen = useMemo(() => new Set(selection), [selection]);
  const selectedOnly = only && chosen.size > 0;
  const { query, toggledGroups } = selectedOnly ? review : panes[tab] ?? initialPane;
  const updatePane = (next: Pane) => {
    if (selectedOnly) setReview(next);
    else setPanes((prev) => ({ ...prev, [tab]: next }));
  };
  const search = (query: string) => {
    updatePane({ query, toggledGroups: [] });
    if (!selectedOnly) scroll.current[tab] = 0;
    if (list.current) list.current.scrollTop = 0;
  };
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    el.scrollTop = selectedOnly ? 0 : scroll.current[tab] ?? 0;
  }, [tab, selectedOnly]);

  // Review always includes earlier choices, even outside the current filters.
  const catalog = useMemo(() => {
    const scope = selectedOnly ? allPoints : selectionScope(points, tab, state.models, state.plans);
    return selectionGroups(scope, tab, state.lang);
  }, [points, allPoints, tab, selectedOnly, state.models, state.plans, state.lang]);
  const hasSelection = state.selected !== null || state.models.length > 0 || state.plans.length > 0;
  const pending = hasSelection ? newComparisonIds(matches, state.picked, state.selected) : [];
  const groups = filterChoices(catalog, query, selectedOnly ? chosen : null);
  const listed = groups.flatMap((g) => g.choices);
  const searching = /[^,，\s]/.test(query);
  const expandByDefault = searching || selectedOnly || groups.length === 1 || listed.length <= AUTO_EXPAND_LIMIT;
  const scope = searching ? (zh ? "匹配项" : "Matches") : selectedOnly
    ? (zh ? "已选项" : "Selected") : zh ? "全部" + labels[tab] : "All " + labels[tab].toLowerCase();
  const placeholder = tab === "models" ? (zh ? "搜索模型或厂商" : "Search models or makers")
    : tab === "plans" ? (zh ? "搜索套餐或渠道" : "Search plans or channels")
    : (zh ? "搜索模型、套餐或渠道" : "Search models, plans or channels");

  const change = (ids: string[]) => {
    // An empty exact selection is a valid shared state. Clearing the
    // restriction (null) is a separate action.
    patch({ [tab]: ids });
    if (!ids.length) setOnly(false);
  };
  const toggle = (choices: Choice[]) => change(toggleChoices(chosen, choices));
  const clear = () => {
    patch({ [tab]: tab === "selected" ? null : [] });
    setOnly(false);
  };
  const switchTab = (next: Dimension) => {
    if (next === tab) return;
    setTab(next);
    setOnly(false);
  };
  const resetSelection = () => {
    reset();
    setPanes({});
    setOnly(false);
    scroll.current = {};
    if (list.current) list.current.scrollTop = 0;
  };
  const collapseLabel = zh ? "收起数据选择" : "Collapse data selection";
  const resetLabel = zh ? "重置全部筛选" : "Reset all filters";
  return (
    <aside className="selection" aria-label={zh ? "数据选择" : "Data selection"}>
      <div className="selection-title">
        <h2>{zh ? "数据选择" : "Data selection"}</h2>
        <button className="icon-button" aria-label={resetLabel} title={resetLabel}
          onClick={resetSelection}>
          <ArrowCounterClockwise size={18} />
        </button>
        {onCollapse && <button className="icon-button" aria-label={collapseLabel} title={collapseLabel} onClick={onCollapse}>
          <SidebarSimple size={19} />
        </button>}
      </div>
      <div className="segmented selection-tabs" role="group" aria-label={zh ? "选择维度" : "Select by"}>
        {dimensions.map((key) => (
          <button key={key} aria-pressed={tab === key} onClick={() => switchTab(key)}>
            {labels[key]}{!!state[key]?.length && <b>{state[key]?.length}</b>}
          </button>
        ))}
      </div>
      <div className="search selection-search">
        <MagnifyingGlass size={17} />
        <input type="search" placeholder={placeholder} aria-label={placeholder} value={query}
          onChange={(e) => search(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text");
            if (!/[\r\n\t]/.test(pasted)) return;
            e.preventDefault();
            const input = e.currentTarget;
            input.setRangeText(pasted.trim().replace(/[\r\n\t]+/g, ", "), input.selectionStart ?? 0,
              input.selectionEnd ?? 0, "end");
            search(input.value);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Escape" && query) {
              e.preventDefault();
              search("");
            }
            if (e.key === "Enter" && searching && listed.length && !selectedOnly) {
              e.preventDefault();
              change(toggleChoices(chosen, listed, "add"));
              e.currentTarget.select();
            }
          }} />
        {query && <button className="icon-button" aria-label={zh ? "清空搜索" : "Clear search"}
          onClick={() => search("")}><X size={14} /></button>}
      </div>
      {searching && !selectedOnly && <small>
        {zh ? "逗号或换行分隔，回车追加全部匹配项" : "Separate by commas or lines. Enter adds all matches."}
      </small>}
      {tab === "selected" && !searching && !selectedOnly && (
        <small>{zh ? "勾选具体套餐，可跨模型多选" : "Pick individual plans across models"}</small>
      )}
      <div className="selection-batch">
        <label>
          <BatchCheck label={scope} choices={listed} chosen={chosen} toggle={toggle} />
          {scope} <span>{listed.length}</span>
        </label>
        {chosen.size > 0 && <button aria-pressed={selectedOnly} onClick={() => { setOnly(!selectedOnly); setReview(initialPane); }}>
          {selectedOnly ? (zh ? "显示全部" : "Show all") : (zh ? "只看已选" : "Selected only")}
        </button>}
        {(chosen.size > 0 || (tab === "selected" && state.selected !== null)) &&
          <button onClick={clear}>{zh ? "清除" : "Clear"}</button>}
      </div>
      <div
        className="selection-list"
        ref={list}
        onScroll={(e) => {
          if (!selectedOnly) scroll.current[tab] = e.currentTarget.scrollTop;
        }}
      >
        {groups.map((group) => {
          const { id, name, logo, choices } = group;
          const singlePair = tab === "selected" && choices.length === 1;
          const open = expandByDefault !== toggledGroups.includes(id);
          const count = choices.filter((c) => chosen.has(c.id)).length;
          return (
            <div key={id} className="selection-group">
              {!singlePair && <div className="selection-row">
                <label><BatchCheck label={name} choices={choices} chosen={chosen} toggle={toggle} /></label>
                <button aria-expanded={open} onClick={() => updatePane({
                  query,
                  toggledGroups: toggledGroups.includes(id)
                    ? toggledGroups.filter((key) => key !== id) : [...toggledGroups, id],
                })}>
                  <ProviderLogo provider={logo} size={22} />
                  <strong>{name}</strong>
                  <span>{count > 0 && count + "/"}{choices.length}</span>
                  {open ? <CaretDown size={14} /> : <CaretRight size={14} />}
                </button>
              </div>}
              {(singlePair || open) && choices.map((choice) => (
                <div className={singlePair ? "selection-item single-pair" : "selection-item"} key={choice.id}>
                  <label>
                    <input type="checkbox" checked={chosen.has(choice.id)}
                      aria-label={`${name} · ${choice.name}`} onChange={() => toggle([choice])} />
                    {singlePair && <ProviderLogo provider={logo} size={22} />}
                    <span>
                      {singlePair && <strong>{name}</strong>}
                      {singlePair ? <small>{choice.name}</small> : choice.name}
                      {choice.meta && <small>{choice.meta}</small>}
                    </span>
                  </label>
                  <button onClick={() => change([choice.id])}
                    aria-label={`${zh ? "只选" : "Only"} ${name} · ${choice.name}`}>{zh ? "只选" : "Only"}</button>
                </div>
              ))}
            </div>
          );
        })}
        {!listed.length && <p>{zh ? "没有匹配项" : "No matches"}</p>}
      </div>
      {hasSelection && matches.length > 0 && (
        <button className="compare-selection" disabled={!pending.length} onClick={() => {
          patch({ picked: [...state.picked, ...pending] });
          onDone?.();
        }}>
          <Scales size={17} />
          {pending.length
            ? (zh ? `加入对比 · ${pending.length} 组` : `Add to comparison · ${pending.length}`)
            : (zh ? "已全部加入对比" : "All in comparison")}
        </button>
      )}
      <button className="selection-more" onClick={more}>
        <SlidersHorizontal size={18} />{zh ? "更多筛选" : "More filters"}
        {extraCount > 0 && <b>{extraCount}</b>}<CaretRight size={14} />
      </button>
      {onDone && <div className="selection-footer">
        <button onClick={resetSelection}>{zh ? "重置全部" : "Reset all"}</button>
        <button className="selection-done" onClick={onDone}>
          {zh ? "查看结果" : "Show results"} · {resultCount}
        </button>
      </div>}
    </aside>
  );
}
