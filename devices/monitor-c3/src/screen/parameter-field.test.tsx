import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorC3FactoryProfile } from "@openresus/protocol";
import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { powerOn, profileWith } from "../machine/harness.test-support.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { PARAMETER_FIELD_IDS, fieldRect } from "./geometry.js";
import { parameterViews } from "./parameter-view.js";
import { ParameterField } from "./ParameterField.js";
import { renderScreen } from "./screen.test-support.js";
import { kpaOfMmHg } from "./text-format.js";
import { SCREEN_THEME } from "./theme.js";

import type { AlarmSymbolKind } from "./symbols/AlarmSymbols.js";
import type { PaletteName } from "./theme.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const en = createTranslator({ locale: "en", catalogues });
const cs = createTranslator({ locale: "cs", catalogues });

interface FieldOptions {
  readonly index?: number;
  readonly palette?: PaletteName;
  readonly highlighted?: boolean;
  readonly symbol?: AlarmSymbolKind;
  readonly value?: string;
  readonly lines?: readonly string[];
  readonly setup?: MonitorC3SetupProfile;
  readonly i18n?: typeof en;
}

/** One parameter field in an SVG, as the row draws it. */
function field(options: FieldOptions = {}): ReturnType<typeof render> {
  const index = options.index ?? 0;
  const views = parameterViews(
    options.setup ?? monitorC3FactoryProfile,
    options.setup?.co2.unit ?? "mmHg",
    options.i18n ?? en,
  );
  const view = views.at(index);
  if (view === undefined) {
    throw new Error("No such field");
  }
  return render(() => (
    <svg>
      <ParameterField
        view={view}
        rect={fieldRect(PARAMETER_FIELD_IDS.at(index) ?? "parameter1")}
        palette={options.palette ?? "inverted"}
        highlighted={options.highlighted ?? false}
        symbol={options.symbol ?? "bellOff"}
        value={options.value}
        valueLines={options.lines}
      />
    </svg>
  ));
}

function textAt(view: ReturnType<typeof render>, content: string): readonly [string, string] {
  const element = [...view.container.querySelectorAll("text")].find(
    (text) => text.textContent === content,
  );
  if (element === undefined) {
    throw new Error(`No text ${content}`);
  }
  return [element.getAttribute("x") ?? "", element.getAttribute("y") ?? ""];
}

describe("field anatomy", () => {
  it("C3-SCR-021 places the label at x +3 with capitals at y +6..+14, the unit at x +4 with capitals at y +35..+41, bold and regular", () => {
    const view = field();
    expect(textAt(view, "HR")).toEqual(["4", "40"]);
    expect(textAt(view, "1/min")).toEqual(["5", "67"]);
    const label = [...view.container.querySelectorAll("text")].find((t) => t.textContent === "HR");
    expect(label?.getAttribute("font-size")).toBe("13");
    const unit = [...view.container.querySelectorAll("text")].find(
      (t) => t.textContent === "1/min",
    );
    expect(unit?.getAttribute("font-size")).toBe("10");
  });

  it("C3-SCR-021 prints the limits right-aligned to x +121, the upper at y +22..+28 and the lower at y +35..+41", () => {
    const view = field();
    expect(textAt(view, "120")).toEqual(["123", "54"]);
    expect(textAt(view, "50")).toEqual(["123", "67"]);
    expect(
      [...view.container.querySelectorAll("text")].filter(
        (t) => t.getAttribute("text-anchor") === "end",
      ),
    ).toHaveLength(2);
  });

  it("C3-SCR-021 centres a value on x +71 with 28 px digits at y +9..+36 in the ExtraCondensed face", () => {
    const view = field({ value: "60" });
    expect(textAt(view, "60")).toEqual(["72", "62"]);
    const digits = [...view.container.querySelectorAll("text")].find((t) => t.textContent === "60");
    expect(digits?.getAttribute("font-size")).toBe("39");
    expect(digits?.getAttribute("text-anchor")).toBe("middle");
    expect(view.container.querySelector("[data-testid='no-value-bars']")).toBeNull();
  });

  it("C3-SCR-021 draws label, value, unit, limits and symbol in the parameter colour of the field", () => {
    const hr = field({ palette: "inverted" });
    expect(hr.container.querySelector("text")?.getAttribute("fill")).toBe(
      SCREEN_THEME.inverted.ecg,
    );
    cleanup();
    const co2 = field({ index: 4, palette: "default" });
    for (const text of co2.container.querySelectorAll("text")) {
      expect(text.getAttribute("fill")).toBe(SCREEN_THEME.default.co2);
    }
  });

  it("C3-SCR-021 puts the alarm symbol of 13 x 11 px at x +109..+121, y +4..+14 of its field", () => {
    const view = field({ index: 2 });
    const symbol = view.container.querySelector("[data-symbol='bell-off']");
    const lines = [...(symbol?.querySelectorAll("line") ?? [])];
    expect(symbol).not.toBeNull();
    expect(
      lines.some((line) => line.getAttribute("x1") === "366" && line.getAttribute("y1") === "41"),
    ).toBe(true);
  });
});

