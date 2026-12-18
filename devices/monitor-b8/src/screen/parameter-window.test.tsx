import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { ParameterWindow } from "./ParameterWindow.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME } from "./theme.js";
import { etLabelRight, MAIN_VALUE_CENTRE_X } from "./window-layout.js";
import { limitsLayoutOf } from "./window-limits.js";
import { lineLayoutOf } from "./window-lines.js";
import { windowsOf } from "./windows.js";

import type { WindowView } from "./windows.js";

afterEach(cleanup);

const i18n = createTranslator({ locale: "en", catalogues });

/** The view of a window of the factory page for a profile. */
function viewOf(id: string, settings: MonitorB8SetupProfile = monitorB8FactoryProfile): WindowView {
  const found = windowsOf(settings, i18n).find((view) => view.id === id);
  if (found === undefined) {
    throw new Error(`No window ${id}`);
  }
  return found;
}

function renderWindow(view: WindowView, focused = false, translator = i18n): HTMLElement {
  return render(() => (
    <svg>
      <ParameterWindow view={view} focused={focused} i18n={translator} />
    </svg>
  )).container;
}

function part(root: Element, id: string): Element {
  const found = root.querySelector(`[data-testid='${id}']`);
  if (found === null) {
    throw new Error(`No ${id}`);
  }
  return found;
}

/** A rectangle of the separator glyph: its left, top, width and height. */
interface GlyphRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The three rectangles of the separator glyph of a rendered window, from the low stroke to the high stroke. */
function glyphRects(root: Element): readonly GlyphRect[] {
  return [...part(root, "limit-glyph").querySelectorAll("rect")].map((rect): GlyphRect => ({
    x: Number(rect.getAttribute("x")),
    y: Number(rect.getAttribute("y")),
    width: Number(rect.getAttribute("width")),
    height: Number(rect.getAttribute("height")),
  }));
}

function attribute(element: Element, name: string): string {
  return element.getAttribute(name) ?? "";
}

