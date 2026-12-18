import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { powerOn, profileWith } from "../machine/harness.test-support.js";
import { NO_AREA_HOOKS } from "../menus/area-hooks.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { freshChannels } from "../monitoring/fixtures.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { CO2_ZERO_LINE_Y, ERASE_GAP_PX, sweepConfigOf } from "./curve-sweep.js";
import { curveViewsOf } from "./curve-view.js";
import { PX_PER_MM, curveFieldsOf, fieldRect } from "./geometry.js";
import { renderScreen } from "./screen.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { AreaHooks } from "../menus/area-hooks.js";
import type { RecordedCanvas } from "./canvas.test-support.js";
import type { CurveView } from "./curve-view.js";

let canvases: readonly RecordedCanvas[] = [];

/** The samplers read no patient in these tests. */
const NO_PATIENT = (): undefined => undefined;

/** The curve view of the monitoring view at an index. */
function viewAt(index: number): CurveView {
  const view = curveViewsOf("monitoring", freshChannels()).at(index);
  if (view === undefined) {
    throw new Error(`No curve ${String(index)}`);
  }
  return view;
}

beforeEach(() => {
  canvases = installCanvasStub();
});

afterEach(() => {
  cleanup();
  restoreCanvas();
});

function homeScreen(
  key: "on" | "aed" | "manual" = "on",
  hooks: AreaHooks = DEVICE_AREA_HOOKS,
): ReturnType<typeof renderScreen> {
  const screen = renderScreen({ hooks });
  powerOn(screen.harness, key);
  return screen;
}

function labelsOf(screen: ReturnType<typeof renderScreen>): readonly string[] {
  return [...screen.view.container.querySelectorAll("[data-testid='curve-labels']")].map(
    (group) => group.querySelector("text")?.textContent ?? "",
  );
}

describe("curve fields of the views", () => {
  it("C3-SCR-025 stacks four curve fields full width in the monitoring view and two in AED and manual mode", () => {
    expect(curveFieldsOf("monitoring")).toHaveLength(4);
    expect(curveFieldsOf("aed")).toEqual(["curve1", "curve2"]);
    expect(curveFieldsOf("manual")).toEqual(["curve1", "curve2"]);
    expect(curveFieldsOf("pacer")).toEqual(["curve1", "curve2"]);
    for (const field of curveFieldsOf("monitoring")) {
      expect([fieldRect(field).x, fieldRect(field).width]).toEqual([1, 638]);
    }
    expect(labelsOf(homeScreen("aed"))).toHaveLength(2);
  });

  it("C3-SCR-026 gives the curve fields 94 px of height at y 73..166, 169..262, 265..358 and 361..454", () => {
    const rects = curveFieldsOf("monitoring").map((field) => fieldRect(field));
    expect(rects.map((rect) => rect.y)).toEqual([73, 169, 265, 361]);
    expect(rects.map((rect) => rect.height)).toEqual([94, 94, 94, 94]);
    expect(rects.map((rect) => rect.y + rect.height - 1)).toEqual([166, 262, 358, 454]);
  });

  it("C3-SCR-075 draws curves DEauto, III, Pleth and CO2 in monitoring mode, DEauto and III in AED and manual mode, DEauto and CO2 in the pacer view", () => {
    expect(labelsOf(homeScreen())).toEqual(["DEauto", "III", "Pleth", "CO2 No Sensor"]);
    cleanup();
    expect(labelsOf(homeScreen("manual"))).toEqual(["DEauto", "III"]);
    const pacer = curveViewsOf("pacer", freshChannels("pacer")).map((view) => view.labelKey);
    expect(pacer).toEqual(["device.monitorC3.curve.deAuto", "device.monitorC3.curve.co2"]);
  });

  it("C3-SCR-074 draws the one factory view whatever the setup profile says", () => {
    const loud = profileWith({ display: { colours: "default" }, system: { language: "cs" } });
    const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS, setup: loud });
    powerOn(screen.harness);
    expect(labelsOf(screen)).toEqual(["DEauto", "III", "Pleth", "CO2 No Sensor"]);
    expect(screen.view.container.querySelectorAll("[data-testid='parameter-field']")).toHaveLength(
      5,
    );
  });
});

