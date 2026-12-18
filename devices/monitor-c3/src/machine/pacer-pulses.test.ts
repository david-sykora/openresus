import { describe, expect, it } from "vitest";

import { refractoryMsForRate } from "@openresus/waveforms";

import { lozengeOn } from "../pacer/pacer-markers.js";
import {
  PACER_PATIENT,
  changePatient,
  click,
  detents,
  effectsOfType,
  giveHr,
  pacerModeRig,
  pacerOf,
  pulseTimes,
  qrsNow,
  send,
  setIntensity,
  snapshotOf,
  stepFrequency,
  stimNow,
} from "./pacer-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** A running pacer and the clock time at its start. */
interface StartedRig {
  readonly harness: Harness;
  readonly start: number;
}

/** A pacer in FIX at 60 /min (escape interval 1000 ms) running at 10 mA; the clock stands at the start. */
function fixAt60(): StartedRig {
  const harness = pacerModeRig();
  click(harness, "soft4");
  click(harness, "soft3");
  stepFrequency(harness, -1, 2);
  const start = harness.clock.now();
  setIntensity(harness, 10);
  return { harness, start };
}

/** A pacer in DEMAND at 60 /min running at 10 mA. */
function demandAt60(): StartedRig {
  const harness = pacerModeRig();
  stepFrequency(harness, -1, 2);
  const start = harness.clock.now();
  setIntensity(harness, 10);
  return { harness, start };
}

