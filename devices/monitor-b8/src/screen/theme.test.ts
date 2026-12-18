import { describe, expect, it } from "vitest";

import * as theme from "./theme.js";
import { SCREEN_THEME } from "./theme.js";

const SPEC_FILES = import.meta.glob<string>("../../../../docs/devices/monitor-b8/02-screen.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const SPEC = Object.values(SPEC_FILES).join("");

/** One row of the palette table: `| `background` | used for | `#000000` | source |`. */
interface PaletteRow {
  readonly token: string;
  readonly value: string;
}

/** The rows of the palette table of 02: a token in backticks and a colour in backticks. */
function paletteRows(): readonly PaletteRow[] {
  const section = SPEC.slice(SPEC.indexOf("## Palette"), SPEC.indexOf("## Typography"));
  return section
    .split("\n")
    .map((line) => line.split("|").map((cell) => cell.trim()))
    .filter((cells) => /^`\w+`$/u.test(cells[1] ?? "") && /^`#[0-9A-F]{6}`$/u.test(cells[3] ?? ""))
    .map((cells): PaletteRow => ({
      token: (cells[1] ?? "").replaceAll("`", ""),
      value: (cells[3] ?? "").replaceAll("`", ""),
    }));
}

describe("MonitorB8 palette", () => {
  const rows = paletteRows();

  it("B8-SCR-093 the palette table of the specification has 45 colour tokens", () => {
    expect(rows).toHaveLength(45);
  });

  it.each(rows)("B8-SCR-093 the token $token is $value in the theme", (row) => {
    expect(new Map(Object.entries(SCREEN_THEME)).get(row.token)).toBe(row.value);
  });

  it("B8-SCR-093 the theme has one palette and no token that the specification lacks, and no other palette is exported: no colour selection", () => {
    const names = new Set(rows.map((row) => row.token));
    const extras = Object.keys(SCREEN_THEME).filter((token) => !names.has(token));
    expect(extras.sort()).toEqual(
      [
        "alarmLightLeft",
        "indicatorLit",
        "requiredLabel",
        "waveFrame",
        "welcomeBackground",
        "welcomeBarFill",
        "welcomeBarOutline",
        "welcomeSubtitle",
        "welcomeWordmark",
      ].sort(),
    );
    expect(Object.keys(theme).sort()).toEqual(["ALARM_LIGHT_OPACITY", "SCREEN_THEME"]);
  });

  it("B8-SCR-094 SpO2 and its pleth are yellow and CO2 is white; HR and its traces use the ECG green and NIBP the red", () => {
    expect(SCREEN_THEME.spo2).toBe("#F2E8A6");
    expect(SCREEN_THEME.co2).toBe("#FFFFFF");
    expect(SCREEN_THEME.ecg).toBe("#84F0B8");
    expect(SCREEN_THEME.nibp).toBe("#F06450");
    expect(SCREEN_THEME.temp).toBe("#FFFFFF");
  });

  it("B8-SCR-017 OQ-1045 the informational box text is the slate blue #3C5F8C on #DCE2F4", () => {
    expect(SCREEN_THEME.alarmInfoText).toBe("#3C5F8C");
    expect(SCREEN_THEME.alarmInfoFill).toBe("#DCE2F4");
  });

  it("B8-SCR-086 the list text is the grey-blue #6E7FA6 and the scroll track the light #DCE8FC, both in the palette table", () => {
    expect(SCREEN_THEME.listText).toBe("#6E7FA6");
    expect(SCREEN_THEME.listTrack).toBe("#DCE8FC");
    expect(rows.find((row) => row.token === "listText")?.value).toBe("#6E7FA6");
    expect(rows.find((row) => row.token === "listTrack")?.value).toBe("#DCE8FC");
  });

  it("B8-SCR-093 B8-NBP-070 the asterisk of Cuff Size has its own pale yellow token menuAsterisk, #F0E8B0, in the palette table", () => {
    expect(SCREEN_THEME.menuAsterisk).toBe("#F0E8B0");
    expect(rows.find((row) => row.token === "menuAsterisk")?.value).toBe("#F0E8B0");
    expect(SCREEN_THEME.menuAsterisk).not.toBe(SCREEN_THEME.alarmMediumFill);
  });

  it("B8-SCR-119 B8-ECG-027 the beat heart of the HR and SpO2 windows has its own red token beatHeart, #E0605A", () => {
    expect(SCREEN_THEME.beatHeart).toBe("#E0605A");
    expect(rows.find((row) => row.token === "beatHeart")?.value).toBe(SCREEN_THEME.beatHeart);
    expect(SCREEN_THEME.beatHeart).not.toBe(SCREEN_THEME.ecg);
  });
});
