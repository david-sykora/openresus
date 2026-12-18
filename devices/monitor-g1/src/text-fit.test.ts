import { describe, expect, it } from "vitest";

import { textOf } from "./catalogue.test-support.js";
import { textWidthPx } from "./font-advances.test-support.js";
import { LANDSCAPE_LAYOUT, PORTRAIT_LAYOUT } from "./screen/layout.js";
import { regionOf } from "./screen/regions.js";

import type { Face } from "./font-advances.test-support.js";
import type { RegionName, StageLayout } from "./screen/layout.js";

/** A text of the screen and the box it must fit (G1-STG-016): its sizes are those of `02-screen.md`. */
interface FitCase {
  readonly region: RegionName;
  /** The keys of the texts that can stand in the region, with the worst-case values of their placeholders. */
  readonly texts: readonly (readonly [string, Readonly<Record<string, string>>?])[];
  readonly face: Face;
  /** The font size in landscape and in portrait, in px. */
  readonly size: readonly [number, number];
  /** The letter spacing as a multiple of the font size (numbers -0.02, SHOCK 0.04). */
  readonly spacing?: number;
  /** The border of the box on each side, in px: a button's text must fit inside it. */
  readonly border?: number;
}

const FIT_CASES: readonly FitCase[] = [
  { region: "ecg.name", texts: [["ecg.title"]], face: "bold", size: [16, 16] },
  { region: "ecg.leadPads", texts: [["ecg.lead.pads"]], face: "bold", size: [15, 15], border: 1 },
  { region: "ecg.leadII", texts: [["ecg.lead.ii"]], face: "bold", size: [15, 15], border: 1 },
  { region: "ecg.label", texts: [["ecg.rateLabel"]], face: "regular", size: [14, 13] },
  {
    region: "ecg.number",
    texts: [["x", { x: "300" }]],
    face: "bold",
    size: [70, 40],
    spacing: -0.02,
  },
  { region: "spo2.name", texts: [["spo2.title"]], face: "bold", size: [16, 16] },
  { region: "spo2.label", texts: [["spo2.label"]], face: "regular", size: [14, 13] },
  {
    region: "spo2.pulse",
    texts: [["spo2.pulse", { value: "180" }]],
    face: "regular",
    size: [15, 15],
  },
  { region: "co2.name", texts: [["co2.title"]], face: "bold", size: [16, 16] },
  { region: "co2.label", texts: [["co2.label"]], face: "regular", size: [14, 13] },
  { region: "co2.resp", texts: [["co2.resp", { value: "100" }]], face: "regular", size: [15, 15] },
  { region: "nibp.name", texts: [["nibp.title"]], face: "bold", size: [16, 16] },
  { region: "nibp.button", texts: [["nibp.start"], ["nibp.cancel"]], face: "bold", size: [16, 16] },
  {
    region: "nibp.status",
    texts: [
      ["nibp.status.idle"],
      ["nibp.status.inflating"],
      ["nibp.status.measuring"],
      ["nibp.status.done"],
      ["nibp.status.failed"],
      ["nibp.status.noCuff"],
    ],
    face: "regular",
    size: [14, 14],
  },
  {
    region: "nibp.label",
    texts: [["nibp.label"], ["nibp.labelCuff"]],
    face: "regular",
    size: [14, 13],
  },
  {
    region: "nibp.mean",
    texts: [["nibp.mean", { value: "250" }]],
    face: "regular",
    size: [15, 15],
  },
  { region: "defi.title", texts: [["defi.title"]], face: "bold", size: [18, 18] },
  {
    region: "defi.sync",
    texts: [["defi.syncOff"], ["defi.syncOn"]],
    face: "bold",
    size: [15, 15],
    border: 2,
  },
  { region: "defi.energyLabel", texts: [["defi.energyLabel"]], face: "regular", size: [13, 13] },
  {
    region: "defi.energyValue",
    texts: [["defi.energyValue", { energy: "360" }]],
    face: "bold",
    size: [40, 30],
    spacing: -0.02,
  },
  {
    region: "defi.charge",
    texts: [["defi.charge"], ["defi.disarm"]],
    face: "bold",
    size: [21, 21],
    border: 2,
  },
  { region: "defi.shock", texts: [["defi.shock"]], face: "bold", size: [22, 22], spacing: 0.04 },
  {
    region: "defi.status",
    texts: [
      ["defi.status.ready"],
      ["defi.status.charging", { value: "100" }],
      ["defi.status.disarmed"],
      ["defi.status.shock", { energy: "360" }],
      ["defi.status.shockSync", { energy: "360" }],
      ["defi.status.noQrs"],
      ["defi.status.noPads"],
    ],
    face: "bold",
    size: [15, 15],
  },
  { region: "pace.title", texts: [["pace.title"]], face: "bold", size: [18, 18] },
  {
    region: "pace.state",
    texts: [["pace.stateOff"], ["defi.status.noPads"]],
    face: "bold",
    size: [14, 14],
  },
  { region: "pace.rateLabel", texts: [["pace.rateLabel"]], face: "regular", size: [13, 13] },
  {
    region: "pace.rateValue",
    texts: [["x", { x: "180" }]],
    face: "bold",
    size: [30, 30],
    spacing: -0.02,
  },
  { region: "pace.curLabel", texts: [["pace.currentLabel"]], face: "regular", size: [13, 13] },
  {
    region: "pace.curValue",
    texts: [["x", { x: "200" }]],
    face: "bold",
    size: [30, 30],
    spacing: -0.02,
  },
  {
    region: "pace.button",
    texts: [["pace.start"], ["pace.stop"]],
    face: "bold",
    size: [19, 19],
    border: 2,
  },
];

