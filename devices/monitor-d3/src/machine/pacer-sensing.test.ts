import { afterEach, describe, expect, it } from "vitest";

import { ecgChannelOf } from "./ecg-selectors.js";
import {
  pacerOf,
  pacerRig,
  pacingChanges,
  pulseTimes,
  qrsAt,
  showPatient,
  startPacing,
} from "./pacer-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  rigs.splice(0).forEach((rig) => {
    rig.stop();
  });
});

/** A Pacer mode rig that the test stops at the end. */
function made(options: Parameters<typeof pacerRig>[0] = {}): MachineRig {
  const rig = pacerRig(options);
  rigs.push(rig);
  return rig;
}

/** Sends QRS complexes of an intrinsic rhythm from the clock time on, one every `intervalMs`, the clock moved to each. */
function intrinsicBeats(rig: MachineRig, count: number, intervalMs: number): void {
  for (let beat = 0; beat < count; beat += 1) {
    rig.advance(intervalMs);
    qrsAt(rig, rig.clock.now());
  }
}

/** The pulse times from the start of pacing, whole ms. */
function sinceStart(rig: MachineRig, startedAt: number): readonly number[] {
  return pulseTimes(rig).map((time) => time - startedAt);
}

describe("MonitorD3 pacing and the QRS detection", () => {
  it.each(["fixed", "demand"] as const)(
    "D3-PAC-031 D3-PAC-032 the first pulse in %s mode at the start with no QRS sensed is delivered at the press",
    (defaultMode) => {
      const rig = made({ pacer: { defaultMode } });
      startPacing(rig);
      expect(sinceStart(rig, rig.clock.now())).toEqual([0]);
    },
  );

  it.each([
    [30, 4000, [0, 2000, 4000]],
    [70, 1715, [0, 857, 1714]],
    [210, 572, [0, 286, 571]],
  ] as const)(
    "D3-PAC-031 Fixed Mode at %i ppm delivers a pulse every escape interval from the press, the wake-up a whole ms after the due time (%i ms): %j",
    (rate, advanceMs, expected) => {
      const rig = made({ pacer: { defaultMode: "fixed", rate } });
      startPacing(rig);
      const startedAt = rig.clock.now();
      rig.advance(advanceMs);
      expect(sinceStart(rig, startedAt)).toEqual(expected);
    },
  );

  it("D3-PAC-033 Fixed Mode with 4:1 held delivers a pulse every four escape intervals, and the release returns to the set rate at once", () => {
    const rig = made({ pacer: { defaultMode: "fixed", rate: 60 } });
    startPacing(rig);
    const startedAt = rig.clock.now();
    rig.send({ type: "pacer.fourToOne" });
    rig.advance(3999);
    expect(sinceStart(rig, startedAt)).toEqual([0]);
    rig.advance(1);
    expect(sinceStart(rig, startedAt)).toEqual([0, 4000]);
    rig.advance(1500);
    rig.send({ type: "release.soft2" });
    // 5500 ms: the last pulse was at 4000 ms, the set rate asks for 5000 ms: the pulse is due at once.
    expect(sinceStart(rig, startedAt)).toEqual([0, 4000, 5500]);
    rig.advance(1000);
    expect(sinceStart(rig, startedAt)).toEqual([0, 4000, 5500, 6500]);
  });

  it("D3-PAC-032 Demand Mode: a sensed rate above the set rate inhibits every pulse", () => {
    const rig = made({ pacer: { defaultMode: "demand", rate: 60 } });
    intrinsicBeats(rig, 1, 400);
    startPacing(rig);
    const startedAt = rig.clock.now();
    intrinsicBeats(rig, 12, 800);
    expect(sinceStart(rig, startedAt)).toEqual([]);
    expect(pacerOf(rig).running).toBe(true);
  });

  it("D3-PAC-032 Demand Mode: pulses at the set rate when the sensed rate is below it", () => {
    const rig = made({ pacer: { defaultMode: "demand", rate: 60 } });
    qrsAt(rig, rig.clock.now());
    startPacing(rig);
    const startedAt = rig.clock.now();
    rig.advance(1000);
    expect(sinceStart(rig, startedAt)).toEqual([1000]);
    rig.advance(2000);
    expect(sinceStart(rig, startedAt)).toEqual([1000, 2000, 3000]);
  });

  it("D3-PAC-032 Demand Mode: the pulses resume one escape interval after the last QRS when the sensing stops", () => {
    const rig = made({ pacer: { defaultMode: "demand", rate: 60 } });
    qrsAt(rig, rig.clock.now());
    startPacing(rig);
    const startedAt = rig.clock.now();
    intrinsicBeats(rig, 2, 500);
    expect(sinceStart(rig, startedAt)).toEqual([]);
    rig.advance(999);
    expect(sinceStart(rig, startedAt)).toEqual([]);
    rig.advance(1);
    expect(sinceStart(rig, startedAt)).toEqual([2000]);
  });

  it("D3-PAC-032 Demand Mode: a QRS whose onset is the exact moment the pulse is due does not inhibit it, whichever timer runs first", () => {
    const before = made({ pacer: { defaultMode: "demand", rate: 60 } });
    // The timer of the test is set before the start: it runs before the wake-up of the pacer at the same time.
    before.clock.setTimeout(() => {
      qrsAt(before, before.clock.now());
    }, 1000);
    startPacing(before);
    const startedBefore = before.clock.now();
    before.advance(1000);
    expect(sinceStart(before, startedBefore)).toEqual([0, 1000]);

    const after = made({ pacer: { defaultMode: "demand", rate: 60 } });
    startPacing(after);
    const startedAfter = after.clock.now();
    // The timer of the test is set after the start: the wake-up of the pacer runs first.
    after.clock.setTimeout(() => {
      qrsAt(after, after.clock.now());
    }, 1000);
    after.advance(1000);
    expect(sinceStart(after, startedAfter)).toEqual([0, 1000]);
  });

  it("D3-PAC-035 a QRS in the refractory period after a pulse is not sensed and does not restart the interval", () => {
    const rig = made({ pacer: { defaultMode: "demand", rate: 60 } });
    startPacing(rig);
    const startedAt = rig.clock.now();
    rig.advance(100);
    qrsAt(rig, rig.clock.now());
    expect(pacerOf(rig).lastSensedAtMs).toBeUndefined();
    rig.advance(900);
    expect(sinceStart(rig, startedAt)).toEqual([0, 1000]);
  });

  it("D3-PAC-035 a QRS outside the refractory period after a pulse is sensed and restarts the interval", () => {
    const rig = made({ pacer: { defaultMode: "demand", rate: 60 } });
    startPacing(rig);
    const startedAt = rig.clock.now();
    rig.advance(400);
    qrsAt(rig, rig.clock.now());
    expect(pacerOf(rig).lastSensedAtMs).toBe(startedAt + 400);
    rig.advance(1300);
    expect(sinceStart(rig, startedAt)).toEqual([0, 1400]);
  });

  it("D3-PAC-035 a captured paced complex does not restart the interval", () => {
    const rig = made({ pacer: { defaultMode: "demand", rate: 60 } });
    startPacing(rig);
    const startedAt = rig.clock.now();
    rig.advance(400);
    qrsAt(rig, rig.clock.now(), 120, true);
    rig.advance(600);
    expect(sinceStart(rig, startedAt)).toEqual([0, 1000]);
  });

  it("D3-PAC-035 a QRS is not sensed while the cable ECG is lost", () => {
    const rig = made({ pacer: { defaultMode: "fixed" } });
    showPatient(rig, { attachments: { pads: true, ecgLeads: { set: "none", off: [] } } });
    qrsAt(rig, rig.clock.now() + 500);
    expect(pacerOf(rig).lastSensedAtMs).toBeUndefined();
    expect(pacerOf(rig).rwavePeaks).toEqual([]);
  });

  it("D3-PAC-040 an R-wave peak is recorded for each sensed intrinsic QRS from the entry, while pacing is stopped, in both pacer modes", () => {
    for (const defaultMode of ["demand", "fixed"] as const) {
      const rig = made({ pacer: { defaultMode } });
      expect(pacerOf(rig).running).toBe(false);
      qrsAt(rig, 1000, 90);
      qrsAt(rig, 2000, 90);
      expect(pacerOf(rig).rwavePeaks).toEqual([1045, 2045]);
    }
  });

  it("D3-PAC-040 no R-wave peak over a captured paced complex, and none over a beat in the refractory period of a pulse", () => {
    const rig = made({ pacer: { defaultMode: "fixed", rate: 60 } });
    startPacing(rig);
    const startedAt = rig.clock.now();
    qrsAt(rig, startedAt + 40, 120, true);
    qrsAt(rig, startedAt + 100, 90);
    expect(pacerOf(rig).rwavePeaks).toEqual([]);
    qrsAt(rig, startedAt + 500, 90);
    expect(pacerOf(rig).rwavePeaks).toEqual([startedAt + 545]);
  });

  it("D3-PAC-037 the capture is recorded per pulse from the flag of the snapshot at the time of the pulse", () => {
    const rig = made({ pacer: { defaultMode: "fixed", rate: 60 } });
    startPacing(rig);
    rig.advance(1000);
    showPatient(rig, { attachments: { pads: true }, flags: { pacingCaptured: true } });
    rig.advance(1000);
    rig.advance(1000);
    showPatient(rig, { attachments: { pads: true }, flags: { pacingCaptured: false } });
    rig.advance(1000);
    expect(pacerOf(rig).pulses.map((pulse) => pulse.captured)).toEqual([
      false,
      false,
      true,
      true,
      false,
    ]);
    expect(pacerOf(rig).overlay?.capturedPulseTimesMs).toHaveLength(2);
    expect(pacerOf(rig).overlay).toMatchObject({
      spikes: false,
      currentMa: 30,
      captureThresholdMa: 0,
    });
  });

  it("D3-PAC-057 the device never reads the capture threshold: changing it in the snapshot changes nothing", () => {
    const rig = made({ pacer: { defaultMode: "fixed", rate: 60, output: 10 } });
    startPacing(rig);
    const snapshot = showPatient(rig, {
      attachments: { pads: true },
      flags: { pacingCaptured: false },
    });
    rig.send({
      type: "patient.updated",
      snapshot: {
        ...snapshot,
        pacingResponse: { ...snapshot.pacingResponse, captureThresholdMa: 1 },
      },
    });
    rig.advance(1000);
    expect(pacerOf(rig).pulses.at(-1)?.captured).toBe(false);
    expect(pacingChanges(rig)).toHaveLength(1);
  });

  it("D3-PAC-042 the HR counts the captured paced complexes: with capture it follows the paced rate", () => {
    const rig = made({ pacer: { defaultMode: "fixed", rate: 60 } });
    startPacing(rig);
    for (let beat = 0; beat < 20; beat += 1) {
      rig.advance(1000);
      qrsAt(rig, rig.clock.now() - 960, 120, true);
    }
    expect(ecgChannelOf(rig.snapshot()).hr).toBe(60);
  });

  it("D3-PAC-042 without capture the HR follows the intrinsic rate; the pace markers are not counted", () => {
    const rig = made({ pacer: { defaultMode: "fixed", rate: 120 } });
    startPacing(rig);
    for (let beat = 0; beat < 20; beat += 1) {
      rig.advance(1000);
      qrsAt(rig, rig.clock.now());
    }
    expect(pacerOf(rig).pulses.length).toBeGreaterThan(30);
    expect(ecgChannelOf(rig.snapshot()).hr).toBe(60);
  });

  it("D3-PAC-035 OQ-2465 a QRS that is reported after the pulse that was due before its report is not sensed: its onset lies before the pulse", () => {
    const rig = made({ pacer: { defaultMode: "demand", rate: 60 } });
    startPacing(rig);
    const startedAt = rig.clock.now();
    rig.advance(1020);
    // The detection reports a complex whose onset was 40 ms before the due pulse, 20 ms after the pulse was delivered.
    qrsAt(rig, startedAt + 960, 90);
    expect(sinceStart(rig, startedAt)).toEqual([0, 1000]);
    expect(pacerOf(rig).lastSensedAtMs).toBeUndefined();
    rig.advance(980);
    expect(sinceStart(rig, startedAt)).toEqual([0, 1000, 2000]);
  });
});
