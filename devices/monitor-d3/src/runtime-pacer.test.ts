import { afterEach, describe, expect, it } from "vitest";

import { createTestHost } from "./host.test-support.js";
import { ecgFactsOf } from "./machine/ecg-selectors.js";
import { pacerProfile } from "./machine/pacer-rig.test-support.js";
import { ASYSTOLE, cabledPatient } from "./monitoring/patient.test-support.js";
import { createMonitorD3Runtime } from "./runtime.js";
import { createRecordingSoundPort } from "./sound/sound-port.test-support.js";

import type { TestHost } from "./host.test-support.js";
import type { PatientOverrides } from "./monitoring/patient.test-support.js";
import type { MonitorD3Runtime } from "./runtime.js";

const runtimes: MonitorD3Runtime[] = [];

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

/** A started device in Pacer mode on a test host, past the lamp test, with the patient of a test. */
interface Started extends TestHost {
  readonly runtime: MonitorD3Runtime;
}

/** The device in Pacer mode with Fixed Mode at a rate, on a host whose patient wears the pads and the cable. */
function start(
  rate: number,
  patient: PatientOverrides,
  defaultMode: "demand" | "fixed" = "fixed",
): Started {
  const host = createTestHost(pacerProfile({ pacer: { rate, defaultMode } }));
  const runtime = createMonitorD3Runtime(host.context, {
    wallClock: host.wallClock,
    sound: createRecordingSoundPort(),
  });
  runtimes.push(runtime);
  host.setPatient(cabledPatient({ attachments: { pads: true }, ...patient }));
  runtime.send({ type: "modeKnob.turn", position: "pacer" });
  host.clock.advanceBy(4000);
  return { ...host, runtime };
}

/** Presses `Start Pacing`. */
function startPacing(runtime: MonitorD3Runtime): void {
  runtime.send({ type: "press.soft1" });
  runtime.send({ type: "release.soft1" });
}

describe("MonitorD3 runtime pacing with the QRS detector", () => {
  it("D3-PAC-042 D3-PAC-035 D3-PAC-037 with capture the detector senses the captured paced complexes and the HR follows the paced rate", () => {
    const { runtime, clock } = start(100, { flags: { pacingCaptured: true } });
    startPacing(runtime);
    clock.advanceBy(30_000);
    expect(ecgFactsOf(runtime.snapshot()).hr).toBeGreaterThanOrEqual(97);
    expect(ecgFactsOf(runtime.snapshot()).hr).toBeLessThanOrEqual(104);
    const overlay = runtime.snapshot().context.pacer?.overlay;
    expect(overlay?.capturedPulseTimesMs?.length).toBeGreaterThan(40);
    expect(overlay?.spikes).toBe(false);
  });

  it("D3-PAC-042 D3-PAC-040 without capture the HR follows the intrinsic rate and the R-wave markers stand over the intrinsic beats", () => {
    const { runtime, clock } = start(100, { flags: { pacingCaptured: false } });
    startPacing(runtime);
    clock.advanceBy(30_000);
    expect(ecgFactsOf(runtime.snapshot()).hr).toBe(60);
    const peaks = runtime.snapshot().context.pacer?.rwavePeaks ?? [];
    // The pulses are not sensed beats: an intrinsic beat in the refractory period after a pulse (261 ms at 100 ppm) gets no marker.
    expect(peaks.length).toBeGreaterThan(5);
    expect(peaks.length).toBeLessThan(20);
    expect(runtime.snapshot().context.pacer?.overlay?.capturedPulseTimesMs).toEqual([]);
  });

  it("D3-PAC-040 with capture no R-wave marker stands over a captured paced complex", () => {
    const { runtime, clock } = start(100, { flags: { pacingCaptured: true } });
    startPacing(runtime);
    clock.advanceBy(20_000);
    const pacer = runtime.snapshot().context.pacer;
    const peaks = pacer?.rwavePeaks ?? [];
    const captured = pacer?.overlay?.capturedPulseTimesMs ?? [];
    expect(captured.length).toBeGreaterThan(20);
    expect(peaks.length).toBeGreaterThan(2);
    // A paced complex starts 40 ms after its pulse and lasts 120 ms: its peak is about 100 ms after the pulse.
    for (const pulse of captured) {
      expect(peaks.filter((peak) => Math.abs(peak - (pulse + 100)) < 45)).toEqual([]);
    }
  });

  it("D3-PAC-032 Demand Mode: an intrinsic rhythm above the set rate inhibits every pulse at the runtime", () => {
    const { runtime, clock } = start(40, { flags: { pacingCaptured: false } }, "demand");
    clock.advanceBy(3000);
    startPacing(runtime);
    clock.advanceBy(30_000);
    expect(runtime.snapshot().context.pacer?.pulses).toEqual([]);
    expect(runtime.snapshot().context.pacer?.running).toBe(true);
  });

  it("D3-PAC-032 Demand Mode: in asystole the device paces at the set rate", () => {
    const { runtime, clock } = start(60, { rhythm: ASYSTOLE }, "demand");
    startPacing(runtime);
    clock.advanceBy(10_000);
    expect(runtime.snapshot().context.pacer?.pulses.length).toBe(11);
  });
});