describe("curve labels", () => {
  it("C3-SCR-027 puts the label at x 3 with capitals at y +4..+12, bold, in the curve colour, without a gain", () => {
    const screen = homeScreen();
    const ecg = screen.textOf("DEauto");
    expect([ecg.getAttribute("x"), ecg.getAttribute("y")]).toEqual(["3", "86"]);
    expect(ecg.getAttribute("font-size")).toBe("13");
    expect(ecg.getAttribute("fill")).toBe(SCREEN_THEME.inverted.ecg);
    expect(screen.textOf("Pleth").getAttribute("fill")).toBe(SCREEN_THEME.inverted.spo2);
    expect(labelsOf(screen).join(" ")).not.toMatch(/x\d|mm\/s/u);
  });

  it("C3-SCR-027 gives the CO2 curve a second line with its unit at y +19..+27", () => {
    const screen = homeScreen();
    const unit = screen.view.container
      .querySelectorAll("[data-testid='curve-labels']")[3]
      ?.querySelectorAll("text")[1];
    expect(unit?.textContent).toBe("mmHg");
    expect(unit?.getAttribute("y")).toBe("387");
    expect(unit?.getAttribute("font-size")).toBe("10");
  });

  it("C3-SCR-028 draws the ECG calibration mark from x 5 to x 25, rising at x 10 and falling at x 20, 36 px high, with the 1mV label", () => {
    const screen = homeScreen();
    const marks = screen.view.container.querySelectorAll("[data-testid='calibration-mark']");
    expect(marks).toHaveLength(2);
    const first = marks[0]?.querySelector("polyline");
    expect(first?.getAttribute("points")).toBe(
      "5,155.5 10.5,155.5 10.5,119.5 20.5,119.5 20.5,155.5 26,155.5",
    );
    expect(first?.getAttribute("stroke")).toBe(SCREEN_THEME.inverted.ecg);
    const label = marks[0]?.querySelector("text");
    expect([label?.textContent, label?.getAttribute("x"), label?.getAttribute("y")]).toEqual([
      "1mV",
      "6",
      "165",
    ]);
  });

  it("C3-SCR-028 draws no calibration mark on the pleth and CO2 curves", () => {
    const screen = homeScreen();
    const groups = screen.view.container.querySelectorAll("[data-testid='curve-labels']");
    expect(groups[2]?.querySelector("[data-testid='calibration-mark']")).toBeNull();
    expect(groups[3]?.querySelector("[data-testid='calibration-mark']")).toBeNull();
  });

  it("C3-SCR-029 leaves the label row of curve field 1 free for the extras of the monitoring and pacing files", () => {
    const hooks: AreaHooks = {
      ...NO_AREA_HOOKS,
      curveAreaText: (field) =>
        field === "curve1" ? [{ place: "afterLabel", textKey: "device.monitorC3.msg.stim" }] : [],
    };
    const screen = homeScreen("on", hooks);
    expect(screen.textOf("DEauto STIM")).toBeTruthy();
  });

  it("C3-SCR-031 OQ-539 draws the CO2 scale axis at the left of the trace area with the mid-scale label and the zero label", () => {
    const screen = homeScreen();
    const co2 = screen.view.container.querySelectorAll("[data-testid='curve-labels']")[3];
    expect([...(co2?.querySelectorAll("text") ?? [])].map((text) => text.textContent)).toEqual([
      "CO2 No Sensor",
      "mmHg",
      "30",
      "0",
    ]);
    expect(co2?.querySelector("[data-testid='co2-axis']")).not.toBeNull();
  });

  it("C3-MSG-020 draws a text of the owning area after the CO2 curve label", () => {
    const hooks: AreaHooks = {
      ...NO_AREA_HOOKS,
      curveAreaText: (field) =>
        field === "curve4"
          ? [{ place: "afterLabel", textKey: "device.monitorC3.msg.co2NoSensorCurve" }]
          : [],
    };
    expect(homeScreen("on", hooks).textOf("CO2 No Sensor")).toBeTruthy();
  });
});

