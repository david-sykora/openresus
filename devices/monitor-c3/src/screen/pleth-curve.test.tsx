import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import type { PacingOverlay } from "@openresus/waveforms";

import { dialPress, rotate, sendPatient } from "../machine/harness.test-support.js";
import {
  ASYSTOLE,
  freshChannels,
  monitoredPatient,
  patientWith,
} from "../monitoring/fixtures.test-support.js";
import { restoreCanvas } from "./canvas.test-support.js";
import { createPlethSampler } from "./curve-samplers.js";
import { PLETH_FOOT_Y, sweepConfigOf } from "./curve-sweep.js";
import { curveViewsOf } from "./curve-view.js";
import { fieldRect } from "./geometry.js";
import { liveCanvases, monitoredScreen } from "./monitoring-screen-rig.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { CurveView } from "./curve-view.js";

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const NO_PATIENT = (): undefined => undefined;

function plethView(patch: Partial<CurveView> = {}): CurveView {
  const view = curveViewsOf("monitoring", freshChannels()).at(2);
  if (view === undefined) {
    throw new Error("No pleth");
  }
  return { ...view, trace: "trace", peakShare: 0.7, ...patch };
}

function states(screen: ReturnType<typeof monitoredScreen>): readonly (string | undefined)[] {
  return liveCanvases(screen).map((entry) => entry.context.dashes.at(-1)?.join(","));
}

describe("the pleth curve", () => {
  it("C3-SPO-005 labels curve field 3 Pleth in the SpO2 colour and sweeps at 25 mm/s", () => {
    const screen = monitoredScreen({});
    const label = screen.textOf("Pleth");
    expect(label.getAttribute("fill")).toBe(SCREEN_THEME.inverted.spo2);
    const config = sweepConfigOf(plethView(), fieldRect("curve3"), "inverted", NO_PATIENT);
    expect(config.speedMmPerS).toBe(25);
    expect(config.colour).toBe(SCREEN_THEME.inverted.spo2);
  });

  it("C3-SPO-005 OQ-677 fills 70 % of the curve field with the peaks: a normalised curve from the foot at y +90 up by 66 px", () => {
    const config = sweepConfigOf(plethView(), fieldRect("curve3"), "inverted", NO_PATIENT);
    expect(config.mapping.baselineY).toBe(PLETH_FOOT_Y);
    expect(config.mapping.gainPxPerUnit).toBeCloseTo(0.7 * 94, 5);
    const sampler = createPlethSampler(
      () => monitoredPatient({ vitals: { perfusionIndex: 3 } }),
      plethView(),
    );
    const peak = Math.max(...sampler(1000, 300));
    expect(peak).toBeGreaterThan(0.5);
    expect(peak).toBeLessThanOrEqual(1.05);
    expect(Math.min(...sampler(1000, 300))).toBeGreaterThanOrEqual(0);
  });

  it("C3-SPO-009 OQ-603 fills 30 % of the curve field with low perfusion", () => {
    const config = sweepConfigOf(
      plethView({ peakShare: 0.3 }),
      fieldRect("curve3"),
      "inverted",
      NO_PATIENT,
    );
    expect(config.mapping.gainPxPerUnit).toBeCloseTo(0.3 * 94, 5);
  });

  it("C3-SPO-005 draws the same normalised curve whatever the perfusion index, so that low perfusion is small only by its share", () => {
    const strong = createPlethSampler(
      () => monitoredPatient({ vitals: { perfusionIndex: 8 } }),
      plethView(),
    );
    const weak = createPlethSampler(
      () => monitoredPatient({ vitals: { perfusionIndex: 1 } }),
      plethView(),
    );
    const peaks = [strong, weak].map((sampler) => Math.max(...sampler(1000, 300)));
    expect(peaks[0]).toBeCloseTo(peaks[1] ?? 0, 1);
  });

  it("C3-SPO-005 shows the dashed no-signal line at y +47 without a sensor and after the sensor came off", () => {
    const config = sweepConfigOf(
      plethView({ trace: "noSignal" }),
      fieldRect("curve3"),
      "inverted",
      NO_PATIENT,
    );
    expect(config.disconnected).toBe(true);
    expect(config.mapping.baselineY).toBe(47);
    const without = monitoredScreen(null);
    expect(states(without).at(2)).toBe("2,2");
    cleanup();
    const sensor = monitoredScreen({ attachments: { spo2Probe: false } });
    expect(states(sensor).at(2)).toBe("2,2");
  });

  it("C3-SPO-009 OQ-677 draws a flat line on the baseline, not the no-signal line, while the oximeter calibrates and without a pulse", () => {
    const calibrating = monitoredScreen({});
    expect(states(calibrating).at(2)).not.toBe("2,2");
    const flat = createPlethSampler(() => monitoredPatient(), plethView({ trace: "flat" }));
    expect(flat(0, 5)).toEqual([0, 0, 0, 0, 0]);
    const pulseless = createPlethSampler(
      () => monitoredPatient({ flags: { pulsePresent: false }, vitals: { perfusionIndex: 0 } }),
      plethView(),
    );
    expect(pulseless(0, 5)).toEqual([0, 0, 0, 0, 0]);
  });

  it("C3-SPO-005 draws the trace once the oximeter measures", () => {
    const screen = monitoredScreen({});
    screen.harness.clock.advanceBy(10_000);
    expect(states(screen).at(2)).not.toBe("2,2");
    expect(createPlethSampler(NO_PATIENT, plethView())(0, 2)).toEqual([0, 0]);
  });

  it("C3-SPO-013 SP13 takes the sweep of the pleth from the pleth menu and leaves the ECG sweep alone", () => {
    const screen = monitoredScreen({});
    rotate(screen.harness, 1, 3);
    dialPress(screen.harness);
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    rotate(screen.harness, -1);
    dialPress(screen.harness);
    const views = curveViewsOf("monitoring", freshChannels());
    expect(views.map((view) => view.speedMmPerS)).toEqual([25, 25, 25, 6.25]);
    sendPatient(screen.harness, patientWith());
    expect(screen.harness.actor.getSnapshot().context.monitoring.display.plethSpeed).toBe(12.5);
  });

  it("C3-PAC-038 C3-PAC-102 the paced complexes of capturing pulses give pleth pulses when the patient captures mechanically and has a pulse", () => {
    const overlay: PacingOverlay = {
      pulseTimesMs: [1000],
      currentMa: 10,
      captureThresholdMa: 0,
      refractoryMs: 250,
      capturedPulseTimesMs: [1000],
      spikes: false,
    };
    const patient = (mechanicalCapture: boolean): ReturnType<typeof monitoredPatient> => {
      const base = monitoredPatient({
        rhythm: ASYSTOLE,
        vitals: { perfusionIndex: 3 },
        flags: { pulsePresent: true },
      });
      return { ...base, pacingResponse: { ...base.pacingResponse, mechanicalCapture } };
    };
    const peak = (mechanical: boolean, pacing: PacingOverlay | undefined): number =>
      Math.max(
        ...createPlethSampler(
          () => patient(mechanical),
          plethView(),
          () => pacing,
        )(1000, 100),
      );
    expect(peak(true, undefined)).toBe(0);
    expect(peak(true, overlay)).toBeGreaterThan(0.3);
    expect(peak(false, overlay)).toBe(0);
  });
});
