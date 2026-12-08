import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";
import { CaretDown, Check, MagnifyingGlass, X } from "@phosphor-icons/react";
import "./glass.css";

export interface GlassOption {
  value: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
  disabled?: boolean;
  /** Extra keywords matched by search (slug, manufacturer, plan_en, etc.). */
  searchText?: string;
}
export interface GlassGroup {
  label: string;
  icon?: ReactNode;
  /** Ungrouped lists use a single group with label "". */
  options: GlassOption[];
}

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

/** Fixed box under the anchor, flipping above when the space below is tight. */
function place(anchor: HTMLElement, minWidth = 240, maxMenuHeight = 320): Box {
  const r = anchor.getBoundingClientRect();
  const margin = 8;
  const width = Math.min(Math.max(r.width, minWidth), window.innerWidth - margin * 2);
  const left = Math.min(
    Math.max(margin, r.left),
    Math.max(margin, window.innerWidth - width - margin),
  );
  const below = window.innerHeight - r.bottom - margin;
  const above = below < Math.min(260, maxMenuHeight);
  const space = Math.max(120, above ? r.top - margin : below);
  const base = { left, width, maxHeight: Math.min(maxMenuHeight, space) };
  return above
    ? { ...base, bottom: window.innerHeight - r.top + 4 }
    : { ...base, top: r.bottom + 4 };
}

/**
 * Anchored popup rendered as a top-layer popover (`popover="manual"`), so
 * overflow containers can never clip it. The element is portaled to the
 * nearest ancestor <dialog> when there is one — while a modal dialog is open
 * the rest of the document is inert, so the popup must live inside it to
 * receive pointer input — and to <body> otherwise. Either way the popup sits
 * outside any wrapping <label>, so option clicks cannot re-activate it.
 */
function Popup({
  open,
  anchor,
  popRef,
  minWidth = 240,
  maxMenuHeight = 320,
  children,
}: {
  open: boolean;
  anchor: HTMLElement | null;
  popRef: RefObject<PopoverDiv | null>;
  minWidth?: number;
  maxMenuHeight?: number;
  children: ReactNode;
}) {
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const el = popRef.current;
    if (!open || !el || !anchor) return;
    el.setAttribute("popover", "manual");
    try {
      el.showPopover?.();
    } catch {
      /* Already showing, or no Popover support — fixed position still applies. */
    }
    const update = () => setBox(place(anchor, minWidth, maxMenuHeight));
    const onScroll = (e: Event) => {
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
        /* Closing an already-removed popover throws. */
      }
    };
  }, [open, anchor, popRef, minWidth, maxMenuHeight]);
  if (!open || !anchor) return null;
  return createPortal(
    <div
      ref={popRef}
      className="gs-pop"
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
    anchor.closest("dialog") ?? document.body,
  );
}

/**
 * Dismiss an open popup on outside pointerdown, Tab or Esc. Esc is prevented
 * and stopped so a parent <dialog> never sees it — a dialog's cancel is this
 * keydown's default action. `refocus` is true only for Esc.
 */
function useDismiss(
  open: boolean,
  inside: (node: Node) => boolean,
  onDismiss: (refocus: boolean) => void,
) {
  const cb = useRef({ inside, onDismiss });
  cb.current = { inside, onDismiss };
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!cb.current.inside(e.target as Node)) cb.current.onDismiss(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cb.current.onDismiss(true);
      } else if (e.key === "Tab") {
        cb.current.onDismiss(false);
      }
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
}

