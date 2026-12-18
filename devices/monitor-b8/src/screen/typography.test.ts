import { describe, expect, it } from "vitest";

import { readAdvances, readLeftBearings } from "./font-advances.test-support.js";
import FONT_CSS from "./fonts.module.css?raw";
import {
  MESSAGE_ADVANCES,
  MESSAGE_PNUM_ADVANCES,
  MESSAGE_SS04_ADVANCES,
  TEXT_ADVANCES,
  TEXT_PNUM_ADVANCES,
  TEXT_SS04_ADVANCES,
} from "./text-metrics-tables.js";
import { textWidthPx } from "./text-metrics.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";

import type { FontFace, TypeSpec } from "./typography.js";

const SPEC_FILES = import.meta.glob<string>("../../../../docs/devices/monitor-b8/02-screen.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const SPEC = Object.values(SPEC_FILES).join("");

const FONT_DATA_URLS = import.meta.glob<string>("../../assets/fonts/*.ttf", {
  query: "?inline",
  import: "default",
  eager: true,
});

/** One row of the typography table of the specification. */
interface SpecRow {
  readonly id: string;
  readonly typeClass: string;
  readonly font: string;
  readonly capPx: number;
  readonly emPx: number;
  readonly trackingPx: number;
}

/** The rows of the table `| B8-SCR-096 | `valueXL` | used for | font | height | em | letter spacing | source |`. */
function typographyRows(): readonly SpecRow[] {
  return SPEC.split("\n")
    .filter((line) => /^\| B8-SCR-(09[6-9]|10\d|11[0-3]) /u.test(line))
    .map((line): SpecRow => {
      const cells = line.split("|").map((cell) => cell.trim());
      return {
        id: cells[1] ?? "",
        typeClass: (cells[2] ?? "").replaceAll("`", ""),
        font: cells[4] ?? "",
        capPx: Number(cells[5]),
        emPx: Number(cells[6]),
        trackingPx: Number(cells[7]),
      };
    });
}

const FACE_BY_FONT: Readonly<Record<string, FontFace>> = {
  "Noto Sans Condensed Bold": "text",
  "Noto Sans Condensed Medium": "message",
};

const FAMILY_BY_FACE: Readonly<Record<FontFace, string>> = {
  text: "OpenResus B8 Text",
  message: "OpenResus B8 Message",
};

const WEIGHT_BY_FACE: Readonly<Record<FontFace, string>> = {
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

/** The requirement of each type class of the specification (B8-SCR-096 to B8-SCR-113). */
const CLASS_REQUIREMENTS = [
  ["B8-SCR-096", "valueXL"],
  ["B8-SCR-097", "valueL"],
  ["B8-SCR-098", "valueM"],
  ["B8-SCR-099", "valueS"],
  ["B8-SCR-100", "valueXS"],
  ["B8-SCR-101", "valueSecondary"],
  ["B8-SCR-102", "time"],
  ["B8-SCR-103", "menuTitle"],
  ["B8-SCR-104", "waveLabel"],
  ["B8-SCR-105", "winLabel"],
  ["B8-SCR-106", "infoText"],
  ["B8-SCR-107", "key"],
  ["B8-SCR-108", "tab"],
  ["B8-SCR-109", "field"],
  ["B8-SCR-110", "button"],
  ["B8-SCR-111", "waveSub"],
  ["B8-SCR-112", "message"],
  ["B8-SCR-113", "list"],
] as const;

describe("MonitorB8 type classes", () => {
  const rows = typographyRows();

  it("B8-SCR-096 to B8-SCR-113 the specification has the 18 type classes, in the order of the requirements here", () => {
    expect(rows).toHaveLength(18);
    expect(rows.map((row) => [row.id, row.typeClass])).toEqual(CLASS_REQUIREMENTS);
    expect(rows.map((row) => row.typeClass)).toEqual(Object.keys(TYPE_CLASSES));
  });

  it.each(CLASS_REQUIREMENTS)(
    "%s the type class %s has the face, the cap height and the em of the specification, and an em of the cap height / 0.714",
    (id, typeClass) => {
      const row = rows.find((candidate) => candidate.id === id);
      const spec = typeSpecOf(typeClass);
      expect(row?.typeClass).toBe(typeClass);
      expect(spec.face).toBe(FACE_BY_FONT[row?.font ?? ""]);
      expect(spec.capPx).toBe(row?.capPx);
      expect(spec.emPx).toBe(row?.emPx);
      expect(spec.trackingPx).toBe(row?.trackingPx);
      expect(spec.figures).toBe(typeClass.startsWith("value") ? "tabular" : "proportional");
      expect(Math.abs(spec.capPx / 0.714 - spec.emPx)).toBeLessThan(1);
    },
  );

  it.each(CLASS_REQUIREMENTS)(
    "%s the CSS class %s sets the family, the weight and the font size in px of its type class",
    (_id, typeClass) => {
      const spec = typeSpecOf(typeClass);
      expect(declarationsOf(typeClass)).toContain(`font-size: ${String(spec.emPx)}px`);
      const faceRule =
        FONT_CSS.split("}").find(
          (block) => block.includes(`.${typeClass}`) && block.includes("font-family"),
        ) ?? "";
      expect(faceRule).toContain(`font-family: "${FAMILY_BY_FACE[spec.face]}"`);
      expect(faceRule).toContain(`font-weight: ${WEIGHT_BY_FACE[spec.face]}`);
      const spacing = /letter-spacing: (-?[\d.]+)px/u.exec(declarationsOf(typeClass));
      expect(Number(spacing?.[1] ?? 0)).toBe(spec.trackingPx);
    },
  );

  it.each([
    ["B8-SCR-096", "valueXL", -7],
    ["B8-SCR-097", "valueL", -4.6],
    ["B8-SCR-098", "valueM", -3.7],
    ["B8-SCR-099", "valueS", -2.8],
    ["B8-SCR-100", "valueXS", -2],
    ["B8-SCR-101", "valueSecondary", -1.6],
  ] as const)(
    "%s the value class %s is set in Condensed Bold with tabular figures and a letter spacing of -0.05 em rounded to 0.1 px",
    (_id, typeClass, tracking) => {
      const spec = typeSpecOf(typeClass);
      expect(spec.face).toBe("text");
      expect(spec.figures).toBe("tabular");
      expect(spec.trackingPx).toBe(tracking);
      expect(Math.abs(spec.trackingPx + 0.05 * spec.emPx)).toBeLessThan(0.051);
    },
  );

  it("B8-SCR-103 B8-SCR-107 the menu title has -0.75 px, the key -1.0 px of letter spacing and every other text class none", () => {
    expect(TYPE_CLASSES.menuTitle.trackingPx).toBe(-0.75);
    expect(TYPE_CLASSES.key.trackingPx).toBe(-1);
    const others = Object.entries(TYPE_CLASSES).filter(
      ([name]) => !name.startsWith("value") && name !== "menuTitle" && name !== "key",
    );
    expect(others).toHaveLength(10);
    for (const [name, spec] of others) {
      expect(spec.trackingPx, name).toBe(0);
    }
  });

  it("B8-SCR-114 sets no zero or tnum feature, stylistic set 4 on every class, proportional figures on the text and message classes, and declares two faces", () => {
    expect(FONT_CSS).not.toContain('"zero"');
    expect(FONT_CSS).not.toContain('"tnum"');
    expect(FONT_CSS.match(/@font-face/gu)).toHaveLength(2);
    expect(FONT_CSS).not.toContain("ExtraCondensed");
    for (const [name, spec] of Object.entries(TYPE_CLASSES)) {
      const rule = FONT_CSS.split("}").find(
        (block) => block.includes(`.${name}`) && block.includes("font-feature-settings"),
      );
      expect(rule, name).toContain('"ss04" 1');
      if (spec.figures === "proportional") {
        expect(rule, name).toContain('"pnum" 1');
      } else {
        expect(rule, name).not.toContain("pnum");
      }
    }
  });

  it("B8-SCR-102 the baseline of a text whose capitals start at a row is the edge below its cap height: the time with digits at y 17..37", () => {
    expect(baselineOf(17, "time")).toBe(37);
    expect(baselineOf(6, "winLabel")).toBe(18);
    expect(baselineOf(26, "valueXL")).toBe(126);
  });
});

describe("MonitorB8 text widths", () => {
  const WIDE: readonly (readonly [number, number])[] = [
    [0x20, 0x7e],
    [0xa0, 0x17f],
    [0x400, 0x4ff],
  ];
  const FACES: readonly (readonly [string, string, string, string])[] = [
    ["NotoSans-CondensedBold.ttf", TEXT_ADVANCES, TEXT_PNUM_ADVANCES, TEXT_SS04_ADVANCES],
    [
      "NotoSans-CondensedMedium.ttf",
      MESSAGE_ADVANCES,
      MESSAGE_PNUM_ADVANCES,
      MESSAGE_SS04_ADVANCES,
    ],
  ];

  /** A table of `<hex code point>:<advance>` entries as a map. */
  function tableMap(table: string): ReadonlyMap<number, number> {
    return new Map(
      table.split(",").map((entry): readonly [number, number] => {
        const [code = "", advance = ""] = entry.split(":");
        return [Number.parseInt(code, 16), Number(advance)];
      }),
    );
  }

  /** The bytes of a bundled face. */
  function faceBytes(file: string): Uint8Array<ArrayBuffer> {
    const dataUrl =
      Object.entries(FONT_DATA_URLS).find(([path]) => path.endsWith(`/${file}`))?.[1] ?? "";
    return Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (character) =>
      character.charCodeAt(0),
    );
  }

  it.each(FACES)(
    "B8-SCR-005 B8-SCR-114 the default width table of %s is the advance of every character of the bundled face, so the layout does not depend on what a browser measures",
    (file, table) => {
      const fromTable = tableMap(table);
      expect(fromTable.size).toBeGreaterThan(90);
      expect(fromTable).toEqual(readAdvances(faceBytes(file), WIDE));
    },
  );

  it.each(FACES)(
    "B8-SCR-005 B8-SCR-114 the pnum and ss04 tables of %s are the substituted advances that the GSUB table of the face gives",
    (file, base, pnum, ss04) => {
      expect(tableMap(pnum)).toEqual(readAdvances(faceBytes(file), WIDE, "pnum"));
      expect(tableMap(ss04)).toEqual(readAdvances(faceBytes(file), WIDE, "ss04"));
      expect([...tableMap(pnum).keys()]).toEqual([
        0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39,
      ]);
      expect(tableMap(ss04).get(0x49)).toBeLessThan(tableMap(base).get(0x49) ?? 0);
    },
  );

  it("B8-SCR-005 B8-SCR-114 the width of a text is the sum of its advances after the features of its class at the em, plus the letter spacing between two characters", () => {
    // Value class: tabular Condensed Bold digits (494 / 1000 em) with -7.0 px between two characters.
    expect(textWidthPx("80", "valueXL")).toBeCloseTo((2 * 494 * 140) / 1000 - 7, 6);
    expect(textWidthPx("000", "valueXL")).toBeCloseTo((3 * 494 * 140) / 1000 - 2 * 7, 6);
    expect(textWidthPx("---", "valueS")).toBeCloseTo((3 * 309 * 55) / 1000 - 2 * 2.8, 6);
    // Text class with proportional figures: the `1` of `150` is narrow.
    expect(textWidthPx("150", "winLabel")).toBeCloseTo(((453 + 491 + 513) * 17) / 1000, 6);
    expect(textWidthPx("150", "winLabel")).toBeLessThan((3 * 494 * 17) / 1000);
    // Plain capital I (ss04): advance 283 instead of 337.
    expect(textWidthPx("II", "waveLabel")).toBeCloseTo((2 * 283 * 18) / 1000, 6);
    // Message class: Condensed Medium, I 257, pnum digits.
    expect(textWidthPx("I", "message")).toBeCloseTo((257 * 18) / 1000, 6);
    expect(textWidthPx("1", "list")).toBeCloseTo((399 * 15) / 1000, 6);
    expect(textWidthPx("", "winLabel")).toBe(0);
    expect(textWidthPx("", "valueXL")).toBe(0);
  });

  it("B8-SCR-103 B8-SCR-107 the advance widths of the narrower menu titles and key labels are the computed ones", () => {
    expect(textWidthPx("Non-Invasive Blood Pressure", "menuTitle")).toBeCloseTo(220.8, 1);
    expect(textWidthPx("Monitor Setup", "menuTitle")).toBeCloseTo(111.7, 1);
    expect(textWidthPx("Procedures", "key")).toBeCloseTo(71.6, 1);
    expect(textWidthPx("Waveforms", "key")).toBeCloseTo(72.8, 1);
    expect(textWidthPx("Pressures", "key")).toBeCloseTo(61.1, 1);
  });

  it("B8-SCR-109 B8-SCR-110 the classes field and button are Condensed Bold with a cap height of 12 px and an em of 17 px, like tab, and Start STAT is 66 to 72 px wide", () => {
    for (const spec of [TYPE_CLASSES.field, TYPE_CLASSES.button]) {
      expect(spec).toMatchObject({ face: "text", capPx: 12, emPx: 17, trackingPx: 0 });
    }
    expect(textWidthPx("Start STAT", "field")).toBe(textWidthPx("Start STAT", "button"));
    expect(TYPE_CLASSES.tab).toMatchObject({ capPx: 12, emPx: 17 });
    expect(TYPE_CLASSES.list).toMatchObject({ capPx: 11, emPx: 15 });
    expect(TYPE_CLASSES.key).toMatchObject({ capPx: 12, emPx: 17 });
    expect(TYPE_CLASSES.menuTitle).toMatchObject({ capPx: 14, emPx: 20 });
  });

  it("B8-SCR-096 three digits of valueXL are 193.5 px wide: three tabular digits of 69.16 px with the letter spacing between them", () => {
    expect(textWidthPx("000", "valueXL")).toBeCloseTo(3 * 69.16 - 14, 1);
    expect(Math.abs(textWidthPx("000", "valueXL") - 193.6)).toBeLessThanOrEqual(0.5);
  });

  it("B8-SCR-110 Start STAT in the class button is 66 to 72 px wide: its advance sum of 72.3 px less the left bearing of the S (the ink starts there) is inside that range", () => {
    const advance = textWidthPx("Start STAT", "button");
    const bearing =
      ((readLeftBearings(faceBytes("NotoSans-CondensedBold.ttf"), [[0x53, 0x53]]).get(0x53) ?? 0) *
        TYPE_CLASSES.button.emPx) /
      1000;
    expect(bearing).toBeGreaterThan(0.3);
    expect(advance).toBeCloseTo(72.3, 1);
    expect(advance - bearing).toBeGreaterThanOrEqual(66);
    expect(advance - bearing).toBeLessThanOrEqual(72);
  });

  it("B8-SCR-005 a character that the table does not hold has the width of a digit", () => {
    expect(textWidthPx("\u{1F600}", "winLabel")).toBe(textWidthPx("0", "winLabel"));
  });
});