/** The width of a text in a case: the keys `x` stand for a number written as the value of `x`. */
function widthOf(
  locale: "en" | "cs" | "uk",
  fit: FitCase,
  key: string,
  params: Readonly<Record<string, string>> | undefined,
  size: number,
): number {
  const text = key === "x" ? String(params?.["x"]) : textOf(locale, key, params);
  return textWidthPx(text, fit.face, size, (fit.spacing ?? 0) * size);
}

const STAGES: readonly (readonly [string, StageLayout, 0 | 1])[] = [
  ["landscape", LANDSCAPE_LAYOUT, 0],
  ["portrait", PORTRAIT_LAYOUT, 1],
];

describe("MonitorG1 text fit", () => {
  it.each(STAGES)(
    "G1-STG-016 G1-SCR-037 OQ-2503 every text of every locale fits its region in the %s stage at the size and weight of the table, measured with the bundled faces",
    (_name, layout, index) => {
      for (const locale of ["en", "cs", "uk"] as const) {
        for (const fit of FIT_CASES) {
          const box = regionOf(layout, fit.region);
          const [landscapeSize, portraitSize] = fit.size;
          const size = index === 0 ? landscapeSize : portraitSize;
          for (const [key, params] of fit.texts) {
            const available = box.width - 2 * (fit.border ?? 0);
            const width = widthOf(locale, fit, key, params, size);
            expect(
              width,
              `${locale} ${fit.region} ${key}: ${String(width)} px in ${String(available)} px`,
            ).toBeLessThanOrEqual(available);
          }
        }
      }
    },
  );

  it("G1-STG-016 the measure itself: the Czech texts of the 104 px value block are as wide as the specification says", () => {
    // 01, "Text widths in the 104 px value block": the Czech texts of `Cuff mmHg` 13 px 94 px,
    // `190/100` 27 px 97 px, `PR 180 /min` 15 px 95 px, `RR 100 /min` 15 px 102 px, `Mean (190)`
    // 15 px 92 px.
    expect(textWidthPx(textOf("cs", "nibp.labelCuff"), "regular", 13)).toBeCloseTo(94, -1);
    expect(textWidthPx("190/100", "bold", 27, -0.02 * 27)).toBeCloseTo(97, -1);
    expect(textWidthPx(textOf("cs", "spo2.pulse", { value: "180" }), "regular", 15)).toBeCloseTo(
      95,
      -1,
    );
    expect(textWidthPx(textOf("cs", "co2.resp", { value: "100" }), "regular", 15)).toBeCloseTo(
      102,
      -1,
    );
    expect(textWidthPx(textOf("cs", "nibp.mean", { value: "190" }), "regular", 15)).toBeCloseTo(
      92,
      -1,
    );
  });

  it("G1-STG-016 a text that does not fit is found by the test: a long text is wider than the box", () => {
    const tooLong = textWidthPx("Synchronised shock delivered: 360 J, pressure 120/80", "bold", 15);
    expect(tooLong).toBeGreaterThan(LANDSCAPE_LAYOUT.regions["defi.status"].width);
    expect(textWidthPx("●", "bold", 14)).toBe(Number.POSITIVE_INFINITY);
  });
});