/** Scrolls the active option into view whenever it changes. */
function useScrollActive(open: boolean, active: number, id: string) {
  useEffect(() => {
    if (open && active >= 0)
      document.getElementById(`${id}-o${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id]);
}

/** Enabled option `dir` steps from `active`, wrapping around; disabled skipped. */
function nextActive(options: GlassOption[], active: number, dir: number): number {
  if (!options.length) return -1;
  let i = active;
  for (let n = 0; n < options.length; n++) {
    i = (i + dir + options.length) % options.length;
    if (!options[i].disabled) return i;
  }
  return active;
}

function Option({
  option,
  index,
  id,
  active,
  selected,
  onActive,
  onPick,
}: {
  option: GlassOption;
  index: number;
  id: string;
  active: boolean;
  selected: boolean;
  onActive: (i: number) => void;
  onPick: (o: GlassOption) => void;
}) {
  return (
    <div
      id={`${id}-o${index}`}
      role="option"
      aria-selected={selected}
      aria-disabled={option.disabled || undefined}
      className={`gs-opt${active ? " is-active" : ""}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onPick(option)}
      onMouseMove={() => {
        if (!active && !option.disabled) onActive(index);
      }}
    >
      {option.icon && <span className="gs-ic">{option.icon}</span>}
      <span className="gs-label">{option.label}</span>
      {selected && <Check className="gs-check" size={14} weight="bold" aria-hidden="true" />}
      {option.hint && <span className="gs-hint">{option.hint}</span>}
    </div>
  );
}

/**
 * Button-triggered single select. The trigger looks like the site's inputs;
 * the popup is a top-layer glass listbox with optional type-to-filter.
 */
export function GlassSelect({
  value,
  groups,
  onChange,
  placeholder,
  ariaLabel,
  disabled = false,
  searchable = false,
  searchPlaceholder,
  emptyText = "No matches",
  className,
}: {
  value: string;
  groups: GlassGroup[];
  onChange: (v: string) => void;
  placeholder: string;
  ariaLabel: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<PopoverDiv>(null);
  const id = useId();

  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      q
        ? groups
            .map((g) => ({
              ...g,
              options: g.options.filter(
                (o) =>
                  o.label.toLowerCase().includes(q) ||
                  (o.hint ?? "").toLowerCase().includes(q) ||
                  g.label.toLowerCase().includes(q),
              ),
            }))
            .filter((g) => g.options.length > 0)
        : groups,
    [groups, q],
  );
  const visible = useMemo(() => filtered.flatMap((g) => g.options), [filtered]);
  const indexOf = useMemo(() => new Map(visible.map((o, i) => [o, i])), [visible]);
  const current = useMemo(
    () => groups.flatMap((g) => g.options).find((o) => o.value === value),
    [groups, value],
  );

  const openIt = () => {
    if (disabled) return;
    setQuery("");
    setOpen(true);
  };
  useDismiss(
    open,
    (n) => !!(rootRef.current?.contains(n) || popRef.current?.contains(n)),
    (refocus) => {
      setOpen(false);
      if (refocus) triggerRef.current?.focus();
    },
  );

  // A fresh (or re-filtered) list highlights the selection, else its first option.
  useEffect(() => {
    if (!open) return;
    const sel = q ? -1 : visible.findIndex((o) => o.value === value && !o.disabled);
    setActive(sel >= 0 ? sel : visible.findIndex((o) => !o.disabled));
  }, [open, visible, q, value]);
  useScrollActive(open, active, id);

  const pick = (o: GlassOption) => {
    if (o.disabled) return;
    onChange(o.value);
    setOpen(false);
    triggerRef.current?.focus();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        openIt();
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((a) => nextActive(visible, a, 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((a) => nextActive(visible, a, -1));
        break;
      case "Home":
        e.preventDefault();
        setActive(visible.findIndex((o) => !o.disabled));
        break;
      case "End":
        e.preventDefault();
        for (let i = visible.length - 1; i >= 0; i--)
          if (!visible[i].disabled) {
            setActive(i);
            break;
          }
        break;
      case "Enter":
        if (active >= 0 && visible[active]) {
          e.preventDefault();
          pick(visible[active]);
        }
        break;
    }
  };

  return (
    <span className={`gs${className ? ` ${className}` : ""}`} ref={rootRef} onKeyDown={onKeyDown}>
      <button
        type="button"
        ref={triggerRef}
        className={`gs-trigger${current ? "" : " is-empty"}`}
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open && active >= 0 ? `${id}-o${active}` : undefined}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openIt())}
      >
        <span className="gs-value">
          {current?.icon}
          {current ? current.label : placeholder}
        </span>
        <CaretDown className="gs-chevron" size={14} aria-hidden="true" />
      </button>
      <Popup open={open} anchor={triggerRef.current} popRef={popRef}>
        {searchable && (
          <div className="gs-search">
            <MagnifyingGlass size={13} aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder ?? ariaLabel}
              aria-controls={`${id}-list`}
              aria-activedescendant={open && active >= 0 ? `${id}-o${active}` : undefined}
            />
          </div>
        )}
        <div className="gs-list" role="listbox" id={`${id}-list`} aria-label={ariaLabel}>
          {visible.length === 0 && <div className="gs-empty">{emptyText}</div>}
          {filtered.map((g, gi) => (
            <div
              key={g.label || gi}
              role={g.label ? "group" : undefined}
              aria-label={g.label || undefined}
            >
              {g.label !== "" && (
                <div className="gs-group" aria-hidden="true">
                  {g.icon}
                  {g.label}
                </div>
              )}
              {g.options.map((o) => (
                <Option
                  key={o.value}
                  option={o}
                  index={indexOf.get(o)!}
                  id={id}
                  active={indexOf.get(o) === active}
                  selected={o.value === value}
                  onActive={setActive}
                  onPick={pick}
                />
              ))}
            </div>
          ))}
        </div>
      </Popup>
    </span>
  );
}