describe("the pulses", () => {
  it("C3-PAC-036 PA13 FIX delivers a pulse every escape interval, the first one after one interval from the start", () => {
    const { harness, start } = fixAt60();
    harness.clock.advanceBy(999);
    expect(pulseTimes(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness)).toEqual([start + 1000]);
    harness.clock.advanceBy(3000);
    expect(pulseTimes(harness)).toEqual([start + 1000, start + 2000, start + 3000, start + 4000]);
  });

  it("C3-PAC-036 OQ-816 at 70 /min the interval is 858 ms: the timer is rounded up and the fraction does not add up", () => {
    const harness = pacerModeRig();
    click(harness, "soft4");
    click(harness, "soft3");
    const start = harness.clock.now();
    setIntensity(harness, 10);
    harness.clock.advanceBy(10_000);
    const times = pulseTimes(harness);
    expect(times[0]).toBe(start + 858);
    expect(times.slice(1).map((time, index) => time - (times.at(index) ?? 0))).toSatisfy(
      (gaps: number[]) => gaps.every((gap) => gap === 858),
    );
  });

  it.each([
    [30, 2000],
    [100, 600],
    [150, 400],
  ])("C3-PAC-036 the escape interval at %i /min is %i ms", (rate, intervalMs) => {
    const harness = pacerModeRig();
    click(harness, "soft4");
    click(harness, "soft3");
    stepFrequency(harness, rate > 70 ? 1 : -1, Math.abs(rate - 70) / 5);
    const start = harness.clock.now();
    setIntensity(harness, 10);
    harness.clock.advanceBy(intervalMs * 3);
    expect(pulseTimes(harness)).toEqual([
      start + intervalMs,
      start + 2 * intervalMs,
      start + 3 * intervalMs,
    ]);
  });

  it("C3-PAC-036 C3-PAC-037 DEMAND without any QRS: the first pulse is due two escape intervals after the start, then every interval", () => {
    const { harness, start } = demandAt60();
    harness.clock.advanceBy(1999);
    expect(pulseTimes(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness)).toEqual([start + 2000]);
    harness.clock.advanceBy(2000);
    expect(pulseTimes(harness)).toEqual([start + 2000, start + 3000, start + 4000]);
  });

  it("C3-PAC-037 OQ-725 DEMAND: a QRS after one escape interval from the start makes the first pulse one interval after that QRS", () => {
    const { harness, start } = demandAt60();
    harness.clock.advanceBy(1500);
    qrsNow(harness);
    harness.clock.advanceBy(999);
    expect(pulseTimes(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness)).toEqual([start + 2500]);
  });

  it("C3-PAC-037 OQ-725 DEMAND: a QRS in the first escape interval does not bring the first pulse before two intervals from the start", () => {
    const { harness, start } = demandAt60();
    harness.clock.advanceBy(400);
    qrsNow(harness);
    harness.clock.advanceBy(1599);
    expect(pulseTimes(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness)).toEqual([start + 2000]);
  });

  it("C3-PAC-031 PA14 in DEMAND every pulse and every sensed QRS restarts the escape interval: an intrinsic 40 /min gives one pulse per intrinsic cycle", () => {
    const { harness, start } = demandAt60();
    for (let beat = 0; beat < 4; beat += 1) {
      harness.clock.advanceBy(1500);
      qrsNow(harness);
    }
    // QRS at 1500, 3000, 4500, 6000 after the start; one pulse after each one but the last, 1000 ms later.
    expect(pulseTimes(harness)).toEqual([start + 2500, start + 4000, start + 5500]);
  });

  it("C3-PAC-030 PA13 FIX ignores the QRS complexes: they neither inhibit a pulse nor restart the interval", () => {
    const { harness, start } = fixAt60();
    for (let beat = 0; beat < 4; beat += 1) {
      harness.clock.advanceBy(500);
      qrsNow(harness);
    }
    expect(pulseTimes(harness)).toEqual([start + 1000, start + 2000]);
  });

  it("C3-PAC-040 PA55 DEMAND with the patient's rate above the set frequency delivers no pulse; the pacer stays running and STIM turns steady after two escape intervals", () => {
    const { harness, start } = demandAt60();
    for (let beat = 0; beat < 10; beat += 1) {
      harness.clock.advanceBy(600);
      qrsNow(harness);
    }
    expect(pulseTimes(harness)).toEqual([]);
    expect(pacerOf(harness).therapy).toBe("running");
    expect(stimNow(harness)).toBe("steady");
    expect(harness.clock.now() - start).toBe(6000);
  });

  it("C3-PAC-042 PA55 STIM is off before the first two intervals pass, flashes 0.1 s after a pulse for 0.4 s and is steady after more than two intervals without a pulse", () => {
    const { harness } = fixAt60();
    expect(stimNow(harness)).toBe("on");
    harness.clock.advanceBy(400);
    expect(stimNow(harness)).toBe("off");
    harness.clock.advanceBy(600);
    harness.clock.advanceBy(99);
    expect(stimNow(harness)).toBe("off");
    harness.clock.advanceBy(1);
    expect(stimNow(harness)).toBe("on");
    harness.clock.advanceBy(399);
    expect(stimNow(harness)).toBe("on");
    harness.clock.advanceBy(1);
    expect(stimNow(harness)).toBe("off");
  });

  it("C3-PAC-027 PA08 a new frequency applies at once: the next pulse is due one new escape interval after the last pulse", () => {
    const { harness, start } = fixAt60();
    harness.clock.advanceBy(1000);
    click(harness, "soft5");
    detents(harness, 1, 8);
    expect(pulseTimes(harness)).toEqual([start + 1000]);
    harness.clock.advanceBy(599);
    expect(pulseTimes(harness)).toEqual([start + 1000]);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness)).toEqual([start + 1000, start + 1600]);
  });

  it("C3-PAC-027 PA08 a new frequency whose moment has passed delivers the pulse at once", () => {
    const { harness, start } = fixAt60();
    harness.clock.advanceBy(1900);
    click(harness, "soft5");
    detents(harness, 1, 10);
    expect(pulseTimes(harness)).toEqual([start + 1000, start + 1900]);
  });

  it("C3-PAC-027 PA08 in DEMAND the new interval counts from the last sensed QRS", () => {
    const { harness, start } = demandAt60();
    harness.clock.advanceBy(1500);
    qrsNow(harness);
    harness.clock.advanceBy(300);
    click(harness, "soft5");
    detents(harness, 1, 6);
    // 90 /min: 667 ms after the QRS at 1500, i.e. at 2167 (rounded up).
    harness.clock.advanceBy(366);
    expect(pulseTimes(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness)).toEqual([start + 2167]);
  });
});

