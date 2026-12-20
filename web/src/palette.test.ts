import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  channelColors,
  contrastRatio,
  dotColors,
  FALLBACK_COLOR,
  mix,
  readableInk,
} from "./palette";

function parseThemeTokens(css: string, selector: string): Record<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`, "m"));
  assert.ok(match, `Expected CSS block for ${selector}`);
  const tokens: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const m = line.match(/^\s*(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/);
    if (m) tokens[m[1]] = m[2];
  }
  return tokens;
}

test("readableInk guarantees at least 4.5:1 contrast for every channel fill, fallback, and duplicate mixed fill", () => {
  const entries = [
    ...Object.entries(channelColors),
    ["fallback", FALLBACK_COLOR],
  ];

  for (const [channel, baseColor] of entries) {
    for (const dark of [false, true]) {
      const mode = dark ? "dark" : "light";
      const fill = dotColors(baseColor, dark).fill;
      const baseInk = readableInk(fill);
      const baseRatio = contrastRatio(fill, baseInk);
      assert.ok(
        baseRatio >= 4.5,
        `${channel} (${mode}) fill ${fill} with ink ${baseInk} has contrast ${baseRatio.toFixed(2)} < 4.5`,
      );

      // AllowanceCompare duplicate-channel shifts: mix(f, dark ? "#ffffff" : "#000000", 0.35 * i)
      for (const slotIndex of [1, 2]) {
        const mixed = mix(fill, dark ? "#ffffff" : "#000000", 0.35 * slotIndex);
        const mixedInk = readableInk(mixed);
        const mixedRatio = contrastRatio(mixed, mixedInk);
        assert.ok(
          mixedRatio >= 4.5,
          `${channel} (${mode}) AllowanceCompare dup #${slotIndex} fill ${mixed} with ink ${mixedInk} has contrast ${mixedRatio.toFixed(2)} < 4.5`,
        );
      }

      // SelectionCompareBar duplicate-channel shifts: mix(f, dark ? "#ffffff" : "#000000", 0.28 * ((i % 3) + 1))
      for (const step of [1, 2, 3]) {
        const mixed = mix(fill, dark ? "#ffffff" : "#000000", 0.28 * step);
        const mixedInk = readableInk(mixed);
        const mixedRatio = contrastRatio(mixed, mixedInk);
        assert.ok(
          mixedRatio >= 4.5,
          `${channel} (${mode}) SelectionCompareBar dup step ${step} fill ${mixed} with ink ${mixedInk} has contrast ${mixedRatio.toFixed(2)} < 4.5`,
        );
      }
    }
  }
});

test("readableInk falls back to #000000 on mid-luminance channel fills (Anthropic and DeepSeek)", () => {
  for (const channel of ["Anthropic", "DeepSeek"] as const) {
    const fill = channelColors[channel];
    const ink = readableInk(fill);
    assert.equal(ink, "#000000", `${channel} (${fill}) should use pure #000000 ink`);
    assert.ok(
      contrastRatio(fill, ink) >= 4.5,
      `${channel} (${fill}) contrast with ${ink} should be >= 4.5`,
    );
  }
});

test("Semantic CSS theme tokens meet WCAG 2.2 AA contrast in light and dark themes", () => {
  const stylesCss = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
  const light = parseThemeTokens(stylesCss, ":root");
  const dark = parseThemeTokens(stylesCss, ':root[data-theme="dark"]');

  const surfaces = ["--bg", "--surface", "--surface-2", "--surface-3"] as const;

  for (const [themeName, tokens] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    for (const token of ["--danger", "--faint", "--muted"] as const) {
      assert.ok(tokens[token], `${themeName} theme must define ${token}`);
      for (const surface of surfaces) {
        const ratio = contrastRatio(tokens[token], tokens[surface]);
        assert.ok(
          ratio >= 4.5,
          `${themeName} ${token} (${tokens[token]}) on ${surface} (${tokens[surface]}) has contrast ${ratio.toFixed(2)} < 4.5`,
        );
      }
    }

    for (const token of ["--line-control", "--focus"] as const) {
      assert.ok(tokens[token], `${themeName} theme must define ${token}`);
      for (const surface of surfaces) {
        const ratio = contrastRatio(tokens[token], tokens[surface]);
        assert.ok(
          ratio >= 3.0,
          `${themeName} ${token} (${tokens[token]}) on ${surface} (${tokens[surface]}) has contrast ${ratio.toFixed(2)} < 3.0`,
        );
      }
    }
  }
});