describe("fixed view fields", () => {
  it("C3-SCR-076 prints label, unit and colour of the five fields of the grid", () => {
    const views = parameterViews(monitorC3FactoryProfile, "mmHg", en);
    expect(views.map((view) => [view.label, view.unit, view.token])).toEqual([
      ["HR", "1/min", "ecg"],
      ["SpO2", "%", "spo2"],
      ["PR", "1/min", "spo2"],
      ["NIBP", "mmHg", "nibp"],
      ["CO2", "mmHg", "co2"],
    ]);
    expect(views.map((view) => view.field)).toEqual(PARAMETER_FIELD_IDS);
  });

  it("C3-SCR-016 draws all five fields without any sensor, each with label, unit, bars and the crossed bell", () => {
    const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS });
    powerOn(screen.harness);
    const fields = screen.view.container.querySelectorAll("[data-testid='parameter-field']");
    expect(fields).toHaveLength(5);
    for (const element of fields) {
      expect(element.querySelector("[data-symbol='bell-off']")).not.toBeNull();
    }
    expect(screen.view.container.querySelectorAll("[data-testid='no-value-bars']")).toHaveLength(3);
    const co2 = screen.view.container.querySelector(
      "[data-testid='parameter-field'][data-field='parameter5']",
    );
    expect(co2?.textContent).toContain("Sensor");
  });

  it("C3-SCR-017 offers the horizontal arrangement only: the five fields stand in one row", () => {
    const rows = new Set(PARAMETER_FIELD_IDS.map((id) => fieldRect(id).y));
    expect([...rows]).toEqual([25]);
  });

  it("C3-SCR-018 lays out fields of 126 x 46 px at x 1..126, 129..254, 257..382, 385..510 and 513..638, y 25..70", () => {
    const rects = PARAMETER_FIELD_IDS.map((id) => fieldRect(id));
    expect(rects.map((rect) => rect.x)).toEqual([1, 129, 257, 385, 513]);
    for (const rect of rects) {
      expect([rect.y, rect.width, rect.height]).toEqual([25, 126, 46]);
    }
    expect(rects[4] ? rects[4].x + rects[4].width - 1 : 0).toBe(638);
  });

  it("C3-SCR-032 shows two bars of 9 x 4 px with a 2 px gap at x +62..+81, y +25..+28 when there is no valid value", () => {
    const view = field({ index: 2 });
    const bars = [...view.container.querySelectorAll("[data-testid='no-value-bars'] rect")];
    expect(
      bars.map((bar) => [
        bar.getAttribute("x"),
        bar.getAttribute("y"),
        bar.getAttribute("width"),
        bar.getAttribute("height"),
      ]),
    ).toEqual([
      ["319", "50", "9", "4"],
      ["330", "50", "9", "4"],
    ]);
  });

  it("C3-SCR-032 shows --/-- and (--) in the NIBP field (OQ-536) and -- for a limit that is off", () => {
    const nibp = field({ index: 3 });
    expect(textAt(nibp, "--/--")).toEqual(["458", "45"]);
    expect(textAt(nibp, "(--)")).toEqual(["433", "64"]);
    cleanup();
    const spo2 = field({ index: 1 });
    const upper = [...spo2.container.querySelectorAll("text")].find(
      (t) => t.textContent === "--" && t.getAttribute("text-anchor") === "end",
    );
    expect(upper?.getAttribute("y")).toBe("54");
  });

  it("C3-SCR-023 draws the empty pulse bar of 24 x 11 px with its outline in the SpO2 field and keeps the contents inside the field", () => {
    const view = field({ index: 1 });
    const bar = view.container.querySelector("[data-testid='pulse-bar']");
    expect(bar?.getAttribute("stroke")).toBe(SCREEN_THEME.inverted.pulseBarOutline);
    expect(bar?.getAttribute("x")).toBe("149.5");
    expect(bar?.getAttribute("y")).toBe("57.5");
    expect(field({ index: 0 }).container.querySelector("[data-testid='pulse-bar']")).toBeNull();
    const rect = fieldRect("parameter2");
    for (const text of view.container.querySelectorAll("text")) {
      const x = Number(text.getAttribute("x"));
      expect(x).toBeGreaterThanOrEqual(rect.x);
      expect(x).toBeLessThanOrEqual(rect.x + rect.width);
    }
  });

  it("C3-SCR-034 writes a decimal with a point in English and a comma in Czech", () => {
    const kpa = profileWith({});
    const setup = { ...kpa, co2: { ...kpa.co2, unit: "kPa" } } as const;
    const english = parameterViews(setup, "kPa", en);
    const czech = parameterViews(setup, "kPa", cs);
    expect(english.at(4)?.limits).toEqual({ upper: "6.7", lower: "4.0" });
    expect(czech.at(4)?.limits).toEqual({ upper: "6,7", lower: "4,0" });
  });
});