describe("MonitorB8 parameter windows: header", () => {
  it("B8-SCR-009 a window draws no outline of its own and is placed at its box: HR x 961, y 108", () => {
    const root = renderWindow(viewOf("hr"));
    expect(attribute(part(root, "window-hr"), "transform")).toBe("translate(961 108)");
    // The separator grid draws the lines (separator-grid.test.ts); the window has no rect and no stroke of the frame colour.
    expect(root.querySelectorAll("rect")).toHaveLength(
      part(root, "limit-glyph").querySelectorAll("rect").length,
    );
    expect(root.querySelector(`[stroke='${SCREEN_THEME.windowFrame}']`)).toBeNull();
    for (const id of ["spo2", "co2", "temp", "nibp"]) {
      const other = renderWindow(viewOf(id));
      expect(other.querySelector(`[stroke='${SCREEN_THEME.windowFrame}']`)).toBeNull();
      expect(other.querySelector(`[fill='${SCREEN_THEME.windowFrame}']`)).toBeNull();
      cleanup();
    }
  });

  it("B8-SCR-038 B8-SCR-048 the label at +4, +6 and the unit centred on x +90 with its capitals at +6 in the parameter colour and the type class winLabel: HR /min, relative to the corner of an upper and of a lower window", () => {
    for (const id of ["hr", "temp", "nibp"]) {
      const root = renderWindow(viewOf(id));
      const label = part(root, "window-label");
      const unit = part(root, "window-unit");
      expect([attribute(label, "x"), attribute(label, "y")]).toEqual(["4", "18"]);
      // The unit is centred: its x is the centre of the column, the anchor is the middle.
      expect([attribute(unit, "x"), attribute(unit, "y")]).toEqual(["90", "18"]);
      expect(attribute(unit, "text-anchor")).toBe("middle");
      expect(attribute(label, "fill")).toBe(SCREEN_THEME[viewOf(id).colour]);
      expect(attribute(unit, "fill")).toBe(SCREEN_THEME[viewOf(id).colour]);
      expect(attribute(label, "data-face")).toBe("text");
      cleanup();
    }
    const hr = renderWindow(viewOf("hr"));
    expect([part(hr, "window-label").textContent, part(hr, "window-unit").textContent]).toEqual([
      "HR",
      "/min",
    ]);
  });

  it("B8-SCR-039 B8-SCR-118 the limits end 8 px left of the window width: the low limit, the glyph and the high limit, 50 and 150 in the HR window, x +309", () => {
    const root = renderWindow(viewOf("hr"));
    const low = part(root, "limit-low");
    const high = part(root, "limit-high");
    expect([low.textContent, high.textContent]).toEqual(["50", "150"]);
    expect([attribute(high, "text-anchor"), attribute(high, "x"), attribute(high, "y")]).toEqual([
      "end",
      "309",
      "18",
    ]);
    const layout = limitsLayoutOf(viewOf("hr").limits, "OFF", 317);
    expect(Number(attribute(low, "x"))).toBeCloseTo(layout.lowRight, 6);
    expect(glyphRects(root)[0]?.x).toBe(layout.glyphLeft);
  });

  it("B8-SCR-039 the high limit of the temperature window ends at +307 and the limits of the NIBP window at +309", () => {
    expect(attribute(part(renderWindow(viewOf("temp")), "limit-high"), "x")).toBe("307");
    cleanup();
    expect(attribute(part(renderWindow(viewOf("nibp")), "limit-high"), "x")).toBe("309");
  });

  it("B8-SCR-039 a limit that is off reads OFF: 90 and OFF in the SpO2 window", () => {
    const root = renderWindow(viewOf("spo2"));
    expect([part(root, "limit-low").textContent, part(root, "limit-high").textContent]).toEqual([
      "90",
      "OFF",
    ]);
  });

  it("B8-SCR-039 B8-SCR-114 OFF is translated like the other words of the device, VYP in Czech and ВИМК in Ukrainian, and the limits are laid out with the width of the Cyrillic letters", () => {
    for (const [locale, off] of [
      ["cs", "VYP"],
      ["uk", "ВИМК"],
    ] as const) {
      const translator = createTranslator({ locale, catalogues });
      const root = renderWindow(viewOf("spo2"), false, translator);
      expect(part(root, "limit-high").textContent).toBe(off);
      const layout = limitsLayoutOf(viewOf("spo2").limits, off, 317);
      expect(Number(attribute(part(root, "limit-low"), "x"))).toBeCloseTo(layout.lowRight, 6);
      expect(textWidthPx(off, "winLabel")).toBeGreaterThan(20);
      cleanup();
    }
  });

  it("B8-SCR-039 a limited sub-value has its prefix before the limits: SYS 80 and 180 in the NIBP window, SYS to the left of 80", () => {
    const root = renderWindow(viewOf("nibp"));
    expect([
      part(root, "limit-prefix").textContent,
      part(root, "limit-low").textContent,
      part(root, "limit-high").textContent,
    ]).toEqual(["SYS", "80", "180"]);
    expect(Number(attribute(part(root, "limit-prefix"), "x"))).toBeLessThan(
      Number(attribute(part(root, "limit-low"), "x")) - textWidthPx("80", "winLabel"),
    );
    cleanup();
    expect(renderWindow(viewOf("hr")).querySelector("[data-testid='limit-prefix']")).toBeNull();
  });

  it("B8-SCR-040 the limit separator is a vector rising step of three rectangles, not a font character: a group of the parameter colour", () => {
    const root = renderWindow(viewOf("hr"));
    const glyph = part(root, "limit-glyph");
    expect(glyph.tagName.toLowerCase()).toBe("g");
    expect(attribute(glyph, "fill")).toBe(SCREEN_THEME.ecg);
    expect(glyphRects(root)).toHaveLength(3);
    expect(root.textContent).not.toMatch(/[⌐┘┐┌└]/u);
  });

  it("B8-SCR-040 the separator is 8 px wide and as high as the digits: a low stroke of 3 px, a vertical stroke of 2 px over the 12 px cap height from +6 to +18 and a high stroke of 3 px, all 2 px thick, on whole pixels", () => {
    const rects = glyphRects(renderWindow(viewOf("hr")));
    const left = rects[0]?.x ?? 0;
    // The low stroke is at the bottom (rows 16..17), the high stroke at the top (rows 6..7), the vertical stroke between them: 8 px in all.
    expect(rects).toEqual([
      { x: left, y: 16, width: 3, height: 2 },
      { x: left + 3, y: 6, width: 2, height: 12 },
      { x: left + 5, y: 6, width: 3, height: 2 },
    ]);
    expect(Number.isInteger(left)).toBe(true);
  });

  it("B8-SCR-041 B8-ALM-096 the crossed bell of 14 x 14 px in the parameter colour stands left of the limits with 6 px space while the alarm is off, and not otherwise", () => {
    const off = {
      ...monitorB8FactoryProfile,
      alarms: { ...monitorB8FactoryProfile.alarms, hr: { enabled: false, high: 150, low: 50 } },
    };
    const root = renderWindow(viewOf("hr", off));
    const bell = part(root, "alarm-off-bell");
    const layout = limitsLayoutOf(viewOf("hr", off).limits, "OFF", 317);
    expect(attribute(bell, "transform")).toBe(`translate(${String(layout.bellLeft)} 5)`);
    expect(bell.querySelector("path")?.getAttribute("fill")).toBe(SCREEN_THEME.ecg);
    expect(layout.bellLeft + 14 + 6).toBeCloseTo(
      layout.lowRight - textWidthPx("50", "winLabel"),
      6,
    );
    cleanup();
    expect(renderWindow(viewOf("hr")).querySelector("[data-testid='alarm-off-bell']")).toBeNull();
  });

  it("B8-SCR-043 B8-MSG-007 a window message replaces the limits at their place, ending where they end, in the parameter colour and the type class winLabel, and the limits are hidden", () => {
    const view = { ...viewOf("spo2"), message: "Probe off" };
    const root = renderWindow(view);
    const message = part(root, "window-message");
    expect(message.textContent).toBe("Probe off");
    expect([
      attribute(message, "text-anchor"),
      attribute(message, "x"),
      attribute(message, "y"),
    ]).toEqual(["end", "309", "18"]);
    expect(attribute(message, "fill")).toBe(SCREEN_THEME.spo2);
    expect(root.querySelector("[data-testid='window-limits']")).toBeNull();
    expect(root.querySelector("[data-testid='limit-low']")).toBeNull();
  });

  it("B8-SCR-043 B8-SCR-041 B8-MSG-007 the alarm-off symbol stays left of a window message", () => {
    const view = { ...viewOf("spo2"), message: "Probe off", alarmOff: true };
    expect(renderWindow(view).querySelector("[data-testid='alarm-off-bell']")).not.toBeNull();
  });

  it("B8-SCR-079 B8-SCR-044 the focused window has the 3 px focus outline in the focus colour on its outer edge, and the others have none", () => {
    const focused = renderWindow(viewOf("nibp"), true);
    const outline = part(focused, "focus-outline");
    expect([attribute(outline, "stroke"), attribute(outline, "stroke-width")]).toEqual([
      SCREEN_THEME.focus,
      "3",
    ]);
    expect(attribute(part(focused, "window-nibp"), "data-focused")).toBe("true");
    cleanup();
    expect(
      renderWindow(viewOf("nibp"), false).querySelector("[data-testid='focus-outline']"),
    ).toBeNull();
  });
});

