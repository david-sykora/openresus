import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { PacingOverlay } from "@openresus/waveforms";

import { click, dialPress, rotate, sendPatient } from "../machine/harness.test-support.js";
import { waveformLeadOf } from "../monitoring/ecg-curves.js";
import { calibrationOf } from "../monitoring/ecg-display.js";
import {
  ASYSTOLE,
  REFUSED_RHYTHM,
  freshChannels,
  monitoredPatient,
  patientWith,
} from "../monitoring/fixtures.test-support.js";
import { restoreCanvas } from "./canvas.test-support.js";
import { createEcgSampler, FILTER_20HZ_SAMPLES } from "./curve-samplers.js";
import { sweepConfigOf } from "./curve-sweep.js";
import { curveViewsOf } from "./curve-view.js";
import { fieldRect } from "./geometry.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { CurveView } from "./curve-view.js";

afterEach(() => {
  cleanup();
  restoreCanvas();
});

beforeEach(() => {
  restoreCanvas();
});

function labels(screen: ReturnType<typeof monitoredScreen>): readonly string[] {
  return [...screen.view.container.querySelectorAll("[data-testid='curve-labels']")].map(
    (group) => group.querySelector("text")?.textContent ?? "",
  );
}

function ecgView(index: number, patch: Partial<CurveView> = {}): CurveView {
  const view = curveViewsOf("monitoring", freshChannels()).at(index);
  if (view === undefined) {
    throw new Error("No curve");
  }
  return { ...view, trace: "trace", lead: { lead: "II", inverted: false }, ...patch };
}

describe("labels of the ECG curves", () => {
  it("C3-ECG-006 labels curve field 1 DEauto with the pads and IIauto with the cable only, and curve field 2 III", () => {
    expect(labels(monitoredScreen({ attachments: { pads: true } })).slice(0, 2)).toEqual([
      "DEauto",
      "III",
    ]);
    cleanup();
    expect(labels(monitoredScreen({})).slice(0, 2)).toEqual(["IIauto", "III"]);
  });

  it("C3-ECG-003 keeps the label DEauto without a valid ECG and the last source after a loss", () => {
    const none = monitoredScreen(null);
    expect(labels(none)[0]).toBe("DEauto");
    sendPatient(none.harness, monitoredPatient());
    expect(labels(none)[0]).toBe("IIauto");
    sendPatient(none.harness, patientWith());
    expect(labels(none)[0]).toBe("IIauto");
  });

  it("C3-ECG-006 shows the lead chosen in the curve menu as the plain lead name, without a gain", () => {
    const screen = monitoredScreen({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } });
    rotate(screen.harness, 1, 2);
    dialPress(screen.harness);
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    rotate(screen.harness, 1, 6);
    dialPress(screen.harness);
    expect(labels(screen)[1]).toBe("V2");
    expect(labels(screen).join(" ")).not.toMatch(/x\d|mm\/s/u);
  });
});

describe("calibration mark", () => {
  it("C3-ECG-011 draws the mark 37 px high at x1, 18 px at x0.5, 9 px at x0.25, and 37 px labelled 0.5mV at x2", () => {
    expect(([1, 0.5, 0.25, 2] as const).map((gain) => calibrationOf(gain))).toEqual([
      { heightPx: 37, halfMillivolt: false },
      { heightPx: 18, halfMillivolt: false },
      { heightPx: 9, halfMillivolt: false },
      { heightPx: 37, halfMillivolt: true },
    ]);
  });

  it("C3-SCR-028 C3-ECG-011 follows the gain chosen in the menu: the mark and its label", () => {
    const screen = monitoredScreen({});
    const mark = (): string =>
      screen.view.container
        .querySelector("[data-field='curve2'] [data-testid='calibration-mark'] polyline")
        ?.getAttribute("points") ?? "";
    const full = mark();
    expect(full).toBe("5,251.5 10.5,251.5 10.5,215.5 20.5,215.5 20.5,251.5 26,251.5");
    rotate(screen.harness, 1, 2);
    dialPress(screen.harness);
    rotate(screen.harness, 1, 3);
    dialPress(screen.harness);
    rotate(screen.harness, -1, 1);
    dialPress(screen.harness);
    expect(mark()).toBe("5,251.5 10.5,251.5 10.5,234.5 20.5,234.5 20.5,251.5 26,251.5");
    cleanup();
    const doubled = monitoredScreen({});
    rotate(doubled.harness, 1, 2);
    dialPress(doubled.harness);
    rotate(doubled.harness, 1, 3);
    dialPress(doubled.harness);
    rotate(doubled.harness, 1, 1);
    dialPress(doubled.harness);
    expect(doubled.textOf("0.5mV")).toBeDefined();
  });
});

