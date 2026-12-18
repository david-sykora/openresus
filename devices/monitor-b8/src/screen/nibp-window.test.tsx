import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { pressAuto, pressStart, pressStat } from "../nibp/nibp-commands.js";
import { advanceNibp } from "../nibp/nibp-step.js";
import { nibpViewOf, windowViewOf } from "../nibp/nibp-view.js";
import { freshStep, inputWith } from "../nibp/nibp.test-support.js";
import { NIBP_WINDOW } from "./layout.js";
import {
  NIBP_BAR_GAP_PX,
  NIBP_BAR_HEIGHT_PX,
  NIBP_BAR_WIDTH_PX,
  NIBP_BOTTOM_BASELINE_INSET_PX,
  NIBP_BOTTOM_RIGHT_INSET_PX,
  NIBP_CUFF_ROW_PITCH_PX,
  NIBP_CUFF_SIZE_GAP_PX,
  NIBP_MODE_CAP_TOP,
  NIBP_MODE_LEFT_PX,
  NIBP_ROWS,
  NIBP_STAT_GAP_PX,
  NIBP_TIME_RIGHT_PX,
  nibpBottomLayoutOf,
  nibpCuffSizeLeft,
  nibpLabelCentres,
} from "./nibp-layout.js";
import { ParameterWindow } from "./ParameterWindow.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";
import { messageLayoutOf } from "./window-limits.js";
import { windowsOf } from "./windows.js";

import type { LocalTimeOf } from "../local-time.js";
import type { NibpStep } from "../nibp/nibp-effects.js";
import type { WindowView } from "./windows.js";

afterEach(cleanup);

const EN = createTranslator({ locale: "en", catalogues });

/** The local time of a session that starts at local midnight. */
const SESSION_AT_MIDNIGHT: LocalTimeOf = (clockMs) => clockMs;

/** The NIBP window of a state at a time, for settings and a language. */
function windowAt(
  step: NibpStep,
  nowMs: number,
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
  i18n = EN,
): WindowView {
  const nibp = windowViewOf(
    nibpViewOf(advanceNibp(step, inputWith(), nowMs).state, nowMs),
    SESSION_AT_MIDNIGHT,
  );
  const found = windowsOf(settings, i18n, undefined, nibp).find((view) => view.id === "nibp");
  if (found === undefined) {
    throw new Error("No NIBP window");
  }
  return found;
}

