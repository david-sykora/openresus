import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import { SweepError } from "@openresus/device-sdk/sweep";
import { monitorD3FactoryProfile } from "@openresus/protocol";

import { withTrace } from "../monitoring/ecg-trace.js";
import { cabledPatient } from "../monitoring/patient.test-support.js";
import {
  ManualScheduler,
  installCanvasStub,
  recordedCanvases,
  restoreCanvas,
} from "./canvas.test-support.js";
import { layoutOf } from "./mode-layout.js";
import { FULL, ecgRowsOf, translator } from "./screen.test-support.js";
import { monitorWavesOf, rowViewsOf } from "./wave-rows.js";
import { WaveformSweeps } from "./WaveformSweeps.js";

import type { Trace } from "../monitoring/ecg-trace.js";
import type { EcgTraceSource } from "./ecg-sampler.js";

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** The Monitor rows at the factory settings. */
function monitorRows(): ReturnType<typeof rowViewsOf> {
  const profile = monitorD3FactoryProfile;
  const layout = layoutOf({
    mode: "monitor",
    monitorPara: profile.manual.monitorPara,
    wave2: monitorWavesOf(profile).wave2,
    panelOpen: false,
  });
  return rowViewsOf(layout, profile, ecgRowsOf(profile), translator(), () => 0);
}

describe("MonitorD3 ECG sweeps with a live history", () => {
  it("D3-ECG-027 the dashed line is written from the write position on: a valid row draws its trace, and at the moment its source is lost the dashes start there", () => {
    const clock = createFakeClock(0);
    const scheduler = new ManualScheduler();
    const [trace, setTrace] = createSignal<Trace>(withTrace([], "II", 0));
    const source: EcgTraceSource = { patient: () => cabledPatient(), trace: () => trace() };
    render(() => (
      <WaveformSweeps
        rows={monitorRows()}
        colours={FULL}
        clock={clock}
        scheduler={scheduler}
        ecg={source}
      />
    ));
    const [ecg] = recordedCanvases();
    clock.advanceBy(1000);
    scheduler.fire();
    expect(ecg?.context.dashes.filter((dash) => dash.length === 2)).toHaveLength(0);
    expect(ecg?.context.strokeColours.length).toBeGreaterThan(0);
    const drawnBefore = ecg?.context.dashes.length ?? 0;
    setTrace((previous) => withTrace(previous, undefined, 1000));
    clock.advanceBy(1000);
    scheduler.fire();
    const dashes = (ecg?.context.dashes ?? [])
      .slice(drawnBefore)
      .filter((dash) => dash.length === 2);
    expect(dashes.length).toBeGreaterThanOrEqual(5);
    expect(dashes.length).toBeLessThanOrEqual(6);
  });

  it("D3-ECG-027 the trace resumes at the sweep position when the source is valid again: later frames draw no dashes", () => {
    const clock = createFakeClock(0);
    const scheduler = new ManualScheduler();
    const [trace, setTrace] = createSignal<Trace>(
      withTrace(withTrace([], "II", 0), undefined, 500),
    );
    const source: EcgTraceSource = { patient: () => cabledPatient(), trace: () => trace() };
    render(() => (
      <WaveformSweeps
        rows={monitorRows()}
        colours={FULL}
        clock={clock}
        scheduler={scheduler}
        ecg={source}
      />
    ));
    const [ecg] = recordedCanvases();
    clock.advanceBy(1000);
    scheduler.fire();
    setTrace((previous) => withTrace(previous, "II", 1000));
    const drawnBefore = ecg?.context.dashes.length ?? 0;
    clock.advanceBy(500);
    scheduler.fire();
    const after = (ecg?.context.dashes ?? []).slice(drawnBefore);
    expect(after.filter((dash) => dash.length === 2)).toHaveLength(0);
    expect(after.length).toBeGreaterThan(0);
  });

  it("D3-ECG-027 a browser that gives no 2D context stops the ECG canvas with a SweepError, as the SDK canvas does", () => {
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      writable: true,
      value: (): null => null,
    });
    const source: EcgTraceSource = {
      patient: () => cabledPatient(),
      trace: () => withTrace([], "II", 0),
    };
    const draw = (): void => {
      render(() => (
        <WaveformSweeps
          rows={monitorRows()}
          colours={FULL}
          clock={createFakeClock(0)}
          scheduler={new ManualScheduler()}
          ecg={source}
        />
      ));
    };
    expect(draw).toThrow(SweepError);
  });
});