describe("extras of curve field 1", () => {
  it("C3-ECG-007 OQ-539 draws the heart symbol in the ECG colour for 200 ms and not on curve field 2", () => {
    const screen = monitoredScreen({});
    expect(screen.view.container.querySelector("[data-symbol='heart']")).toBeNull();
    screen.harness.actor.send({ type: "patient.qrs", at: screen.harness.clock.now() });
    const heart = screen.view.container.querySelector("[data-symbol='heart']");
    expect(heart?.getAttribute("fill")).toBe(SCREEN_THEME.inverted.ecg);
    expect(screen.view.container.querySelectorAll("[data-symbol='heart']")).toHaveLength(1);
    screen.harness.clock.advanceBy(200);
    expect(screen.view.container.querySelector("[data-symbol='heart']")).toBeNull();
  });

  it("C3-SPO-010 draws the heart symbol in the SpO2 colour when the beats come from the pulse", () => {
    const screen = monitoredScreen({ attachments: { ecgLeads: { set: "none", off: [] } } });
    screen.harness.clock.advanceBy(10_000);
    screen.harness.actor.send({ type: "patient.pulseBeat", at: screen.harness.clock.now() });
    expect(screen.view.container.querySelector("[data-symbol='heart']")?.getAttribute("fill")).toBe(
      SCREEN_THEME.inverted.spo2,
    );
  });

  it("C3-ECG-016 OQ-539 draws the framed 20Hz box right of the heart while the filter is on", () => {
    const screen = monitoredScreen({});
    expect(screen.view.container.querySelector("[data-testid='filter-box']")).toBeNull();
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    rotate(screen.harness, 1, 4);
    dialPress(screen.harness);
    const box = screen.view.container.querySelector("[data-testid='filter-box']");
    expect(box?.textContent).toBe("20Hz");
    expect(box?.querySelector("rect")?.getAttribute("x")).toBe("127.5");
  });

  it("C3-ECG-008 OQ-539 draws a 5 x 5 px triangle under each QRS in the bottom rows of curve field 1 and erases it with the sweep", () => {
    const screen = monitoredScreen({});
    screen.harness.actor.send({ type: "patient.qrs", at: screen.harness.clock.now() });
    screen.refresh();
    const marker = screen.view.container.querySelector("[data-testid='qrs-marker']");
    const points =
      marker
        ?.getAttribute("points")
        ?.split(" ")
        .map((pair) => pair.split(",").map(Number)) ?? [];
    expect(points.map(([, y]) => y)).toEqual([167, 167, 162]);
    screen.harness.clock.advanceBy(20_000);
    screen.refresh();
    expect(screen.view.container.querySelector("[data-testid='qrs-marker']")).toBeNull();
  });

  it("C3-ECG-008 draws no marker while ecg.qrsMarker is off", () => {
    const base = monitoredScreen({});
    cleanup();
    const setup = {
      ...base.harness.actor.getSnapshot().context.setup,
      ecg: { ...base.harness.actor.getSnapshot().context.setup.ecg, qrsMarker: false },
    };
    const screen = monitoredScreen({}, { setup });
    screen.harness.actor.send({ type: "patient.qrs", at: screen.harness.clock.now() });
    screen.refresh();
    expect(screen.view.container.querySelector("[data-testid='qrs-marker']")).toBeNull();
  });
});

