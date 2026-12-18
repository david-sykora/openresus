import { describe, expect, it } from "vitest";

import { SCREEN_THEME } from "./theme.js";

import type { PaletteColours } from "./palette.js";

const SPEC_FILES = import.meta.glob<string>("../../../../docs/devices/monitor-d3/02-screen.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const SPEC = Object.values(SPEC_FILES).join("");

/** One row of the palette table: the token and its two colours. */
interface PaletteRow {
  readonly token: string;
  readonly fullColour: string;
  readonly highContrast: string;
}

/** The rows of the table "Palettes" of 02: a token in backticks and two colours in backticks. */
function paletteRows(): readonly PaletteRow[] {
  const section = SPEC.slice(SPEC.indexOf("## Palettes"), SPEC.indexOf("## Typography"));
  return section
    .split("\n")
    .map((line) => line.split("|").map((cell) => cell.trim()))
    .filter(
      (cells) =>
        /^`\w+`$/u.test(cells[1] ?? "") &&
        /^`#[0-9A-F]{6}`$/u.test(cells[3] ?? "") &&
        /^`#[0-9A-F]{6}`$/u.test(cells[4] ?? ""),
    )
    .map((cells): PaletteRow => ({
      token: (cells[1] ?? "").replaceAll("`", ""),
      fullColour: (cells[3] ?? "").replaceAll("`", ""),
      highContrast: (cells[4] ?? "").replaceAll("`", ""),
    }));
}

/** The value of a token of a palette, or `undefined` for a token the palette lacks. */
function tokenOf(palette: PaletteColours, token: string): string | undefined {
  return new Map<string, string>(Object.entries(palette)).get(token);
}

describe("MonitorD3 palettes", () => {
  const rows = paletteRows();
  const { fullColour, highContrast } = SCREEN_THEME.palettes;

  it("D3-SCR-085 the palette table of 02 has 59 tokens and both palettes have exactly those", () => {
    expect(rows).toHaveLength(59);
    const names = rows.map((row) => row.token);
    expect(Object.keys(fullColour)).toEqual(names);
    expect(Object.keys(highContrast)).toEqual(names);
  });

  it.each(rows)("D3-SCR-086 the full-colour token $token is $fullColour", (row) => {
    expect(tokenOf(fullColour, row.token)).toBe(row.fullColour);
  });

  it.each(rows)("D3-SCR-087 the high-contrast token $token is $highContrast", (row) => {
    expect(tokenOf(highContrast, row.token)).toBe(row.highContrast);
  });

  it("D3-SCR-086 the parameter colours are the factory colours and NIBP is white", () => {
    expect([fullColour.ecg, fullColour.spo2, fullColour.co2, fullColour.nibp]).toEqual([
      "#55E850",
      "#10E0F0",
      "#E2F050",
      "#FFFFFF",
    ]);
    expect(fullColour.background).toBe("#000000");
  });

  it("D3-SCR-087 high contrast: white background, black texts, traces, labels, values, limits, separators, outlines and segments; soft keys black with white text; windows white", () => {
    expect(highContrast.background).toBe("#FFFFFF");
    for (const token of [
      "text",
      "separator",
      "ecg",
      "ecgDim",
      "spo2",
      "spo2Dim",
      "co2",
      "co2Dim",
      "nibp",
      "nibpDim",
      "batteryOutline",
      "batteryFill",
      "marker",
      "heart",
      "alarmOffCross",
    ]) {
      const colour = tokenOf(highContrast, token);
      expect(["#000000", "#404040"], token).toContain(colour);
    }
    expect([highContrast.softKeyFill, highContrast.softKeyText]).toEqual(["#000000", "#FFFFFF"]);
    expect([highContrast.therapyBg, highContrast.therapyText]).toEqual(["#FFFFFF", "#000000"]);
  });

  it("D3-SCR-087 the alarm boxes, the alarm status symbol, the menu panels and the dialogs keep their full-colour tokens in high contrast", () => {
    for (const token of [
      "alarmHighFill",
      "alarmMediumFill",
      "alarmTechLowFill",
      "alarmText",
      "alarmSymbolFill",
      "alarmSymbolGlyph",
      "menuFrame",
      "menuTitleFill",
      "menuBody",
      "menuText",
      "menuFocusFill",
      "listFill",
    ]) {
      expect(tokenOf(highContrast, token), token).toBe(tokenOf(fullColour, token));
    }
  });

  it("D3-SCR-084 the splash and the switch-off screens have fixed colours that no palette changes", () => {
    expect(SCREEN_THEME.splash).toEqual({
      background: "#FFFFFF",
      wordmark: "#7A7F86",
      band: "#3A5A8C",
    });
    expect(SCREEN_THEME.shutdown).toEqual({ background: "#000000", text: "#FFFFFF" });
  });
});
