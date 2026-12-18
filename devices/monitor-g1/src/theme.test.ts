import { describe, expect, it } from "vitest";

import { SCREEN_THEME, themeStyle, variableOf } from "./screen/theme.js";
import { SHEETS } from "./style-sheet.test-support.js";

/** The tokens of G1-SCR-002 to G1-SCR-008 with the values of the spec. */
const SPEC_TOKENS: Readonly<Record<string, string>> = {
  bg: "#f1f5f9",
  card: "#ffffff",
  line: "#dbe3ec",
  chipLine: "#cbd5e1",
  well: "#ffffff",
  text: "#0b1220",
  muted: "#4b5868",
  onAccent: "#ffffff",
  ecg: "#047857",
  spo2: "#1d4ed8",
  co2: "#a16207",
  nibp: "#0b1220",
  sync: "#0b1220",
  defi: "#be123c",
  defiCard: "#fff1f2",
  defiLine: "#fda4af",
  defiMuted: "#9f1239",
  defiSoft: "#881337",
  shock: "#e11d48",
  shockFg: "#ffffff",
  glow: "rgba(225, 29, 72, 0.6)",
  pace: "#0e7490",
  paceCard: "#ecfeff",
  paceLine: "#a5f3fc",
  paceMuted: "#155e75",
  focus: "#3b82f6",
};

describe("MonitorG1 theme tokens", () => {
  it("G1-SCR-001 G1-SCR-002 G1-SCR-003 G1-SCR-004 G1-SCR-005 G1-SCR-006 G1-SCR-007 G1-SCR-008 the one theme has exactly the tokens and the values of the specification", () => {
    expect(SCREEN_THEME).toEqual(SPEC_TOKENS);
  });

  it("G1-SCR-001 the tokens become one custom property each for the root of the screen", () => {
    const style = themeStyle(SCREEN_THEME);
    expect(Object.keys(style)).toHaveLength(Object.keys(SPEC_TOKENS).length);
    expect(style).toMatchObject({
      "--g1-bg": "#f1f5f9",
      "--g1-chip-line": "#cbd5e1",
      "--g1-on-accent": "#ffffff",
      "--g1-defi-card": "#fff1f2",
      "--g1-shock-fg": "#ffffff",
      "--g1-pace-muted": "#155e75",
      "--g1-focus": "#3b82f6",
    });
    expect(variableOf("defiCard")).toBe("--g1-defi-card");
    expect(variableOf("bg")).toBe("--g1-bg");
  });

  it("G1-SCR-001 G1-SCR-009 UI-05 the style sheets hold no colour literal: every colour is a token of the theme, and every token is used", () => {
    const used = new Set<string>();
    for (const css of [SHEETS.screen, SHEETS.controls]) {
      const text = css.replaceAll(/\/\*[\s\S]*?\*\//gu, "");
      expect(text).not.toMatch(/#[0-9a-f]{3,8}\b/iu);
      expect(text).not.toMatch(/\brgba?\(/iu);
      for (const match of text.matchAll(/var\((--g1-[a-z0-9-]+)\)/gu)) {
        used.add(String(match[1]));
      }
    }
    const defined = new Set(Object.keys(SPEC_TOKENS).map((token) => variableOf(token)));
    expect([...used].filter((name) => !defined.has(name))).toEqual([]);
    expect([...defined].filter((name) => !used.has(name))).toEqual([]);
  });
});