describe("the sweep of an ECG curve", () => {
  const NO_PATIENT = (): undefined => undefined;

  it("C3-ECG-010 plots the mV at 37.4 px per mV at x1 and half of it at x0.5 around the vertical centre of the field", () => {
    const x1 = sweepConfigOf(ecgView(0), fieldRect("curve1"), "inverted", NO_PATIENT);
    expect(x1.mapping.gainPxPerUnit).toBeCloseTo(37.43, 2);
    expect(x1.mapping.baselineY).toBe(47);
    const half = sweepConfigOf(
      ecgView(0, { gain: 0.5 }),
      fieldRect("curve1"),
      "inverted",
      NO_PATIENT,
    );
    expect(half.mapping.gainPxPerUnit).toBeCloseTo(18.71, 1);
  });

  it("C3-ECG-012 starts the trace at the left edge of the trace area at the time of the view and sweeps at the chosen speed", () => {
    const config = sweepConfigOf(
      ecgView(0, { originMs: 6000, speedMmPerS: 50 }),
      fieldRect("curve1"),
      "inverted",
      NO_PATIENT,
    );
    expect(config.originMs).toBe(6000);
    expect(config.speedMmPerS).toBe(50);
    expect(config.rect).toMatchObject({ x: 31, width: 608 });
  });

  it("C3-ECG-013 draws the dashed baseline for a curve without a signal and the trace otherwise", () => {
    expect(
      sweepConfigOf(ecgView(0, { trace: "noSignal" }), fieldRect("curve1"), "inverted", NO_PATIENT)
        .disconnected,
    ).toBe(true);
    expect(
      sweepConfigOf(ecgView(0), fieldRect("curve1"), "inverted", NO_PATIENT).disconnected,
    ).toBe(false);
  });

  it("C3-ECG-021 OQ-717 gives the sampler the artefacts of CPR, motion and electrical noise", () => {
    const calm = createEcgSampler(() => monitoredPatient(), ecgView(0));
    const noisy = createEcgSampler(
      () =>
        monitoredPatient({
          flags: { motion: true, ecgNoise: true, cprInProgress: true, cprQuality: 1 },
        }),
      ecgView(0),
    );
    expect(noisy(2000, 250)).not.toEqual(calm(2000, 250));
  });

  it("C3-ECG-016 smooths the trace while the 20 Hz filter is on", () => {
    const patient = (): ReturnType<typeof monitoredPatient> => monitoredPatient();
    const plain = createEcgSampler(patient, ecgView(0))(0, 500);
    const filtered = createEcgSampler(patient, ecgView(0, { filter20Hz: true }))(0, 500);
    expect(filtered).not.toEqual(plain);
    expect(Math.max(...filtered)).toBeLessThan(Math.max(...plain));
    expect(FILTER_20HZ_SAMPLES).toBe(6);
  });

  it("C3-ECG-006 draws -aVR upside down", () => {
    const patient = (): ReturnType<typeof monitoredPatient> => monitoredPatient();
    const avr = createEcgSampler(patient, ecgView(0, { lead: { lead: "aVR", inverted: false } }))(
      1000,
      250,
    );
    const negative = createEcgSampler(
      patient,
      ecgView(0, { lead: { lead: "aVR", inverted: true } }),
    )(1000, 250);
    expect(negative).toEqual(avr.map((value) => -value));
  });

  it("C3-ECG-013 draws the zero line without a patient, for a curve that shows no trace and for a rhythm the engine refuses", () => {
    expect(createEcgSampler(NO_PATIENT, ecgView(0))(0, 3)).toEqual([0, 0, 0]);
    expect(
      createEcgSampler(() => monitoredPatient(), ecgView(0, { trace: "noSignal" }))(0, 3),
    ).toEqual([0, 0, 0]);
    const refused = monitoredPatient({ rhythm: REFUSED_RHYTHM });
    expect(createEcgSampler(() => refused, ecgView(0))(0, 3)).toEqual([0, 0, 0]);
  });
});

describe("the paced complexes", () => {
  const overlay = (captured: boolean): PacingOverlay => ({
    pulseTimesMs: [1000],
    currentMa: 10,
    captureThresholdMa: 0,
    refractoryMs: 250,
    capturedPulseTimesMs: captured ? [1000] : [],
    spikes: false,
  });
  const asystole = (): ReturnType<typeof monitoredPatient> =>
    monitoredPatient({ rhythm: ASYSTOLE, attachments: { pads: true } });

  it("C3-PAC-038 C3-PAC-045 draws a wide paced complex after a capturing pulse on every lead, on DE too, and no spike of the engine", () => {
    for (const choice of ["II", "DE"] as const) {
      const view = ecgView(0, { lead: waveformLeadOf(choice) });
      const plain = createEcgSampler(asystole, view)(1000, 100);
      const paced = createEcgSampler(asystole, view, () => overlay(true))(1000, 100);
      const spikes = createEcgSampler(asystole, view, () => overlay(false))(1000, 100);
      expect(Math.max(...paced.map(Math.abs))).toBeGreaterThan(
        Math.max(...plain.map(Math.abs)) + 0.2,
      );
      expect(spikes).toEqual(plain);
    }
  });

  it("C3-PAC-038 hands the pacing of the pacer to the sweep config of the curve", () => {
    const config = sweepConfigOf(ecgView(0), fieldRect("curve1"), "inverted", asystole, () =>
      overlay(true),
    );
    const plain = sweepConfigOf(ecgView(0), fieldRect("curve1"), "inverted", asystole);
    expect(Math.max(...config.sample(1000, 100).map(Math.abs))).toBeGreaterThan(
      Math.max(...plain.sample(1000, 100).map(Math.abs)) + 0.2,
    );
  });
});

describe("the menu keeps the screen consistent", () => {
  it("C3-ECG-015 clears the curve and starts the new trace 1 s later: only the canvas of the changed curve is made again", () => {
    const screen = monitoredScreen({});
    const before = screen.canvases.length;
    rotate(screen.harness, 1, 2);
    dialPress(screen.harness);
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    click(screen.harness, "back");
    expect(screen.canvases.length).toBe(before + 1);
  });
});