describe("alarm-off look", () => {
  it("C3-SCR-024 draws no field in alarm inversion: every field keeps the background and its symbol is the crossed bell", () => {
    const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS });
    powerOn(screen.harness);
    for (const element of screen.view.container.querySelectorAll(
      "[data-testid='parameter-field']",
    )) {
      expect(element.querySelector("rect")?.getAttribute("fill")).toBe("#000000");
    }
  });

  it("C3-ALM-001 changes nothing for a value beyond a printed limit: the field stays as drawn", () => {
    const view = field({ value: "40" });
    expect(textAt(view, "50")).toEqual(["123", "67"]);
    expect(view.container.querySelector("rect")?.getAttribute("fill")).toBe("#000000");
    expect(view.container.querySelector("[data-symbol='bell-off']")).not.toBeNull();
  });

  it("C3-ALM-002 draws the crossed bell in the parameter colour in both palettes, in every field and every mode", () => {
    for (const palette of ["inverted", "default"] as const) {
      for (let index = 0; index < 5; index += 1) {
        const view = field({ index, palette });
        const symbol = view.container.querySelector("[data-symbol='bell-off']");
        expect(symbol?.getAttribute("stroke")).toBe(
          view.container.querySelector("text")?.getAttribute("fill"),
        );
        cleanup();
      }
    }
    for (const key of ["on", "aed", "manual"] as const) {
      const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS });
      powerOn(screen.harness, key);
      expect(screen.view.container.querySelectorAll("[data-symbol='bell-off']")).toHaveLength(5);
      cleanup();
    }
  });

  it("C3-ALM-003 prints the limits of the setup profile, upper above lower, and -- for a limit that is off", () => {
    const views = parameterViews(monitorC3FactoryProfile, "mmHg", en);
    expect(views.map((view) => view.limits)).toEqual([
      { upper: "120", lower: "50" },
      { upper: "--", lower: "90" },
      { upper: "120", lower: "50" },
      undefined,
      { upper: "50", lower: "30" },
    ]);
    const changed = profileWith({});
    const other = {
      ...changed,
      alarms: { ...changed.alarms, hrLimitsPerMin: { low: "off", high: 150 } },
    } as const;
    expect(parameterViews(other, "mmHg", en).at(0)?.limits).toEqual({ upper: "150", lower: "--" });
  });

  it("C3-ALM-003 prints the CO2 limits as 6.7 and 4.0 and the unit kPa when the profile says kPa", () => {
    const base = profileWith({});
    const setup = { ...base, co2: { ...base.co2, unit: "kPa" } } as const;
    const co2 = parameterViews(setup, "kPa", en).at(4);
    expect(co2?.limits).toEqual({ upper: "6.7", lower: "4.0" });
    expect(co2?.unit).toBe("kPa");
    expect(kpaOfMmHg(50)).toBe(6.7);
    expect(kpaOfMmHg(30)).toBe(4);
    expect(kpaOfMmHg(100)).toBe(13.3);
  });

  it("C3-ALM-004 draws the hourglass or the clock in place of the crossed bell, inside the 13 x 11 px alarm slot", () => {
    const hourglass = field({ index: 1, symbol: "hourglass" });
    expect(hourglass.container.querySelector("[data-symbol='hourglass']")).not.toBeNull();
    expect(hourglass.container.querySelector("[data-symbol='bell-off']")).toBeNull();
    cleanup();
    const clock = field({ index: 3, symbol: "clock" });
    expect(clock.container.querySelector("[data-symbol='clock']")).not.toBeNull();
    expect(clock.container.querySelector("[data-symbol='bell-off']")).toBeNull();
  });
});

describe("highlight and area texts", () => {
  it("C3-SCR-047 fills the whole field inside its separators with fieldHighlight while it is highlighted", () => {
    const view = field({ highlighted: true });
    const fill = view.container.querySelector("rect");
    expect(fill?.getAttribute("fill")).toBe(SCREEN_THEME.inverted.fieldHighlight);
    expect([
      fill?.getAttribute("x"),
      fill?.getAttribute("y"),
      fill?.getAttribute("width"),
      fill?.getAttribute("height"),
    ]).toEqual(["1", "25", "126", "46"]);
    cleanup();
    const light = field({ highlighted: true, palette: "default" });
    expect(light.container.querySelector("rect")?.getAttribute("fill")).toBe("#FFDB3A");
  });

  it("C3-MSG-020 draws the texts an area puts in the value position, centred line by line, instead of the bars (OQ-529)", () => {
    const view = field({ index: 4, lines: ["No", "Sensor"] });
    expect(textAt(view, "No")).toEqual(["584", "46"]);
    expect(textAt(view, "Sensor")).toEqual(["584", "62"]);
    expect(view.container.querySelector("[data-testid='no-value-bars']")).toBeNull();
  });
});

describe("value ranges", () => {
  it("C3-SCR-035 leaves the displayed ranges, the averaging and the update rates to the monitoring file: the field shows the text it is given", () => {
    expect(textAt(field({ value: "300" }), "300")).toEqual(["72", "62"]);
    cleanup();
    expect(textAt(field({ value: "18" }), "18")).toEqual(["72", "62"]);
    expect(textAt(field({ value: "999" }), "999")).toEqual(["72", "62"]);
  });
});