function draw(view: WindowView, i18n = EN): HTMLElement {
  return render(() => (
    <svg>
      <ParameterWindow view={view} focused={false} i18n={i18n} />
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

function maybe(root: Element, id: string): Element | null {
  return root.querySelector(`[data-testid='${id}']`);
}

function attribute(element: Element, name: string): string {
  return element.getAttribute(name) ?? "";
}

function settingsWith(
  nibp: Partial<MonitorB8SetupProfile["nibp"]>,
  alarms: Partial<MonitorB8SetupProfile["alarms"]> = {},
): MonitorB8SetupProfile {
  return {
    ...monitorB8FactoryProfile,
    nibp: { ...monitorB8FactoryProfile.nibp, ...nibp },
    alarms: { ...monitorB8FactoryProfile.alarms, ...alarms },
  };
}

/** A manual measurement that has its result: 126/81 at 8:32 of the clock. */
function resultAt8h32(): NibpStep {
  const start = (8 * 60 + 32) * 60_000;
  return advanceNibp(pressStart(freshStep(), inputWith(), start), inputWith(), start + 21_700);
}

describe("MonitorB8 NIBP window: header and values", () => {
  it("B8-NBP-001 OQ-1450 B8-SCR-038 the header reads NIBP, mmHg centred on +90 and the cuff size Adult 12 px right of the unit", () => {
    const root = draw(windowAt(freshStep(), 0));
    expect(part(root, "window-label").textContent).toBe("NIBP");
    expect(part(root, "window-unit").textContent).toBe("mmHg");
    const size = part(root, "nibp-cuff-size");
    expect(size.textContent).toBe("Adult");
    expect(attribute(size, "x")).toBe(String(nibpCuffSizeLeft("mmHg")));
    // The unit is centred on +90, so its right edge is half its width further right.
    expect(nibpCuffSizeLeft("mmHg")).toBe(
      90 + textWidthPx("mmHg", "winLabel") / 2 + NIBP_CUFF_SIZE_GAP_PX,
    );
    expect(attribute(part(root, "window-unit"), "x")).toBe("90");
    expect(attribute(size, "y")).toBe("18");
    expect(attribute(size, "fill")).toBe(SCREEN_THEME.nibp);
  });

  it("B8-NBP-002 B8-NBP-027 B8-SCR-119 Sys/Dia (Mean): SYS and DIA over a large 126/ 81 in valueL from +8 and M over (96) in valueXS from +34 below it", () => {
    const view = windowAt(resultAt8h32(), (8 * 60 + 32) * 60_000 + 22_000);
    const root = draw(view);
    const primary = part(root, "window-nibp-primary");
    const secondary = part(root, "window-nibp-secondary");
    expect(primary.textContent).toBe("126/ 81");
    expect(secondary.textContent).toBe("(96)");
    expect(attribute(primary, "class")).toContain("valueL");
    expect(attribute(secondary, "class")).toContain("valueXS");
    // The edges: +8 and +34; the digits start at +57 (66 px high) and +158 (28 px high).
    expect([attribute(primary, "x"), attribute(secondary, "x")]).toEqual(["8", "34"]);
    expect([attribute(primary, "y"), attribute(secondary, "y")]).toEqual(["123", "186"]);
    const labels = [...root.querySelectorAll("[data-testid='window-nibp-primary-label']")];
    expect(labels.map((e) => e.textContent)).toEqual(["SYS", "DIA"]);
    expect(part(root, "window-nibp-secondary-label").textContent).toBe("M");
    // Each label stands over its part: the capitals at +26 for the larger line and at +136 for the smaller one.
    expect(labels.map((label) => attribute(label, "y"))).toEqual(["38", "38"]);
    expect(attribute(part(root, "window-nibp-secondary-label"), "y")).toBe("148");
    const centres = nibpLabelCentres("126/ 81", 8, 2, "valueL");
    expect(labels.map((label) => attribute(label, "text-anchor"))).toEqual(["middle", "middle"]);
    expect(labels.map((label) => Number(attribute(label, "x")))).toEqual(centres);
    expect(Number(attribute(part(root, "window-nibp-secondary-label"), "x"))).toBeCloseTo(
      34 + textWidthPx("(96)", "valueXS") / 2,
      6,
    );
  });

  it("B8-NBP-003 B8-SCR-119 OQ-1368 (Mean) Sys/Dia: M over a large (96) in the first row, SYS and DIA over a smaller 126 / 81 in the second row; a change of the format applies at once", () => {
    const view = windowAt(
      resultAt8h32(),
      (8 * 60 + 32) * 60_000 + 22_000,
      settingsWith({ displayFormat: "meanSysDia" }),
    );
    const root = draw(view);
    expect(part(root, "window-nibp-primary").textContent).toBe("(96)");
    expect(part(root, "window-nibp-secondary").textContent).toBe("126 / 81");
    expect(attribute(part(root, "window-nibp-primary"), "class")).toContain("valueL");
    expect(attribute(part(root, "window-nibp-secondary"), "class")).toContain("valueXS");
    expect(part(root, "window-nibp-primary-label").textContent).toBe("M");
    expect([
      attribute(part(root, "window-nibp-primary"), "x"),
      attribute(part(root, "window-nibp-secondary"), "x"),
    ]).toEqual(["8", "34"]);
  });

  it("B8-NBP-004 before the first result and after a failure the values read ---/--- and (---)", () => {
    const fresh = draw(windowAt(freshStep(), 0));
    expect(part(fresh, "window-nibp-primary").textContent).toBe("---/---");
    expect(part(fresh, "window-nibp-secondary").textContent).toBe("(---)");
    // The dashes use the same rows as digits: valueL from +8 and valueXS from +34.
    expect(attribute(part(fresh, "window-nibp-primary"), "x")).toBe("8");
    expect(attribute(part(fresh, "window-nibp-secondary"), "x")).toBe("34");
    expect(attribute(part(fresh, "window-nibp-primary"), "class")).toContain("valueL");
    cleanup();
    const failed = advanceNibp(
      pressStart({ ...resultAt8h32(), armed: "motion" }, inputWith(), 50_000_000),
      inputWith(),
      50_000_000 + 40_000,
    );
    const root = draw(windowAt(failed, 50_000_000 + 40_000));
    expect(part(root, "window-nibp-primary").textContent).toBe("---/---");
    expect(part(root, "window-nibp-secondary").textContent).toBe("(---)");
  });

  it("B8-NBP-004 B8-NBP-030 a pulseless snapshot shows the dashes too and the message Weak pulsation", () => {
    const input = inputWith({ systolic: undefined });
    const started = pressStart(freshStep(), input, 0);
    const ended = advanceNibp(started, input, 21_700);
    const view = windowsOf(
      monitorB8FactoryProfile,
      EN,
      undefined,
      windowViewOf(nibpViewOf(ended.state, 21_700), SESSION_AT_MIDNIGHT),
    ).find((entry) => entry.id === "nibp");
    expect(view?.message).toBe("Weak pulsation");
    const root = draw(view ?? windowAt(freshStep(), 0));
    expect(part(root, "window-nibp-primary").textContent).toBe("---/---");
  });
});

describe("MonitorB8 NIBP window: the bottom field", () => {
  it("B8-NBP-005 B8-SCR-119 idle: the mode word Manual at +166 and the time 8:32 (without a leading zero) ending at +293 are two texts in white winLabel on the row with the capitals at +184", () => {
    const root = draw(windowAt(resultAt8h32(), (8 * 60 + 32) * 60_000 + 22_000));
    const mode = part(root, "nibp-mode");
    const time = part(root, "nibp-time");
    expect([mode.textContent, time.textContent]).toEqual(["Manual", "8:32"]);
    expect([attribute(mode, "fill"), attribute(time, "fill")]).toEqual([
      SCREEN_THEME.infoText,
      SCREEN_THEME.infoText,
    ]);
    expect([attribute(mode, "text-anchor"), attribute(mode, "x")]).toEqual([
      "start",
      String(NIBP_MODE_LEFT_PX),
    ]);
    expect([attribute(time, "text-anchor"), attribute(time, "x")]).toEqual([
      "end",
      String(NIBP_TIME_RIGHT_PX),
    ]);
    expect([NIBP_MODE_LEFT_PX, NIBP_TIME_RIGHT_PX, NIBP_MODE_CAP_TOP]).toEqual([166, 293, 184]);
    const baseline = String(baselineOf(NIBP_MODE_CAP_TOP, "winLabel"));
    expect([attribute(mode, "y"), attribute(time, "y")]).toEqual([baseline, baseline]);
    expect(baseline).toBe("196");
    expect(maybe(root, "nibp-cuff")).toBeNull();
    expect(maybe(root, "nibp-bar")).toBeNull();
  });

  it("B8-NBP-006 B8-SCR-119 while a measurement runs Cuff <p> stands in place of the mode word and the time at the old place, right edge +307 and baseline +201, and the previous values stay", () => {
    const done = resultAt8h32();
    const start = (8 * 60 + 32) * 60_000 + 60_000;
    const second = pressStart(done, inputWith(), start);
    const root = draw(windowAt(second, start + 3000));
    expect(part(root, "nibp-cuff").textContent).toBe("Cuff 50");
    expect(maybe(root, "nibp-mode")).toBeNull();
    expect(maybe(root, "nibp-time")).toBeNull();
    expect(part(root, "window-nibp-primary").textContent).toBe("126/ 81");
    expect(attribute(part(root, "nibp-cuff"), "y")).toBe(
      String(NIBP_WINDOW.height - NIBP_BOTTOM_BASELINE_INSET_PX),
    );
    expect(attribute(part(root, "nibp-cuff"), "y")).toBe("201");
    expect(attribute(part(root, "nibp-cuff"), "x")).toBe("307");
  });

  it("B8-NBP-006 Cuff 0 shows in the frame of the start", () => {
    const root = draw(windowAt(pressStart(freshStep(), inputWith(), 0), 0));
    expect(part(root, "nibp-cuff").textContent).toBe("Cuff 0");
  });

  it("B8-NBP-007 OQ-1450 NIBP Auto on: the bar 0 [bar] 15 min filled by the elapsed fraction, no mode text, and Cuff <p> one line above the bar during a measurement", () => {
    const input = inputWith({}, { cycleTimeMin: 15 });
    const auto = pressAuto(freshStep(), input, 0);
    const root = draw(windowAt(auto, 3000));
    expect(part(root, "nibp-bar-zero").textContent).toBe("0");
    expect(part(root, "nibp-bar-text").textContent).toBe("15 min");
    expect(maybe(root, "nibp-mode")).toBeNull();
    const layout = nibpBottomLayoutOf("15 min", "Cuff 000", NIBP_WINDOW.width, NIBP_WINDOW.height);
    expect(attribute(part(root, "nibp-cuff"), "y")).toBe(String(layout.cuffBaseline));
    expect(attribute(part(root, "nibp-bar-text"), "y")).toBe(String(layout.baseline));
    expect(layout.baseline - layout.cuffBaseline).toBe(NIBP_CUFF_ROW_PITCH_PX);
    const fill = part(root, "nibp-bar-fill");
    const inner = layout.barRight - layout.barLeft - 4;
    expect(Number(attribute(fill, "width"))).toBeCloseTo((inner * 3000) / 900_000, 5);
    expect(layout.barRight - layout.barLeft).toBe(NIBP_BAR_WIDTH_PX);
    expect(NIBP_BAR_HEIGHT_PX).toBe(12);
    expect(NIBP_BAR_GAP_PX).toBe(6);
  });

  it.each([
    [2.5, "2.5 min"],
    [60, "1 h"],
    [240, "4 h"],
  ] as const)(
    "B8-NBP-007 B8-NBP-040 the cycle time %s reads %s right of the bar",
    (cycle, text) => {
      const auto = pressAuto(freshStep(), inputWith({}, { cycleTimeMin: cycle }), 0);
      const root = draw(windowAt(auto, 100, settingsWith({ cycleTimeMin: cycle })));
      expect(part(root, "nibp-bar-text").textContent).toBe(text);
    },
  );

  it("B8-NBP-007 the bar is half full at half of the cycle and full at the next scheduled start", () => {
    const input = inputWith({}, { cycleTimeMin: 5 });
    const auto = advanceNibp(pressAuto(freshStep(), input, 0), input, 30_000);
    const half = draw(windowAt(auto, 150_000, settingsWith({ cycleTimeMin: 5 })));
    expect(part(half, "nibp-bar").getAttribute("data-fill")).toBe("0.5");
    cleanup();
    const full = draw(windowAt(auto, 299_999, settingsWith({ cycleTimeMin: 5 })));
    expect(Number(part(full, "nibp-bar").getAttribute("data-fill"))).toBeGreaterThan(0.99);
  });

  it("B8-NBP-008 STAT running: STAT left of the cuff field and the bar 0 [bar] 5 min filled by the remaining time", () => {
    const stat = pressStat(freshStep(), inputWith(), 0);
    const root = draw(windowAt(stat, 75_000));
    expect(part(root, "nibp-stat").textContent).toBe("STAT");
    expect(part(root, "nibp-bar-text").textContent).toBe("5 min");
    expect(Number(part(root, "nibp-bar").getAttribute("data-fill"))).toBeCloseTo(0.75, 5);
    const layout = nibpBottomLayoutOf("5 min", "Cuff 000", NIBP_WINDOW.width, NIBP_WINDOW.height);
    expect(attribute(part(root, "nibp-stat"), "x")).toBe(String(layout.statRight));
    expect(layout.statRight).toBe(
      layout.right - textWidthPx("Cuff 000", "winLabel") - NIBP_STAT_GAP_PX,
    );
  });

  it("B8-NBP-008 OQ-1450 STAT stands still while the cuff pressure changes its width", () => {
    const stat = pressStat(freshStep(), inputWith(), 0);
    const early = draw(windowAt(stat, 1100));
    const earlyX = attribute(part(early, "nibp-stat"), "x");
    cleanup();
    const late = draw(windowAt(stat, 6000));
    expect(attribute(part(late, "nibp-stat"), "x")).toBe(earlyX);
  });

  it("B8-NBP-008 STAT ends after 5 min: the bar and STAT go and the mode word and the time return", () => {
    const input = inputWith({ systolic: 105 });
    const stat = pressStat(freshStep(), input, 0);
    const ended = advanceNibp(stat, input, 300_000 + 25_000);
    const root = draw(windowAt(ended, 300_000 + 25_000));
    expect(maybe(root, "nibp-stat")).toBeNull();
    expect(maybe(root, "nibp-bar")).toBeNull();
    expect(part(root, "nibp-mode").textContent).toBe("STAT");
    expect(part(root, "nibp-time").textContent).toMatch(/^\d+:\d\d$/u);
  });
});

describe("MonitorB8 NIBP window: messages", () => {
  it("B8-NBP-009 B8-SCR-043 the message of a failure stands in place of the limits, right-aligned at the place of the limits, one at a time, and the limits are hidden", () => {
    const failed = advanceNibp(
      pressStart({ ...freshStep(), armed: "timeOut" }, inputWith(), 0),
      inputWith(),
      21_000,
    );
    const root = draw(windowAt(failed, 21_000));
    const message = part(root, "window-message");
    expect(message.textContent).toBe("Long meas. time");
    expect(maybe(root, "window-limits")).toBeNull();
    expect(attribute(message, "x")).toBe(
      String(messageLayoutOf("Long meas. time", NIBP_WINDOW.width).right),
    );
  });

  it.each([
    ["weakPulse", "Weak pulsation"],
    ["motion", "Artifacts"],
    ["timeOut", "Long meas. time"],
    ["overpressure", "Cuff overpressure"],
    ["airLeak", "Air leakage"],
  ] as const)("B8-NBP-061 B8-MSG-016 the failure %s reads %s in the window", (kind, text) => {
    const failed = advanceNibp(
      pressStart({ ...freshStep(), armed: kind }, inputWith(), 0),
      inputWith(),
      21_000,
    );
    expect(windowAt(failed, 21_000).message).toBe(text);
  });

  it("B8-NBP-063 B8-NBP-064 B8-MSG-017 Cuff loose stands in the window until the next measurement starts, with the previous values", () => {
    const done = resultAt8h32();
    const off = inputWith({ cuffOn: false });
    const start = (8 * 60 + 32) * 60_000 + 30_000;
    const loose = advanceNibp(pressStart(done, off, start), off, start + 10_000);
    const view = windowAt(loose, start + 10_000);
    expect(view.message).toBe("Cuff loose");
    expect(view.body).toMatchObject({ primary: { text: "126/ 81" } });
    const next = pressStart(loose, inputWith(), start + 20_000);
    expect(windowAt(next, start + 20_000).message).toBeUndefined();
  });

  it("B8-NBP-009 B8-NBP-062 a new message replaces the old one: only the newest shows", () => {
    const first = advanceNibp(
      pressStart({ ...freshStep(), armed: "motion" }, inputWith(), 0),
      inputWith(),
      21_000,
    );
    const second = advanceNibp(
      pressStart({ ...first, armed: "airLeak" }, inputWith(), 30_000),
      inputWith(),
      60_000,
    );
    const root = draw(windowAt(second, 60_000));
    expect(
      [...root.querySelectorAll("[data-testid='window-message']")].map((e) => e.textContent),
    ).toEqual(["Air leakage"]);
  });
});

describe("MonitorB8 NIBP window: languages", () => {
  it.each(["cs", "uk"])(
    "B8-NBP-001 B8-NBP-005 in %s the texts of the window are translated like the neighbouring keys and the bottom field fits the window",
    (locale) => {
      const translator = createTranslator({ locale, catalogues });
      const done = resultAt8h32();
      const auto = pressAuto(
        done,
        inputWith({}, { cycleTimeMin: 2.5 }),
        (8 * 60 + 32) * 60_000 + 40_000,
      );
      const view = windowAt(
        auto,
        (8 * 60 + 32) * 60_000 + 41_000,
        settingsWith({ cycleTimeMin: 2.5 }),
        translator,
      );
      const root = draw(view, translator);
      expect(part(root, "nibp-cuff-size").textContent).not.toBe("Adult");
      expect(part(root, "nibp-cuff").textContent).toMatch(/\d+$/u);
      const layout = nibpBottomLayoutOf(
        "2.5 min",
        "Cuff 000",
        NIBP_WINDOW.width,
        NIBP_WINDOW.height,
      );
      expect(layout.barLeft).toBeGreaterThan(0);
      const cuffWidth = textWidthPx(part(root, "nibp-cuff").textContent, "winLabel");
      expect(cuffWidth).toBeLessThan(NIBP_WINDOW.width - 20);
      cleanup();
      const idle = draw(
        windowAt(done, (8 * 60 + 32) * 60_000 + 22_000, monitorB8FactoryProfile, translator),
        translator,
      );
      // The mode word starts at +166 and does not reach the time, which ends at +293 (B8-SCR-119).
      const word = part(idle, "nibp-mode").textContent;
      const time = part(idle, "nibp-time").textContent;
      expect(time).toMatch(/^\d+:\d\d$/u);
      expect(NIBP_MODE_LEFT_PX + textWidthPx(word, "winLabel")).toBeLessThan(
        NIBP_TIME_RIGHT_PX - textWidthPx(time, "winLabel"),
      );
    },
  );
});

describe("MonitorB8 NIBP window: rows and label centres", () => {
  it("B8-SCR-119 the rows of the 210 px slot: valueL from +8 with the digits at +57 and the labels at +26, valueXS from +34 with the digits at +158 and the labels at +136", () => {
    expect(NIBP_ROWS.primary).toEqual({
      typeClass: "valueL",
      left: 8,
      valueCapTop: 57,
      labelCapTop: 26,
    });
    expect(NIBP_ROWS.secondary).toEqual({
      typeClass: "valueXS",
      left: 34,
      valueCapTop: 158,
      labelCapTop: 136,
    });
    // Cuff <p>, STAT and the bar keep their places: right edge +307, baseline +201 (B8-SCR-119, OQ-1450).
    expect([NIBP_BOTTOM_RIGHT_INSET_PX, NIBP_BOTTOM_BASELINE_INSET_PX]).toEqual([10, 8]);
    const layout = nibpBottomLayoutOf("", "Cuff 000", NIBP_WINDOW.width, NIBP_WINDOW.height);
    expect([layout.right, layout.baseline]).toEqual([307, 201]);
  });

  it("B8-SCR-119 the label SYS stands over the part before the slash and DIA over the part after the slash and its space; the letter spacing after the first part is counted", () => {
    const [sys = 0, dia = 0] = nibpLabelCentres("126/ 81", 8, 2, "valueL");
    expect(sys).toBeCloseTo(8 + textWidthPx("126", "valueL") / 2, 6);
    // The part `81` starts after `126/ ` and the letter spacing (-4.6 px) that follows its last character.
    expect(dia).toBeCloseTo(
      8 + textWidthPx("126/ ", "valueL") - 4.6 + textWidthPx("81", "valueL") / 2,
      6,
    );
    expect(dia).toBeGreaterThan(sys);
  });

  it("B8-SCR-119 the dashes have the same label centres by their parts: ---/--- gives two centres, (---) one over the whole text, and a line without a slash gives one centre", () => {
    const [sys = 0, dia = 0] = nibpLabelCentres("---/---", 8, 2, "valueL");
    expect(sys).toBeCloseTo(8 + textWidthPx("---", "valueL") / 2, 6);
    expect(dia).toBeGreaterThan(8 + textWidthPx("---/", "valueL"));
    expect(nibpLabelCentres("(---)", 34, 1, "valueXS")).toEqual([
      34 + textWidthPx("(---)", "valueXS") / 2,
    ]);
    expect(nibpLabelCentres("126", 8, 2, "valueL")).toEqual([8 + textWidthPx("126", "valueL") / 2]);
  });
});