/**
 * Free-text input with an optional glass list. Typing filters; the chevron
 * shows the full list. Text matching no option is kept as-is.
 */
export function GlassCombobox({
  value,
  onChange,
  options,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: GlassOption[];
  placeholder?: string;
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLSpanElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popRef = useRef<PopoverDiv>(null);
  const id = useId();

  const q = value.trim().toLowerCase();
  const shown = useMemo(
    () =>
      full || !q
        ? options
        : options.filter(
            (o) =>
              o.value.toLowerCase().includes(q) || o.label.toLowerCase().includes(q),
          ),
    [options, full, q],
  );
  const indexOf = useMemo(() => new Map(shown.map((o, i) => [o, i])), [shown]);
  // Text that matches nothing keeps the list closed; the text itself stays.
  const listOpen = open && shown.length > 0;

  useDismiss(
    listOpen,
    (n) => !!(rootRef.current?.contains(n) || popRef.current?.contains(n)),
    (refocus) => {
      setOpen(false);
      setFull(false);
      if (refocus) inputRef.current?.focus();
    },
  );

  // The current value's exact match is highlighted first, else the top option.
  useEffect(() => {
    if (!listOpen) return;
    const sel = shown.findIndex((o) => o.value === value);
    setActive(sel >= 0 ? sel : 0);
  }, [listOpen, shown, value]);
  useScrollActive(listOpen, active, id);

  const pick = (o: GlassOption) => {
    if (o.disabled) return;
    onChange(o.value);
    setOpen(false);
    setFull(false);
    inputRef.current?.focus();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!listOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setFull(true);
        setOpen(true);
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((a) => nextActive(shown, a, 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((a) => nextActive(shown, a, -1));
        break;
      case "Home":
        e.preventDefault();
        setActive(shown.findIndex((o) => !o.disabled));
        break;
      case "End":
        e.preventDefault();
        for (let i = shown.length - 1; i >= 0; i--)
          if (!shown[i].disabled) {
            setActive(i);
            break;
          }
        break;
      case "Enter":
        if (active >= 0 && shown[active]) {
          e.preventDefault();
          pick(shown[active]);
        }
        break;
    }
  };

  return (
    <span className="gs gs-combo" ref={rootRef} onKeyDown={onKeyDown}>
      <div className={`gs-field${listOpen ? " is-open" : ""}`} ref={fieldRef}>
        <input
          ref={inputRef}
          value={value}
          role="combobox"
          aria-expanded={listOpen}
          aria-controls={listOpen ? `${id}-list` : undefined}
          aria-activedescendant={listOpen && active >= 0 ? `${id}-o${active}` : undefined}
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-label={ariaLabel}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => {
            onChange(e.target.value);
            setFull(false);
            setOpen(true);
          }}
        />
        <button
          type="button"
          className="gs-combo-btn"
          tabIndex={-1}
          aria-label={ariaLabel}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (open && full) {
              setOpen(false);
              setFull(false);
            } else {
              setFull(true);
              setOpen(true);
            }
            inputRef.current?.focus();
          }}
        >
          <CaretDown className="gs-chevron" size={14} aria-hidden="true" />
        </button>
      </div>
      <Popup open={listOpen} anchor={fieldRef.current} popRef={popRef}>
        <div className="gs-list" role="listbox" id={`${id}-list`} aria-label={ariaLabel}>
          {shown.map((o) => (
            <Option
              key={o.value}
              option={o}
              index={indexOf.get(o)!}
              id={id}
              active={indexOf.get(o) === active}
              selected={o.value === value}
              onActive={setActive}
              onPick={pick}
            />
          ))}
        </div>
      </Popup>
    </span>
  );
}

