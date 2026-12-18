import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { textWidthPx } from "./text-metrics.js";
import { LINE_PART_GAP_PX } from "./window-layout.js";
import { LINE_VALUE_MARKER, lineLayoutOf, windowLineOf } from "./window-lines.js";

import type { WindowLine } from "./window-lines.js";

/** The text of a catalogue entry of a line in a language with the number replaced by the marker. */
function templateOf(locale: "en" | "cs" | "uk", key: "linePr" | "lineFi" | "lineRr"): string {
  const i18n = createTranslator({ locale, catalogues });
  return i18n.t(`device.monitorB8.screen.${key}`, { value: LINE_VALUE_MARKER });
}

/** The text of a catalogue entry with a number, as the screen showed it before it was split. */
function wholeOf(
  locale: "en" | "cs" | "uk",
  key: "linePr" | "lineFi" | "lineRr",
  value: string,
): string {
  const i18n = createTranslator({ locale, catalogues });
  return i18n.t(`device.monitorB8.screen.${key}`, { value });
}

/** The text of a line as the screen shows it: the parts with one space between them. */
function lineText(line: WindowLine): string {
  return [line.prefix, line.value, line.unit].filter((part) => part !== "").join(" ");
}

describe("MonitorB8 window lines", () => {
  it.each(["en", "cs", "uk"] as const)(
    "B8-SCR-119 B8-SPO-001 B8-CO2-002 the catalogue texts of PR, Fi and RR split into prefix, number and unit and read as before in %s",
    (locale) => {
      const pr = windowLineOf(templateOf(locale, "linePr"), "60");
      const fi = windowLineOf(templateOf(locale, "lineFi"), "0");
      const rr = windowLineOf(templateOf(locale, "lineRr"), "---");
      expect(pr).toEqual({ prefix: "PR", value: "60", unit: "/min" });
      expect(fi).toEqual({ prefix: "Fi", value: "0", unit: "" });
      expect(rr).toEqual({ prefix: "RR", value: "---", unit: "/min" });
      expect(lineText(pr)).toBe(wholeOf(locale, "linePr", "60"));
      expect(lineText(fi)).toBe(wholeOf(locale, "lineFi", "0"));
      expect(lineText(rr)).toBe(wholeOf(locale, "lineRr", "---"));
    },
  );

  it("B8-SCR-119 a text without the marker is one prefix and a text with only the marker has no prefix and no unit", () => {
    expect(windowLineOf("Fi", "1")).toEqual({ prefix: "Fi", value: "1", unit: "" });
    expect(windowLineOf(LINE_VALUE_MARKER, "1")).toEqual({ prefix: "", value: "1", unit: "" });
    expect(lineText({ prefix: "", value: "1", unit: "" })).toBe("1");
  });

  it("B8-SCR-119 the parts of PR are placed 18 px apart between their advance boxes and the group is centred on the given x", () => {
    const line = { prefix: "PR", value: "60", unit: "/min" };
    const layout = lineLayoutOf(line, "centre", 158.5);
    const prefixWidth = textWidthPx("PR", "winLabel");
    const valueWidth = textWidthPx("60", "valueSecondary");
    const total = prefixWidth + valueWidth + textWidthPx("/min", "winLabel") + 2 * LINE_PART_GAP_PX;
    expect(layout.width).toBeCloseTo(total, 6);
    expect(layout.left).toBeCloseTo(158.5 - total / 2, 6);
    expect(layout.parts.map((part) => part.role)).toEqual(["prefix", "value", "unit"]);
    expect(layout.parts.map((part) => part.typeClass)).toEqual([
      "winLabel",
      "valueSecondary",
      "winLabel",
    ]);
    expect(layout.parts[0]?.x).toBeCloseTo(layout.left, 6);
    expect(layout.parts[1]?.x).toBeCloseTo(layout.left + prefixWidth + 18, 6);
    expect(layout.parts[2]?.x).toBeCloseTo(layout.left + prefixWidth + valueWidth + 36, 6);
    // The centre of the group is the centre of the window: the right end is as far from 158.5 as the left end.
    expect(layout.left + layout.width - 158.5).toBeCloseTo(158.5 - layout.left, 6);
  });

  it("B8-SCR-119 OQ-1368 Fi has no unit and no gap after its number and starts at the given left edge", () => {
    const layout = lineLayoutOf({ prefix: "Fi", value: "0", unit: "" }, "start", 8);
    expect(layout.left).toBe(8);
    expect(layout.parts.map((part) => part.role)).toEqual(["prefix", "value"]);
    expect(layout.parts[0]?.x).toBe(8);
    expect(layout.width).toBeCloseTo(
      textWidthPx("Fi", "winLabel") + 18 + textWidthPx("0", "valueSecondary"),
      6,
    );
  });
});
