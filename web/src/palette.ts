import palette from "../../config/channel-colors.json";

/** Channel colours shared with the Python charts (config/channel-colors.json). */
export const channelColors: Record<string, string> = palette.colors;
export const FALLBACK_COLOR = palette.fallback;
export const FRONTIER_COLOR = palette.frontier;

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hex = (c: number[]) =>
  "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
/** Blend `a` towards `b` by `t` (0..1) in sRGB. */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return hex(x.map((v, i) => v + (y[i] - v) * t));
}
/** WCAG relative luminance. */
export function luminance(color: string): number {
  const [r, g, b] = rgb(color).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** Ink (near-black or white) with the higher WCAG contrast on `background`. */
export function readableInk(background: string): string {
  const l = luminance(background);
  return contrast(l, luminance("#16191d")) >= contrast(l, 1) ? "#16191d" : "#ffffff";
}

/**
 * Scatter dot fill + outline. Light mode outlines each dot in a darker shade
 * of its own hue so pale channels (StepFun, Cursor, the pastel tints) stay
 * legible on white; dark mode lifts the outline instead. Zhipu's black turns
 * to ink-white on a dark surface, its natural inverse.
 */
export function dotColors(color: string, dark: boolean) {
  const fill = dark && luminance(color) < 0.03 ? "#E6E8EB" : color;
  return {
    fill,
    stroke: dark ? mix(fill, "#ffffff", 0.35) : mix(fill, "#000000", luminance(fill) > 0.5 ? 0.38 : 0.24),
  };
}

export type MarkerKind =
  | "circle"
  | "square"
  | "diamond"
  | "triangle-up"
  | "triangle-down"
  | "cross"
  | "x"
  | "pentagon"
  | "hexagon"
  | "star"
  | "ring"
  | "square-ring"
  | "diamond-ring"
  | "triangle-left"
  | "triangle-right"
  | "pill-h"
  | "pill-v"
  | "bowtie"
  | "shield";

export interface ChannelMarker {
  kind: MarkerKind;
  hollow?: boolean;
}

export const CHANNEL_MARKERS: readonly ChannelMarker[] = [
  { kind: "circle" },
  { kind: "square" },
  { kind: "diamond" },
  { kind: "triangle-up" },
  { kind: "triangle-down" },
  { kind: "cross" },
  { kind: "x" },
  { kind: "pentagon" },
  { kind: "hexagon" },
  { kind: "star" },
  { kind: "ring", hollow: true },
  { kind: "square-ring", hollow: true },
  { kind: "diamond-ring", hollow: true },
  { kind: "triangle-left" },
  { kind: "triangle-right" },
  { kind: "pill-h" },
  { kind: "pill-v" },
  { kind: "bowtie" },
  { kind: "shield" },
] as const;

const KNOWN_CHANNEL_MARKERS: Record<string, ChannelMarker> = Object.fromEntries(
  Object.keys(palette.colors).map((ch, i) => [
    ch,
    CHANNEL_MARKERS[i % CHANNEL_MARKERS.length],
  ]),
);

/** Deterministic non-color marker shape for an access channel. */
export function channelMarker(channel: string): ChannelMarker {
  const known = KNOWN_CHANNEL_MARKERS[channel];
  if (known) return known;
  let hash = 2166136261;
  for (let i = 0; i < channel.length; i++) {
    hash ^= channel.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return CHANNEL_MARKERS[(hash >>> 0) % CHANNEL_MARKERS.length];
}

const f = (n: number) => Number(n.toFixed(2));

function regularPoly(cx: number, cy: number, r: number, sides: number, startDeg: number): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const a = ((startDeg + (i * 360) / sides) * Math.PI) / 180;
    pts.push(`${i === 0 ? "M" : "L"}${f(cx + Math.cos(a) * r)},${f(cy + Math.sin(a) * r)}`);
  }
  return pts.join("") + "Z";
}