/**
 * Searchable grouped multi-select in the same top-layer glass surface.
 * Clicking an option toggles it without closing the popup; clicking a group
 * header toggles the whole group; hovering reveals a one-click "Only" action.
 */
export function GlassMultiSelect({
  values,
  groups,
  onChange,
  label,
  placeholder,
  ariaLabel,
  searchPlaceholder,
  emptyText = "No matches",
  zh = false,
  icon,
  footer,
  className,
}: {
  values: string[];
  groups: GlassGroup[];
  onChange: (next: string[]) => void;
  label: string;
  placeholder: string;
  ariaLabel: string;
  searchPlaceholder: string;
  emptyText?: string;
  zh?: boolean;
  icon?: ReactNode;
  footer?: (close: () => void) => ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<PopoverDiv>(null);
  const id = useId();

  const selectedSet = useMemo(() => new Set(values), [values]);
  const allOptions = useMemo(() => groups.flatMap((g) => g.options), [groups]);
  const optionByValue = useMemo(
    () => new Map(allOptions.map((o) => [o.value, o])),
    [allOptions],
  );
  const tokens = useMemo(
    () => query.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [query],
  );
  const filtered = useMemo(
    () =>
      tokens.length
        ? groups
            .map((g) => ({
              ...g,
              options: g.options.filter((o) => {
                const hay = `${o.label} ${o.hint ?? ""} ${o.searchText ?? ""} ${g.label}`.toLowerCase();
                return tokens.every((tk) => hay.includes(tk));
              }),
            }))
            .filter((g) => g.options.length > 0)
        : groups,
    [groups, tokens],
  );
  const visibleOptions = useMemo(
    () => filtered.flatMap((g) => g.options),
    [filtered],
  );

  useDismiss(
    open,
    (n) => !!(rootRef.current?.contains(n) || popRef.current?.contains(n)),
    (refocus) => {
      setOpen(false);
      if (refocus) triggerRef.current?.focus();
    },
  );

  const toggle = (val: string) => {
    onChange(
      selectedSet.has(val)
        ? values.filter((v) => v !== val)
        : [...values, val],
    );
  };
  const toggleGroup = (opts: GlassOption[]) => {
    const vals = opts.filter((o) => !o.disabled).map((o) => o.value);
    const allSelected = vals.length > 0 && vals.every((v) => selectedSet.has(v));
    if (allSelected) {
      const drop = new Set(vals);
      onChange(values.filter((v) => !drop.has(v)));
    } else {
      const next = [...values];
      for (const v of vals) if (!selectedSet.has(v)) next.push(v);
      onChange(next);
    }
  };
  const selectVisible = () => {
    const next = [...values];
    for (const o of visibleOptions)
      if (!o.disabled && !selectedSet.has(o.value)) next.push(o.value);
    onChange(next);
  };

  const firstSelected = values.length ? optionByValue.get(values[0]) : undefined;
  const triggerText =
    values.length === 0
      ? placeholder
      : values.length === 1 && firstSelected
        ? firstSelected.label
        : firstSelected
          ? `${firstSelected.label} +${values.length - 1}`
          : zh
            ? `已选 ${values.length} 项`
            : `${values.length} selected`;

  return (
    <span className={`gs gs-multi${className ? ` ${className}` : ""}`} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className={`gs-trigger gs-multi-trigger${values.length ? " has-selection" : ""}`}
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        onClick={() => {
          if (!open) setQuery("");
          setOpen((o) => !o);
        }}
      >
        <span className="gs-value">
          {values.length === 1 && firstSelected?.icon ? firstSelected.icon : icon}
          <span className="gs-multi-prefix">{label}</span>
          <span className="gs-multi-summary">{triggerText}</span>
        </span>
        {values.length > 0 ? (
          <span
            role="button"
            tabIndex={-1}
            className="gs-clear"
            aria-label={zh ? `清空${label}` : `Clear ${label}`}
            title={zh ? "清空" : "Clear"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onChange([]);
            }}
          >
            <X size={12} weight="bold" />
          </span>
        ) : (
          <CaretDown className="gs-chevron" size={14} aria-hidden="true" />
        )}
      </button>
      <Popup open={open} anchor={triggerRef.current} popRef={popRef} minWidth={320} maxMenuHeight={420}>
        <div className="gs-search">
          <MagnifyingGlass size={13} aria-hidden="true" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
          {query && (
            <button
              type="button"
              className="gs-search-clear"
              aria-label={zh ? "清空搜索" : "Clear search"}
              onClick={() => setQuery("")}
            >
              <X size={12} />
            </button>
          )}
        </div>
        <div className="gs-multi-bar">
          <span>
            {values.length
              ? zh
                ? `已选 ${values.length} 项`
                : `${values.length} selected`
              : zh
                ? `全部 (${allOptions.length})`
                : `All (${allOptions.length})`}
          </span>
          {tokens.length > 0 && visibleOptions.length > 0 && (
            <button type="button" onClick={selectVisible}>
              {zh ? `全选匹配 (${visibleOptions.length})` : `Select matches (${visibleOptions.length})`}
            </button>
          )}
          {values.length > 0 && (
            <button type="button" onClick={() => onChange([])}>
              {zh ? "清空" : "Clear"}
            </button>
          )}
        </div>
        <div className="gs-list" role="listbox" aria-multiselectable="true" id={`${id}-list`} aria-label={ariaLabel}>
          {visibleOptions.length === 0 && <div className="gs-empty">{emptyText}</div>}
          {filtered.map((g, gi) => {
            const gCount = g.options.filter((o) => selectedSet.has(o.value)).length;
            const gAll = g.options.length > 0 && gCount === g.options.length;
            return (
              <div key={g.label || gi} role={g.label ? "group" : undefined} aria-label={g.label || undefined}>
                {g.label !== "" && (
                  <button
                    type="button"
                    className="gs-group gs-group-btn"
                    onClick={() => toggleGroup(g.options)}
                    title={
                      gAll
                        ? zh
                          ? `取消全选 ${g.label}`
                          : `Deselect all ${g.label}`
                        : zh
                          ? `全选 ${g.label}`
                          : `Select all ${g.label}`
                    }
                  >
                    {g.icon}
                    <span>{g.label}</span>
                    <span className="gs-group-count">
                      {gCount > 0 ? `${gCount}/${g.options.length}` : g.options.length}
                    </span>
                  </button>
                )}
                {g.options.map((o) => {
                  const checked = selectedSet.has(o.value);
                  return (
                    <div
                      key={o.value}
                      role="option"
                      aria-selected={checked}
                      className={`gs-opt gs-multi-opt${checked ? " is-checked" : ""}`}
                      onClick={() => toggle(o.value)}
                    >
                      <span className={`gs-box${checked ? " is-checked" : ""}`} aria-hidden="true">
                        {checked && <Check size={11} weight="bold" />}
                      </span>
                      {o.icon && <span className="gs-ic">{o.icon}</span>}
                      <span className="gs-label">{o.label}</span>
                      {o.hint && <span className="gs-hint">{o.hint}</span>}
                      <button
                        type="button"
                        className="gs-only"
                        onClick={(e) => {
                          e.stopPropagation();
                          onChange([o.value]);
                        }}
                        title={zh ? `只看 ${o.label}` : `Show only ${o.label}`}
                      >
                        {zh ? "只看" : "Only"}
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        {footer && <div className="gs-multi-foot">{footer(() => setOpen(false))}</div>}
      </Popup>
    </span>
  );
}
