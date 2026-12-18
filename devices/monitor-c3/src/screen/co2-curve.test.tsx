import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { dialPress, rotate, sendPatient } from "../machine/harness.test-support.js";
import {
  freshChannels,
  monitoredPatient,
  patientWith,
} from "../monitoring/fixtures.test-support.js";
import { restoreCanvas } from "./canvas.test-support.js";
import { capnogramDrawRateHz, createCapnogramSampler } from "./curve-samplers.js";
import { CO2_SCALE_SPAN_PX, CO2_ZERO_LINE_Y, sweepConfigOf } from "./curve-sweep.js";
import { curveViewsOf } from "./curve-view.js";
import { PX_PER_MM, fieldRect } from "./geometry.js";
import { liveCanvases, monitoredScreen } from "./monitoring-screen-rig.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { CurveView } from "./curve-view.js";

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const NO_PATIENT = (): undefined => undefined;

function co2View(patch: Partial<CurveView> = {}): CurveView {
  const view = curveViewsOf("monitoring", freshChannels()).at(3);
  if (view === undefined) {
    throw new Error("No CO2 curve");
  }
  return { ...view, trace: "trace", ...patch };
}

function axisTexts(screen: ReturnType<typeof monitoredScreen>): readonly string[] {
  return [...screen.view.container.querySelectorAll("[data-testid='co2-axis'] text")].map(
    (text) => text.textContent,
  );
}

function openCurveMenu(screen: ReturnType<typeof monitoredScreen>): void {
  rotate(screen.harness, 1, 4);
  dialPress(screen.harness);
}

describe("the capnogram", () => {
  it("C3-CO2-005 labels curve field 4 CO2 in the CO2 colour with its unit on the second line", () => {
    const screen = monitoredScreen({ attachments: { co2Line: true } });
    screen.harness.clock.advanceBy(6000);
    expect(screen.textOf("CO2").getAttribute("fill")).toBe(SCREEN_THEME.inverted.co2);
    const labels = screen.view.container.querySelectorAll("[data-testid='curve-labels']")[3];
    expect([...(labels?.querySelectorAll("text") ?? [])].map((text) => text.textContent)).toEqual([
      "CO2",
      "mmHg",
      "30",
      "0",
    ]);
  });

  it("C3-CO2-005 OQ-539 draws the axis with 30 and 0 at 0 - 60, 40 and 0 at 0 - 80 and 50 and 0 at 0 - 100", () => {
    const labels: (readonly string[])[] = [];
    for (const detents of [0, 1, 2]) {
      const screen = monitoredScreen({});
      openCurveMenu(screen);
      rotate(screen.harness, 1, 3);
      dialPress(screen.harness);
      rotate(screen.harness, 1, detents);
      dialPress(screen.harness);
      labels.push(axisTexts(screen));
      cleanup();
    }
    expect(labels).toEqual([
      ["30", "0"],
      ["40", "0"],
      ["50", "0"],
    ]);
  });

  it("C3-CO2-005 C3-CO2-008 OQ-539 draws the axis in kPa with a decimal: 4.0 and 0.0, 5.3 and 0.0, 6.7 and 0.0", () => {
    const labels: (readonly string[])[] = [];
    for (const detents of [0, 1, 2]) {
      const screen = monitoredScreen({});
      openCurveMenu(screen);
      rotate(screen.harness, 1, 1);
      dialPress(screen.harness);
      rotate(screen.harness, 1, 1);
      dialPress(screen.harness);
      dialPress(screen.harness);
      rotate(screen.harness, 1, 3);
      dialPress(screen.harness);
      rotate(screen.harness, 1, detents);
      dialPress(screen.harness);
      labels.push(axisTexts(screen));
      cleanup();
    }
    expect(labels).toEqual([
      ["4.0", "0.0"],
      ["5.3", "0.0"],
      ["6.7", "0.0"],
    ]);
  });

  it("C3-CO2-008 writes the kPa axis with a comma in Czech (C3-SCR-034)", () => {
    const screen = monitoredScreen({}, { locale: "cs" });
    openCurveMenu(screen);
    rotate(screen.harness, 1, 1);
    dialPress(screen.harness);
    rotate(screen.harness, 1, 1);
    dialPress(screen.harness);
    expect(axisTexts(screen)).toEqual(["4,0", "0,0"]);
  });

  it("C3-CO2-008 changes the unit of the curve label at once", () => {
    const screen = monitoredScreen({});
    openCurveMenu(screen);
    rotate(screen.harness, 1, 1);
    dialPress(screen.harness);
    rotate(screen.harness, 1, 1);
    dialPress(screen.harness);
    expect(screen.textOf("kPa")).toBeDefined();
  });

  it("C3-CO2-005 plots 88 px for the full scale from the zero line at y +90, clipped at the top, for every scale", () => {
    for (const max of [60, 80, 100]) {
      const config = sweepConfigOf(
        co2View({ scaleMaxMmHg: max }),
        fieldRect("curve4"),
        "inverted",
        NO_PATIENT,
      );
      expect(config.mapping.baselineY).toBe(CO2_ZERO_LINE_Y);
      expect(config.mapping.gainPxPerUnit * max).toBeCloseTo(CO2_SCALE_SPAN_PX, 5);
      expect(config.mapping.minY).toBe(CO2_ZERO_LINE_Y - CO2_SCALE_SPAN_PX);
      expect(config.mapping.maxY).toBe(CO2_ZERO_LINE_Y);
    }
  });

  it("C3-CO2-005 sweeps at 6.25 mm/s and at the speed chosen in the menu", () => {
    const screen = monitoredScreen({});
    openCurveMenu(screen);
    rotate(screen.harness, 1, 2);
    dialPress(screen.harness);
    rotate(screen.harness, 1, 3);
    dialPress(screen.harness);
    expect(curveViewsOf("monitoring", freshChannels()).at(3)?.speedMmPerS).toBe(6.25);
    expect(screen.harness.actor.getSnapshot().context.monitoring.display.co2Speed).toBe(25);
  });

  it.each([3.13, 6.25, 12.5, 25])(
    "C3-CO2-005 fills the area under the trace at %s mm/s: every px column holds a CO2 value and a zero sample",
    (speedMmPerS) => {
      const rateHz = capnogramDrawRateHz(speedMmPerS);
      const pxPerMs = (speedMmPerS * PX_PER_MM) / 1000;
      const sampler = createCapnogramSampler(
        () => monitoredPatient({ vitals: { rr: 12, etco2: 40 } }),
        co2View({ speedMmPerS }),
      );
      const stepMs = 1000 / rateHz;
      const values = sampler(5000, 4000);
      expect(Math.max(...values)).toBeGreaterThan(30);
      const columns = new Map<number, number[]>();
      values.forEach((value, index) => {
        const column = Math.floor(pxPerMs * index * stepMs);
        columns.set(column, [...(columns.get(column) ?? []), value]);
      });
      const full = [...columns.values()].filter(
        (samples) => samples.some((value) => value === 0) && samples.some((value) => value > 30),
      );
      expect(full.length).toBeGreaterThan(0);
      expect(
        [...columns.values()].filter(
          (samples) => samples.some((value) => value > 30) && !samples.some((value) => value === 0),
        ),
      ).toHaveLength(0);
    },
  );

  it("C3-CO2-005 draws the samples at four per px, so the rate follows the sweep speed", () => {
    expect(capnogramDrawRateHz(6.25)).toBe(94);
    expect(capnogramDrawRateHz(25)).toBe(375);
    const sampler = createCapnogramSampler(
      () => monitoredPatient({ vitals: { rr: 12, etco2: 40 } }),
      co2View(),
    );
    const values = sampler(5000, 200);
    expect(values.filter((_, index) => index % 2 === 1).every((value) => value === 0)).toBe(true);
  });

  it("C3-CO2-014 draws the flat zero line with rr 0 and while the sensor starts, and the zero line without a patient", () => {
    const sampler = createCapnogramSampler(
      () => monitoredPatient({ vitals: { rr: 0 } }),
      co2View(),
    );
    expect(Math.max(...sampler(5000, 100))).toBe(0);
    expect(
      createCapnogramSampler(() => monitoredPatient(), co2View({ trace: "flat" }))(0, 3),
    ).toEqual([0, 0, 0]);
    expect(createCapnogramSampler(NO_PATIENT, co2View())(0, 3)).toEqual([0, 0, 0]);
  });

  it("C3-CO2-012 lets CPR compressions modulate the capnogram", () => {
    const calm = createCapnogramSampler(
      () => monitoredPatient({ vitals: { rr: 12, etco2: 40 } }),
      co2View(),
    )(5000, 400);
    const cpr = createCapnogramSampler(
      () =>
        monitoredPatient({
          vitals: { rr: 12, etco2: 40 },
          flags: { cprInProgress: true, cprQuality: 1 },
        }),
      co2View(),
    )(5000, 400);
    expect(cpr).not.toEqual(calm);
  });
});

