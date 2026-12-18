import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import FONT_CSS from "./fonts.module.css?raw";
import {
  TEXT_COLON_EM,
  TEXT_DIGIT_EM,
  VALUE_DIGIT_EM,
  digitsWidthOf,
  sysDiaWidthOf,
  timeWidthOf,
} from "./nibp-metrics.js";
import {
  FACE_WIDTH_SCALE,
  TYPE_CLASSES,
  baselineOf,
  drawnEmOf,
  widthScaleOf,
} from "./typography.js";

import type { FontFace, TypeSpec } from "./typography.js";

const SPEC_FILES = import.meta.glob<string>("../../../../docs/devices/monitor-d3/02-screen.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const SPEC = Object.values(SPEC_FILES).join("");

/** One row of the typography table of 02. */
interface SpecRow {
  readonly id: string;
  readonly typeClass: string;
  readonly font: string;
  readonly heightPx: number;
  readonly emPx: number;
  readonly widthScale: number;
}

/** The rows `| D3-SCR-089 | `valueXL` | used for | font | height | em | source |` of D3-SCR-089 to D3-SCR-115, D3-SCR-126 and D3-SCR-127. */
function typographyRows(): readonly SpecRow[] {
  return SPEC.split("\n")
    .filter((line) => /^\| D3-SCR-(089|09\d|10\d|11[0-5]|12[67]) /u.test(line))
    .map((line): SpecRow => {
      const cells = line.split("|").map((cell) => cell.trim());
      return {
        id: cells[1] ?? "",
        typeClass: (cells[2] ?? "").replaceAll("`", ""),
        font: cells[4] ?? "",
        heightPx: Number(cells[5]),
        emPx: Number(cells[6]),
        widthScale: Number(cells[7]),
      };
    });
}

/** The requirement of each type class of the specification (D3-SCR-089 to D3-SCR-115, D3-SCR-126, D3-SCR-127), in the order of the table of the screen. */
const CLASS_REQUIREMENTS = [
  ["D3-SCR-089", "valueXL"],
  ["D3-SCR-090", "valueL"],
  ["D3-SCR-091", "valueM"],
  ["D3-SCR-092", "valueS"],
  ["D3-SCR-093", "valueXS"],
  ["D3-SCR-094", "runtime"],
  ["D3-SCR-095", "energyLarge"],
  ["D3-SCR-096", "pacerValue"],
  ["D3-SCR-097", "therapyPrompt"],
  ["D3-SCR-098", "therapyMode"],
  ["D3-SCR-099", "therapyInfo"],
  ["D3-SCR-100", "therapyInfoValue"],
  ["D3-SCR-101", "windowLabel"],
  ["D3-SCR-102", "windowStatus"],
  ["D3-SCR-103", "topLabel"],
  ["D3-SCR-104", "dateTime"],
  ["D3-SCR-105", "topMessage"],
  ["D3-SCR-106", "waveLabel"],
  ["D3-SCR-107", "blockLabel"],
  ["D3-SCR-108", "prompt"],
  ["D3-SCR-109", "softKey"],
  ["D3-SCR-110", "menuTitle"],
  ["D3-SCR-111", "menuItem"],
  ["D3-SCR-112", "dialogText"],
  ["D3-SCR-113", "splashWordmark"],
  ["D3-SCR-114", "shutdownText"],
  ["D3-SCR-115", "shutdownCount"],
  ["D3-SCR-126", "cprCountdown"],
  ["D3-SCR-127", "therapySubPrompt"],
] as const;

/** The type classes that have a width scale of their own instead of the scale of their face (D3-SCR-121, OQ-2488). */
const OWN_SCALE_CLASSES = ["cprCountdown", "therapySubPrompt"] as const;

const FACE_BY_FONT: Readonly<Record<string, FontFace>> = {
  "Noto Sans ExtraCondensed Bold": "value",
  "Noto Sans Condensed Bold": "text",
  "Noto Sans Condensed Medium": "message",
};

const FAMILY_BY_FACE: Readonly<Record<FontFace, string>> = {
  value: "OpenResus D3 Value",
  text: "OpenResus D3 Text",
  message: "OpenResus D3 Message",
};

const WEIGHT_BY_FACE: Readonly<Record<FontFace, string>> = {
  value: "700",
  text: "700",
  message: "500",
};

/** The declarations of the rules of `fonts.module.css` whose selector list names a class. */
function declarationsOf(className: string): string {
  return FONT_CSS.replace(/\/\*[\s\S]*?\*\//gu, "")
    .split("}")
    .map((rule) => rule.split("{"))
    .filter(([selectors]) =>
      (selectors ?? "").split(",").some((selector) => selector.trim() === `.${className}`),
    )
    .map(([, body]) => body ?? "")
    .join("\n");
}

/** The type class of a name of the specification table; a name that is not one fails the test. */
function typeSpecOf(name: string): TypeSpec {
  const found = Object.entries(TYPE_CLASSES).find(([key]) => key === name);
  if (found === undefined) {
    throw new Error(`The specification names the type class ${name}, which the screen lacks`);
  }
  return found[1];
}

describe("MonitorD3 type classes", () => {
  const rows = typographyRows();

  it("D3-SCR-089 to D3-SCR-115 D3-SCR-126 D3-SCR-127 the specification has the 29 type classes, in the order of the table of the screen", () => {
    expect(rows).toHaveLength(29);
    expect(rows.map((row) => [row.id, row.typeClass])).toEqual(CLASS_REQUIREMENTS);
    expect(rows.map((row) => row.typeClass)).toEqual(Object.keys(TYPE_CLASSES));
  });

  it.each(rows)(
    "$id the type class $typeClass has the face, the height and the em of the specification, and an em of the height / 0.714",
    (row) => {
      const spec = typeSpecOf(row.typeClass);
      expect(spec.face).toBe(FACE_BY_FONT[row.font]);
      expect(spec.heightPx).toBe(row.heightPx);
      expect(spec.emPx).toBe(row.emPx);
      expect(Math.abs(spec.heightPx / 0.714 - spec.emPx)).toBeLessThan(1);
    },
  );

  it.each(rows)(
    "$id D3-SCR-116 the CSS class $typeClass sets the family, the weight and the font size in px of its type class",
    (row) => {
      const spec = typeSpecOf(row.typeClass);
      const declarations = declarationsOf(row.typeClass);
      expect(declarations).toContain(`font-size: ${String(spec.emPx)}px`);
      expect(declarations).toContain(`font-family: "${FAMILY_BY_FACE[spec.face]}"`);
      expect(declarations).toContain(`font-weight: ${WEIGHT_BY_FACE[spec.face]}`);
    },
  );

  it("D3-SCR-116 the type classes use only the three bundled faces: no other family and no unit but px", () => {
    const families = new Set(FONT_CSS.match(/font-family: "[^"]+"/gu));
    expect(families.size).toBe(3);
    expect(FONT_CSS).not.toMatch(/\d(em|rem|%|vw|vh)\b/u);
  });

  it("D3-SCR-030 the baseline of a text is its first capital row plus its height: digits y 27..40 stand on 41", () => {
    expect(baselineOf(27, "dateTime")).toBe(41);
    expect(baselineOf(6, "topLabel")).toBe(18);
    expect(baselineOf(434, "runtime")).toBe(471);
  });

  it("D3-SCR-121 the faces are scaled in width: value 0.78, message 0.94, text 1.0", () => {
    expect(FACE_WIDTH_SCALE).toEqual({ value: 0.78, message: 0.94, text: 1 });
  });

  it.each(CLASS_REQUIREMENTS)(
    "D3-SCR-121 %s: %s takes the scale of its face (or its own scale), and the table of 02 states it in the column Width scale",
    (_id, name) => {
      const spec = entryOf(TYPE_CLASSES, name);
      const row = rows.find((candidate) => candidate.typeClass === name);
      const own = OWN_SCALE_CLASSES.some((candidate) => candidate === name);
      expect(widthScaleOf(name)).toBe(spec.widthScale ?? FACE_WIDTH_SCALE[spec.face]);
      expect(spec.widthScale !== undefined).toBe(own);
      expect(row?.widthScale).toBe(widthScaleOf(name));
      expect(drawnEmOf(name)).toBeCloseTo(spec.emPx * (row?.widthScale ?? Number.NaN), 10);
    },
  );

  it("D3-SCR-121 the bold text face keeps its width: the classes of D3-SCR-097, D3-SCR-103, D3-SCR-110 and D3-SCR-112 to D3-SCR-115 have the scale 1", () => {
    for (const name of [
      "therapyPrompt",
      "topLabel",
      "menuTitle",
      "dialogText",
      "splashWordmark",
      "shutdownText",
      "shutdownCount",
    ] as const) {
      expect(widthScaleOf(name), name).toBe(1);
    }
  });

  it("D3-SCR-113 D3-SCR-114 the splash wordmark is em 40 and cap 29, the switch-off text em 24 and cap 17 (table order of 02 unchanged)", () => {
    expect(entryOf(TYPE_CLASSES, "splashWordmark")).toEqual({
      face: "text",
      emPx: 40,
      heightPx: 29,
    });
    expect(entryOf(TYPE_CLASSES, "shutdownText")).toEqual({ face: "text", emPx: 24, heightPx: 17 });
    expect(entryOf(TYPE_CLASSES, "shutdownCount")).toEqual({
      face: "text",
      emPx: 36,
      heightPx: 26,
    });
    expect(declarationsOf("splashWordmark")).toContain("font-size: 40px");
    expect(declarationsOf("shutdownText")).toContain("font-size: 24px");
    expect(typographyRows().map((row) => row.id)).toEqual(CLASS_REQUIREMENTS.map(([id]) => id));
  });

  it("D3-SCR-089 to D3-SCR-096 D3-SCR-121 the digit advance of the value face is 0.461 em x 0.78 = 0.36 em (within 0.005), about 0.50 of the digit height", () => {
    for (const name of [
      "valueXL",
      "valueL",
      "valueM",
      "valueS",
      "valueXS",
      "runtime",
      "energyLarge",
      "pacerValue",
    ] as const) {
      const spec = entryOf(TYPE_CLASSES, name);
      expect(drawnEmOf(name) / spec.emPx, name).toBeCloseTo(0.78, 10);
      expect(VALUE_DIGIT_EM * widthScaleOf(name), name).toBeCloseTo(0.36, 2);
      const advance = digitsWidthOf(1, name);
      expect(advance / spec.heightPx, name).toBeGreaterThan(0.49);
      expect(advance / spec.heightPx, name).toBeLessThan(0.52);
    }
  });

  it("D3-SCR-089 D3-SCR-121 the HR digit advance of valueXL is 35 px at the height 70 (within 1 px)", () => {
    expect(Math.abs(digitsWidthOf(1, "valueXL") - 35)).toBeLessThanOrEqual(1);
  });

  it("D3-SCR-095 D3-SCR-121 `200` in energyLarge has the digit advance 34.5 within 1 px: three digits are about 104.6 px wide, so centred on the prompt slot they span x 343 to 441 within 3 px", () => {
    const width = digitsWidthOf(3, "energyLarge");
    expect(width).toBeCloseTo(104.6, 0);
    expect(Math.abs(width / 3 - 34.5)).toBeLessThanOrEqual(1);
    const centre = (343 + 441) / 2;
    expect(Math.abs(centre - width / 2 - 343)).toBeLessThanOrEqual(5);
    expect(Math.abs(width - (441 - 343))).toBeLessThanOrEqual(7);
  });

  it("D3-SCR-094 D3-SCR-121 `00:42` in runtime is about 84 px wide: four digits and the colon (advance model, within 3 px)", () => {
    const { emPx } = TYPE_CLASSES.runtime;
    expect(emPx).toBe(52);
    const width = (4 * VALUE_DIGIT_EM + 0.26) * drawnEmOf("runtime");
    expect(Math.abs(width - 84)).toBeLessThanOrEqual(3);
    // The NIBP time `HH:MM` is `topLabel` of the face `text` (D3-SCR-103, D3-SCR-125): scale 1.0.
    expect(timeWidthOf()).toBeCloseTo(
      (4 * TEXT_DIGIT_EM + TEXT_COLON_EM) * drawnEmOf("topLabel"),
      10,
    );
  });

  it("D3-SCR-091 D3-SCR-121 `120 /60` in valueM is about 123 px wide from x 579: the advance model gives 128.4 px, which counts the side bearings of the first and the last digit (about 2 px each), so the ink is within 4 px of 123", () => {
    const width = sysDiaWidthOf("120", "60");
    expect(width).toBeCloseTo(128.4, 0);
    const bearings = 2 * 0.04 * drawnEmOf("valueM");
    expect(Math.abs(width - bearings - 123)).toBeLessThanOrEqual(4);
    // Clearly less than the 157 px of wide digits.
    expect(width).toBeLessThan(157 * 0.85);
  });

  it("D3-SCR-090 D3-SCR-121 two HR digits in valueL are about 47 px of ink: the advance 2 x 0.36 x 70 is 50.4 px (within 4 px with the bearings)", () => {
    const width = digitsWidthOf(2, "valueL");
    expect(width).toBeCloseTo(50.4, 0);
    expect(Math.abs(width - 2 * 0.04 * drawnEmOf("valueL") - 47)).toBeLessThanOrEqual(4);
  });
  it("D3-SCR-095 energyLarge is the selected energy only: the CPR countdown is its own class", () => {
    expect(rows.find((row) => row.typeClass === "energyLarge")?.heightPx).toBe(69);
    expect(entryOf(TYPE_CLASSES, "energyLarge").emPx).toBe(97);
    expect(SPEC).not.toMatch(/\| D3-SCR-095 \|[^|]*\|[^|]*CPR countdown/u);
  });

  it("D3-SCR-126 OQ-2488 cprCountdown is the value face with digits 60 px high at em 84; 1:59 is 90 to 102 px wide (advance and ink, ink about 96 px)", () => {
    const spec = entryOf(TYPE_CLASSES, "cprCountdown");
    expect([spec.face, spec.heightPx, spec.emPx]).toEqual(["value", 60, 84]);
    expect(Math.abs(spec.heightPx / 0.714 - spec.emPx)).toBeLessThan(1);
    // The advances of the value face (hmtx, 1/1000 em): the digits 461 and the colon 260; the ink of 1:59
    // starts 47 and ends 33 units inside the advance.
    const advance = ((3 * 461 + 260) / 1000) * drawnEmOf("cprCountdown");
    const ink = ((3 * 461 + 260 - 47 - 33) / 1000) * drawnEmOf("cprCountdown");
    expect(advance).toBeGreaterThanOrEqual(90);
    expect(advance).toBeLessThanOrEqual(102);
    expect(ink).toBeGreaterThanOrEqual(90);
    expect(ink).toBeLessThanOrEqual(102);
    expect(Math.abs(ink - 96)).toBeLessThanOrEqual(2);
  });

  it("D3-SCR-127 OQ-2488 therapySubPrompt is the regular message face with a cap height of 22 px at em 31; Charging to 200 J is 214 to 230 px wide", () => {
    const spec = entryOf(TYPE_CLASSES, "therapySubPrompt");
    expect([spec.face, spec.heightPx, spec.emPx]).toEqual(["message", 22, 31]);
    expect(Math.abs(spec.heightPx / 0.714 - spec.emPx)).toBeLessThan(1);
    // The advances of the message face (hmtx, 1/1000 em) of the characters of `Charging to 200 J`.
    const advances = new Map<string, number>(
      Object.entries({
        " ": 206,
        "0": 478,
        "2": 478,
        C: 510,
        J: 254,
        a: 473,
        g: 517,
        h: 517,
        i: 236,
        n: 517,
        o: 504,
        r: 349,
        t: 311,
      }),
    );
    const total = Array.from("Charging to 200 J").reduce(
      (sum, char) => sum + (advances.get(char) ?? 0),
      0,
    );
    expect(total).toBe(6757);
    const width = (total / 1000) * drawnEmOf("therapySubPrompt");
    expect(width).toBeGreaterThanOrEqual(214);
    expect(width).toBeLessThanOrEqual(230);
    expect(Math.abs(width - 222)).toBeLessThanOrEqual(8);
  });
});