describe("curve canvases and baselines", () => {
  it("C3-SCR-097 draws one canvas per curve field over its trace area x 31..638, 94 px high, in logical px (OQ-537, OQ-538)", () => {
    homeScreen();
    expect(canvases).toHaveLength(4);
    expect(canvases.map((entry) => entry.canvas.style.left)).toEqual(Array<string>(4).fill("31px"));
    expect(canvases.map((entry) => entry.canvas.style.top)).toEqual([
      "73px",
      "169px",
      "265px",
      "361px",
    ]);
    expect(canvases.map((entry) => entry.canvas.style.width)).toEqual(
      Array<string>(4).fill("608px"),
    );
    expect(canvases.map((entry) => entry.canvas.style.height)).toEqual(
      Array<string>(4).fill("94px"),
    );
  });

  it("C3-SCR-097 derives the sweep speed from 640 / 171 px per mm and the setup: 93.6 px/s for ECG and pleth, 23.4 px/s for CO2", () => {
    expect(PX_PER_MM).toBeCloseTo(3.743, 3);
    const views = curveViewsOf("monitoring", freshChannels());
    const speeds = views.map((view) => Math.round(PX_PER_MM * view.speedMmPerS * 10) / 10);
    expect(speeds).toEqual([93.6, 93.6, 93.6, 23.4]);
    const config = sweepConfigOf(viewAt(0), fieldRect("curve1"), "inverted", NO_PATIENT);
    expect(config.eraseGapPx).toBe(ERASE_GAP_PX);
    expect(config.lineWidth).toBe(1);
  });

  it("C3-SCR-002 sweeps at 25 mm/s for ECG and pleth and 6.25 mm/s for CO2, or the speed of the setup profile", () => {
    const base = profileWith({});
    const fast = { ...base, ecg: { ...base.ecg, speedMmPerS: 50 } } as const;
    expect(
      curveViewsOf("monitoring", freshChannels("monitoring", base)).map((view) => view.speedMmPerS),
    ).toEqual([25, 25, 25, 6.25]);
    expect(curveViewsOf("monitoring", freshChannels("monitoring", fast)).at(0)?.speedMmPerS).toBe(
      50,
    );
  });

  it("C3-SCR-033 draws a curve without a signal as a 1 px dashed line of 2 px dots and 2 px gaps in the curve colour, once and without a moving gap (OQ-533)", () => {
    homeScreen();
    const strokes = canvases.map((entry) => ({
      dash: entry.context.dashes.at(-1),
      colour: entry.context.strokeColours.at(-1),
    }));
    expect(strokes.map((stroke) => stroke.dash)).toEqual(Array<number[]>(4).fill([2, 2]));
    expect(strokes.map((stroke) => stroke.colour)).toEqual([
      SCREEN_THEME.inverted.ecg,
      SCREEN_THEME.inverted.ecg,
      SCREEN_THEME.inverted.spo2,
      SCREEN_THEME.inverted.co2,
    ]);
  });

  it("C3-SCR-033 puts the baseline at y +47 of the field and the CO2 baseline on the zero line of its scale (OQ-532)", () => {
    const views = curveViewsOf("monitoring", freshChannels());
    const rest = views.map(
      (view) =>
        sweepConfigOf(view, fieldRect(view.field), "inverted", NO_PATIENT).mapping.baselineY,
    );
    expect(rest).toEqual([47, 47, 47, CO2_ZERO_LINE_Y]);
  });

  it("C3-SCR-030 keeps an erase gap of 20 px in the sweep and the trace area from x 31 right of the calibration mark (OQ-537)", () => {
    const config = sweepConfigOf(viewAt(1), fieldRect("curve2"), "default", NO_PATIENT);
    expect(config.eraseGapPx).toBe(20);
    expect(config.rect.x).toBe(31);
    expect(config.rect.x + config.rect.width - 1).toBe(638);
    expect(config.colour).toBe(SCREEN_THEME.default.ecg);
  });

  it("C3-SCR-047 fills a highlighted curve field with fieldHighlight under the trace", () => {
    const screen = homeScreen();
    screen.harness.actor.send({ type: "dial.rotate", delta: 1 });
    const fills = [...screen.view.container.querySelectorAll("[data-testid='curve-fill']")].map(
      (fill) => fill.getAttribute("fill"),
    );
    expect(fills).toEqual([SCREEN_THEME.inverted.fieldHighlight, "#000000", "#000000", "#000000"]);
  });
});