describe("sensing and the refractory period", () => {
  it("C3-PAC-088 OQ-726 a QRS inside the refractory period after a pulse is not sensed; one at its end is", () => {
    const { harness } = demandAt60();
    harness.clock.advanceBy(2000);
    const [pulse] = pulseTimes(harness);
    const refractoryMs = refractoryMsForRate(60);
    expect(refractoryMs).toBeGreaterThan(180);
    harness.clock.advanceBy(refractoryMs - 1);
    qrsNow(harness);
    expect(pacerOf(harness).lastSensedAtMs).toBeUndefined();
    harness.clock.advanceBy(1);
    qrsNow(harness);
    expect(pacerOf(harness).lastSensedAtMs).toBe((pulse ?? 0) + refractoryMs);
  });

  it("C3-PAC-088 a captured paced complex, which starts 40 ms after its pulse, does not restart the escape interval", () => {
    const { harness } = demandAt60();
    harness.clock.advanceBy(2000);
    const before = pacerOf(harness).lastSensedAtMs;
    harness.clock.advanceBy(40);
    qrsNow(harness);
    expect(pacerOf(harness).lastSensedAtMs).toBe(before);
    harness.clock.advanceBy(960);
    expect(pulseTimes(harness)).toHaveLength(2);
  });

  it("C3-PAC-032 DEMAND senses the QRS events of the server only while the pacer runs: an inactive pacer notes none", () => {
    const harness = pacerModeRig();
    giveHr(harness, 100);
    expect(pacerOf(harness).lastSensedAtMs).toBeUndefined();
    expect(snapshotOf(harness).context.monitoring.ecg.hr).toBe(100);
  });
});

describe("capture and the pacing overlay", () => {
  it("C3-PAC-038 PA13 each pulse records the snapshot flag pacingCaptured of that moment and the overlay lists the capturing pulses", () => {
    const { harness, start } = fixAt60();
    harness.clock.advanceBy(1000);
    changePatient(harness, { ...PACER_PATIENT, flags: { pacingCaptured: true } });
    harness.clock.advanceBy(1000);
    changePatient(harness, { ...PACER_PATIENT, flags: { pacingCaptured: false } });
    harness.clock.advanceBy(1000);
    const overlay = pacerOf(harness).overlay;
    expect(overlay).toMatchObject({
      pulseTimesMs: [start + 1000, start + 2000, start + 3000],
      capturedPulseTimesMs: [start + 2000],
      currentMa: 10,
      spikes: false,
      refractoryMs: refractoryMsForRate(60),
    });
  });

  it("C3-PAC-102 the device never reads the capture threshold: the overlay carries a fixed 0 and a threshold of the patient changes nothing", () => {
    const { harness } = fixAt60();
    harness.clock.advanceBy(1000);
    const patient = snapshotOf(harness).context.patient;
    expect(patient?.pacingResponse.captureThresholdMa).toBe(70);
    expect(pacerOf(harness).overlay?.captureThresholdMa).toBe(0);
    expect(pacerOf(harness).pulses.map((pulse) => pulse.captured)).toEqual([false]);
  });

  it("C3-PAC-038 TS-70 the pulse history keeps the latest 20 s", () => {
    const { harness } = fixAt60();
    harness.clock.advanceBy(60_000);
    const times = pulseTimes(harness);
    expect(times).toHaveLength(21);
    expect((times.at(-1) ?? 0) - (times.at(0) ?? 0)).toBe(20_000);
  });

  it("C3-PAC-044 OQ-748 the large lozenge stands for half the RR interval of the displayed HR, 0.4 s without a numeric HR", () => {
    const { harness } = fixAt60();
    harness.clock.advanceBy(1000);
    const state = pacerOf(harness);
    const now = harness.clock.now();
    expect(state.lozengeUntilMs).toBe(now + 400);
    expect(lozengeOn(state, now + 399)).toBe(true);
    expect(lozengeOn(state, now + 400)).toBe(false);
  });

  it("C3-PAC-039 the HR field stays numeric while the pacer is active and follows the QRS complexes", () => {
    const harness = pacerModeRig();
    giveHr(harness, 100);
    setIntensity(harness, 10);
    expect(snapshotOf(harness).context.monitoring.ecg.hr).toBe(100);
    harness.clock.advanceBy(600);
    send(harness, { type: "patient.qrs", at: harness.clock.now() });
    expect(snapshotOf(harness).context.monitoring.ecg.hr).toBe(100);
  });
});

describe("no sounds", () => {
  it("C3-PAC-077 C3-SND-013 pacing adds no tone and no voice: pulses, steps, prompts and stops are silent", () => {
    const { harness } = fixAt60();
    harness.clock.advanceBy(2000);
    const tones = effectsOfType(harness, "playTone").length;
    const voices = effectsOfType(harness, "playVoice").length;
    harness.clock.advanceBy(5000);
    click(harness, "soft6");
    click(harness, "soft3");
    click(harness, "soft7");
    click(harness, "soft3");
    expect(effectsOfType(harness, "playTone")).toHaveLength(tones);
    expect(effectsOfType(harness, "playVoice")).toHaveLength(voices);
  });
});