describe("CO2 without a sensor", () => {
  it("C3-CO2-001 shows `No Sensor` after the CO2 label, the no-signal line on the zero line of the scale and `No` / `Sensor` in the CO2 field", () => {
    const screen = monitoredScreen({ attachments: { co2Line: false } });
    const curve = screen.view.container.querySelectorAll("[data-testid='curve-labels']")[3];
    expect(curve?.querySelector("text")?.textContent).toBe("CO2 No Sensor");
    expect(liveCanvases(screen).at(3)?.context.dashes.at(-1)).toEqual([2, 2]);
    const field = screen.view.container.querySelector("[data-field='parameter5']");
    expect([...(field?.querySelectorAll("text") ?? [])].map((text) => text.textContent)).toContain(
      "Sensor",
    );
    const config = sweepConfigOf(
      co2View({ trace: "noSignal" }),
      fieldRect("curve4"),
      "inverted",
      NO_PATIENT,
    );
    expect(config.disconnected).toBe(true);
    expect(config.mapping.baselineY).toBe(CO2_ZERO_LINE_Y);
  });

  it("C3-CO2-001 C3-CO2-009 removes `No Sensor` when the sensor is on and keeps the no-signal line with the sensor loose", () => {
    const screen = monitoredScreen({ attachments: { co2Line: false } });
    sendPatient(screen.harness, monitoredPatient());
    expect(screen.view.container.textContent).not.toContain("No Sensor");
    screen.harness.clock.advanceBy(6000);
    sendPatient(screen.harness, patientWith());
    expect(liveCanvases(screen).at(3)?.context.dashes.at(-1)).toEqual([2, 2]);
    expect(screen.view.container.textContent).not.toContain("No Sensor");
  });
});