/** The spans of a line of parts: their text, role and class. */
interface RenderedPart {
  readonly text: string;
  readonly role: string;
  readonly typeClass: string;
  readonly x: number;
}

/** The spans of the line with a test id. */
function partsOf(root: Element, id: string): readonly RenderedPart[] {
  return [...part(root, id).querySelectorAll("tspan")].map((span): RenderedPart => ({
    text: span.textContent,
    role: attribute(span, "data-part"),
    typeClass: attribute(span, "class"),
    x: Number(attribute(span, "x")),
  }));
}

describe("MonitorB8 parameter windows: values", () => {
  it("B8-SCR-042 B8-SCR-095 B8-SCR-119 the HR value is three dashes in valueXL in the parameter colour, centred on x +173 with the digits starting at +69", () => {
    const root = renderWindow(viewOf("hr"));
    const value = part(root, "window-value");
    expect(value.textContent).toBe("---");
    expect(attribute(value, "fill")).toBe(SCREEN_THEME.ecg);
    // The class is tracked, so the text is drawn from its left edge (B8-SCR-005, B8-SCR-096).
    expect(attribute(value, "text-anchor")).toBe("start");
    expect(attribute(value, "data-face")).toBe("text");
    expect(Number(attribute(value, "x"))).toBeCloseTo(
      MAIN_VALUE_CENTRE_X.hr - textWidthPx("---", "valueXL") / 2,
      6,
    );
    // The digits of 100 px start at +69, centred vertically in the value area from +26 to 2 px above the bottom.
    expect(attribute(value, "y")).toBe("169");
  });

  it("B8-SCR-119 OQ-1368 the SpO2 value is centred on x +182 with the digits starting at +60", () => {
    const root = renderWindow(viewOf("spo2"));
    const value = part(root, "window-value");
    expect(value.textContent).toBe("---");
    expect(attribute(value, "fill")).toBe(SCREEN_THEME.spo2);
    expect(Number(attribute(value, "x"))).toBeCloseTo(182 - textWidthPx("---", "valueXL") / 2, 6);
    expect(attribute(value, "y")).toBe("160");
  });

  it("B8-SCR-119 B8-SPO-001 the PR line PR --- /min has the prefix and the unit in winLabel and the number in valueSecondary, centred on the window with its baseline 14 px above the bottom", () => {
    const root = renderWindow(viewOf("spo2"));
    const pr = part(root, "window-pulse-rate");
    expect(pr.textContent).toBe("PR --- /min");
    expect(attribute(pr, "y")).toBe("198");
    expect(attribute(pr, "fill")).toBe(SCREEN_THEME.spo2);
    const rendered = partsOf(root, "window-pulse-rate");
    expect(rendered.map((each) => [each.text, each.role])).toEqual([
      ["PR", "prefix"],
      ["---", "value"],
      ["/min", "unit"],
    ]);
    expect(rendered[0]?.typeClass).toContain("winLabel");
    expect(rendered[1]?.typeClass).toContain("valueSecondary");
    expect(rendered[2]?.typeClass).toContain("winLabel");
    const layout = lineLayoutOf({ prefix: "PR", value: "---", unit: "/min" }, "centre", 158.5);
    expect(rendered.map((each) => each.x)).toEqual(layout.parts.map((each) => each.x));
  });

  it("B8-SPO-001 the PR line is not drawn while Show Pulse Rate is off", () => {
    const off = {
      ...monitorB8FactoryProfile,
      spo2: { ...monitorB8FactoryProfile.spo2, showPulseRate: false },
    };
    expect(
      renderWindow(viewOf("spo2", off)).querySelector("[data-testid='window-pulse-rate']"),
    ).toBeNull();
  });

  it("B8-SCR-119 OQ-1368 the CO2 window: EtCO2 in valueXL centred on +173, Et ending at +99.3 with its capitals on the top of the digits, RR as the PR line and Fi at +8 one pitch of 31 px above it", () => {
    const root = renderWindow(viewOf("co2"));
    const value = part(root, "window-value");
    expect(value.textContent).toBe("---");
    expect(attribute(value, "fill")).toBe(SCREEN_THEME.co2);
    expect(Number(attribute(value, "x"))).toBeCloseTo(173 - textWidthPx("---", "valueXL") / 2, 6);
    const et = part(root, "window-et");
    expect(et.textContent).toBe("Et");
    expect(attribute(et, "text-anchor")).toBe("end");
    expect(Number(attribute(et, "x"))).toBeCloseTo(etLabelRight(), 6);
    expect(Number(attribute(et, "x"))).toBeCloseTo(99.3, 1);
    // The capitals of Et (12 px) start at the top of the digits.
    expect(Number(attribute(et, "y")) - 12).toBe(Number(attribute(value, "y")) - 100);
    const fi = part(root, "window-fi");
    const rr = part(root, "window-rr");
    expect([fi.textContent, rr.textContent]).toEqual(["Fi ---", "RR --- /min"]);
    expect(Number(attribute(rr, "y")) - Number(attribute(fi, "y"))).toBe(31);
    expect(attribute(rr, "y")).toBe("199");
    // Fi starts at +8, the unit of Fi is empty.
    expect(partsOf(root, "window-fi").map((each) => each.role)).toEqual(["prefix", "value"]);
    expect(partsOf(root, "window-fi")[0]?.x).toBe(8);
    expect(partsOf(root, "window-rr").map((each) => each.role)).toEqual([
      "prefix",
      "value",
      "unit",
    ]);
  });

  it("B8-SCR-119 B8-TMP-001 the temperature value is in valueS centred on x +263 with the digits starting at +97 in the lower slot", () => {
    const root = renderWindow(viewOf("temp"));
    const value = part(root, "window-value");
    expect(value.textContent).toBe("---");
    expect(attribute(value, "fill")).toBe(SCREEN_THEME.temp);
    // The slot is 315 x 209: the digits of 39 px start at +97.
    expect(Number(attribute(value, "x"))).toBeCloseTo(263 - textWidthPx("---", "valueS") / 2, 6);
    expect(attribute(value, "y")).toBe("136");
  });

  it("B8-SCR-119 B8-NBP-002 B8-NBP-004 the NIBP window shows ---/--- in valueL from +8 with SYS and DIA above their parts and (---) in valueXS from +34 with M above", () => {
    const root = renderWindow(viewOf("nibp"));
    const primary = part(root, "window-nibp-primary");
    const secondary = part(root, "window-nibp-secondary");
    expect([primary.textContent, secondary.textContent]).toEqual(["---/---", "(---)"]);
    // Left-aligned: a tracked class is drawn from its left edge, which is the x of the row.
    expect([attribute(primary, "text-anchor"), attribute(primary, "x")]).toEqual(["start", "8"]);
    expect(attribute(secondary, "x")).toBe("34");
    expect(attribute(primary, "class")).toContain("valueL");
    expect(attribute(secondary, "class")).toContain("valueXS");
    expect(attribute(primary, "fill")).toBe(SCREEN_THEME.nibp);
    const labels = [
      ...root.querySelectorAll(
        "[data-testid$='-nibp-primary-label'], [data-testid$='-nibp-secondary-label']",
      ),
    ].map((label) => label.textContent);
    expect(labels).toEqual(["SYS", "DIA", "M"]);
    // The digits of the larger line start at +57, its labels' capitals at +26; the smaller line at +158 and +136.
    expect(attribute(primary, "y")).toBe("123");
    expect(attribute(part(root, "window-nibp-primary-label"), "y")).toBe("38");
    expect(attribute(secondary, "y")).toBe("186");
    expect(attribute(part(root, "window-nibp-secondary-label"), "y")).toBe("148");
  });

  it("B8-SCR-119 B8-NBP-003 OQ-1368 with the format (Mean) Sys/Dia the larger line is (---) and the smaller one ---/---, in the same two rows", () => {
    const view = viewOf("nibp", {
      ...monitorB8FactoryProfile,
      nibp: { ...monitorB8FactoryProfile.nibp, displayFormat: "meanSysDia" },
    });
    const root = renderWindow(view);
    expect(part(root, "window-nibp-primary").textContent).toBe("(---)");
    expect(part(root, "window-nibp-secondary").textContent).toBe("---/---");
    expect(attribute(part(root, "window-nibp-primary"), "x")).toBe("8");
    expect(attribute(part(root, "window-nibp-secondary"), "x")).toBe("34");
  });

  it("B8-SCR-045 a window in alarm shows its numeric inside a box of the priority fill that encloses the digits with 4 px padding, the digits in alarmWindowText", () => {
    for (const [alarm, fill] of [
      ["high", "alarmHighFill"],
      ["medium", "alarmMediumFill"],
      ["low", "alarmLowFill"],
    ] as const) {
      const root = renderWindow({ ...viewOf("hr"), alarm });
      const box = part(root, "window-value-alarm-fill");
      const value = part(root, "window-value");
      expect(attribute(box, "fill")).toBe(entryOf(SCREEN_THEME, fill));
      expect(attribute(value, "fill")).toBe(SCREEN_THEME.alarmWindowText);
      const width = textWidthPx("---", "valueXL");
      expect(Number(attribute(box, "width"))).toBeCloseTo(width + 8, 6);
      expect(Number(attribute(box, "height"))).toBe(100 + 8);
      expect(Number(attribute(box, "y"))).toBe(Number(attribute(value, "y")) - 100 - 4);
      // The digits are drawn from their left edge, the box starts 4 px before it.
      expect(Number(attribute(box, "x"))).toBeCloseTo(Number(attribute(value, "x")) - 4, 6);
      cleanup();
    }
  });

  it("B8-SCR-045 a window that is not in alarm has no fill and its value keeps the parameter colour", () => {
    const root = renderWindow(viewOf("hr"));
    expect(root.querySelector("[data-testid='window-value-alarm-fill']")).toBeNull();
    expect(attribute(part(root, "window-value"), "fill")).toBe(SCREEN_THEME.ecg);
  });

  it("B8-SCR-012 B8-SCR-095 without a valid value the window keeps its label, unit and limits and shows dashes in every value field", () => {
    for (const id of ["hr", "spo2", "co2", "temp", "nibp"]) {
      const root = renderWindow(viewOf(id));
      expect(part(root, "window-label").textContent).not.toBe("");
      expect(part(root, "limit-low").textContent).not.toBe("");
      const values = [...root.querySelectorAll("[data-testid='window-values'] text")].map(
        (text) => text.textContent,
      );
      expect(values.length).toBeGreaterThan(0);
      for (const text of values.filter(
        (value) =>
          value !== "Et" && !["SYS", "DIA", "M", "ECG", "*", "Adult", "Manual"].includes(value),
      )) {
        expect(text).toMatch(/---/u);
      }
      cleanup();
    }
  });
});