/** SVG path string for a channel marker centered at (cx, cy) with radius r. */
export function channelMarkerPath(kind: MarkerKind, cx: number, cy: number, r: number): string {
  switch (kind) {
    case "circle":
    case "ring": {
      const rr = f(r);
      return `M${f(cx - r)},${f(cy)}a${rr},${rr} 0 1,0 ${f(r * 2)},0a${rr},${rr} 0 1,0 ${f(-r * 2)},0Z`;
    }
    case "square":
    case "square-ring": {
      const s = r * 0.88;
      return `M${f(cx - s)},${f(cy - s)}H${f(cx + s)}V${f(cy + s)}H${f(cx - s)}Z`;
    }
    case "diamond":
    case "diamond-ring": {
      const d = r * 1.15;
      return `M${f(cx)},${f(cy - d)}L${f(cx + d)},${f(cy)}L${f(cx)},${f(cy + d)}L${f(cx - d)},${f(cy)}Z`;
    }
    case "triangle-up":
      return regularPoly(cx, cy + r * 0.12, r * 1.15, 3, -90);
    case "triangle-down":
      return regularPoly(cx, cy - r * 0.12, r * 1.15, 3, 90);
    case "triangle-left":
      return regularPoly(cx + r * 0.12, cy, r * 1.15, 3, 180);
    case "triangle-right":
      return regularPoly(cx - r * 0.12, cy, r * 1.15, 3, 0);
    case "pentagon":
      return regularPoly(cx, cy + r * 0.05, r * 1.08, 5, -90);
    case "hexagon":
      return regularPoly(cx, cy, r * 1.05, 6, -30);
    case "cross": {
      const a = r * 1.08;
      const b = r * 0.36;
      return (
        `M${f(cx - b)},${f(cy - a)}H${f(cx + b)}V${f(cy - b)}H${f(cx + a)}` +
        `V${f(cy + b)}H${f(cx + b)}V${f(cy + a)}H${f(cx - b)}V${f(cy + b)}` +
        `H${f(cx - a)}V${f(cy - b)}H${f(cx - b)}Z`
      );
    }
    case "x": {
      const o = r * 0.98;
      const w = r * 0.36;
      const m = r * 0.36;
      return (
        `M${f(cx)},${f(cy - m)}L${f(cx + o - w)},${f(cy - o)}L${f(cx + o)},${f(cy - o + w)}` +
        `L${f(cx + m)},${f(cy)}L${f(cx + o)},${f(cy + o - w)}L${f(cx + o - w)},${f(cy + o)}` +
        `L${f(cx)},${f(cy + m)}L${f(cx - o + w)},${f(cy + o)}L${f(cx - o)},${f(cy + o - w)}` +
        `L${f(cx - m)},${f(cy)}L${f(cx - o)},${f(cy - o + w)}L${f(cx - o + w)},${f(cy - o)}Z`
      );
    }
    case "star": {
      const outer = r * 1.2;
      const inner = r * 0.45;
      const pts: string[] = [];
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? outer : inner;
        const a = ((-90 + i * 45) * Math.PI) / 180;
        pts.push(`${i === 0 ? "M" : "L"}${f(cx + Math.cos(a) * rad)},${f(cy + Math.sin(a) * rad)}`);
      }
      return pts.join("") + "Z";
    }
    case "pill-h": {
      const rx = r * 1.15;
      const ry = r * 0.62;
      return `M${f(cx - rx)},${f(cy - ry)}H${f(cx + rx)}V${f(cy + ry)}H${f(cx - rx)}Z`;
    }
    case "pill-v": {
      const rx = r * 0.62;
      const ry = r * 1.15;
      return `M${f(cx - rx)},${f(cy - ry)}H${f(cx + rx)}V${f(cy + ry)}H${f(cx - rx)}Z`;
    }
    case "bowtie": {
      const w = r * 1.05;
      const h = r * 0.92;
      return `M${f(cx - w)},${f(cy - h)}L${f(cx + w)},${f(cy + h)}V${f(cy - h)}L${f(cx - w)},${f(cy + h)}Z`;
    }
    case "shield": {
      const w = r * 0.95;
      const top = r * 0.9;
      const mid = r * 0.15;
      const bot = r * 1.1;
      return `M${f(cx - w)},${f(cy - top)}H${f(cx + w)}V${f(cy + mid)}L${f(cx)},${f(cy + bot)}L${f(cx - w)},${f(cy + mid)}Z`;
    }
  }
}

export interface ChartColors {
  surface: string;
  ink: string;
  text: string;
  grid: string;
  gridMajor: string;
  axis: string;
  frontier: string;
  frontierLabel: string;
  labelBorder: string;
  labelHover: string;
  labelBg: string;
  leader: string;
  badgeBg: string;
  badgeStroke: string;
  fence: string;
  zoomFill: string;
  zoomStroke: string;
}
const LIGHT: ChartColors = {
  surface: "#ffffff",
  ink: "#16191d",
  text: "#5b636e",
  grid: "#eef0f3",
  gridMajor: "#dfe3e8",
  axis: "#c9ced6",
  frontier: FRONTIER_COLOR,
  frontierLabel: FRONTIER_COLOR,
  labelBorder: "#d9dee4",
  labelHover: "#8d96a1",
  labelBg: "rgba(255,255,255,0.95)",
  leader: "#a3abb5",
  badgeBg: "#ffffff",
  badgeStroke: FRONTIER_COLOR,
  fence: "#b8bfc8",
  zoomFill: "rgba(31,35,40,0.06)",
  zoomStroke: "#4b535d",
};
const DARK: ChartColors = {
  surface: "#15181c",
  ink: "#eceef1",
  text: "#a0a8b3",
  grid: "#22272d",
  gridMajor: "#2e343c",
  axis: "#3a414a",
  frontier: "#eceef1",
  frontierLabel: "#c3cad2",
  labelBorder: "#39404a",
  labelHover: "#7d8894",
  labelBg: "rgba(27,31,36,0.95)",
  leader: "#65707c",
  badgeBg: "#1b1f24",
  badgeStroke: "#eceef1",
  fence: "#4a525c",
  zoomFill: "rgba(236,238,241,0.07)",
  zoomStroke: "#c3cad2",
};
export const chartColors = (dark: boolean) => (dark ? DARK : LIGHT);
