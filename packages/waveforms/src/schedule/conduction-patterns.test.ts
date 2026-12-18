import { describe, expect, it } from "vitest";

import { createBeatSchedule } from "./create-beat-schedule.js";
import { makeRhythm } from "./fixtures.test-support.js";
import {
  codeOf,
  eventsOf,
  fixtureNamed,
  gapsOf,
  meanOf,
  qrsTimes,
  relativeSd,
} from "./schedule-helpers.test-support.js";

import type { BeatEvent } from "./beat-event.js";
import type { FixtureParams } from "./fixtures.test-support.js";

const MINUTE_MS = 60_000;
const TWO_MINUTES_MS = 120_000;

function rhythmEvents(
  generatorId: string,
  params: FixtureParams,
  rateBpm: number | null,
  toMs: number,
): readonly BeatEvent[] {
  return createBeatSchedule(makeRhythm({ generatorId, params, rateBpm })).beatsBetween(0, toMs);
}

function prOf(event: BeatEvent): number | undefined {
  return event.pWaveAt === undefined ? undefined : event.at - event.pWaveAt;
}

describe("conduction patterns: sinus", () => {
  it("makes a sinus rhythm regular when it has no rate variability", () => {
    const events = rhythmEvents(
      "sinus",
      { prMs: 160, qrsMs: 90, rateVariability: 0, morphology: "normal" },
      75,
      MINUTE_MS,
    );

    expect(new Set(gapsOf(qrsTimes(events)))).toEqual(new Set([800]));
  });

  it("varies the intervals of a sinus rhythm by about its rate variability", () => {
    const events = eventsOf(fixtureNamed("sinus"), 0, TWO_MINUTES_MS);
    const intervals = gapsOf(qrsTimes(events));

    expect(relativeSd(intervals)).toBeGreaterThan(0.02 * 0.7);
    expect(relativeSd(intervals)).toBeLessThan(0.02 * 1.3);
    expect(meanOf(intervals)).toBeCloseTo(750, 0);
  });

  it("gives every sinus beat a conducted QRS after a P wave with the PR interval", () => {
    const events = eventsOf(fixtureNamed("sinus"), 0, MINUTE_MS);

    expect(events.every((event) => event.kind === "sinus" && event.conducted)).toBe(true);
    expect(new Set(events.map(prOf))).toEqual(new Set([160]));
  });

  it("keeps the QRS duration of the bundle branch block", () => {
    const events = eventsOf(fixtureNamed("bundle branch block"), 0, 10_000);

    expect(new Set(events.map((event) => event.qrsMs))).toEqual(new Set([140]));
  });

  it("gives a first-degree block a long PR on every conducted beat", () => {
    const events = eventsOf(fixtureNamed("first-degree block"), 0, MINUTE_MS);

    expect(events.every((event) => event.conducted && event.qrsMs > 0)).toBe(true);
    expect(new Set(events.map(prOf))).toEqual(new Set([240]));
  });
});

describe("conduction patterns: atrial and junctional", () => {
  it("makes atrial fibrillation irregularly irregular without P waves", () => {
    const events = eventsOf(fixtureNamed("atrial fibrillation"), 0, TWO_MINUTES_MS);
    const intervals = gapsOf(qrsTimes(events));

    expect(events.every((event) => event.pWaveAt === undefined)).toBe(true);
    expect(events.every((event) => event.kind === "atrial" && event.conducted)).toBe(true);
    expect(relativeSd(intervals)).toBeGreaterThan(0.1);
    expect(relativeSd(intervals)).toBeLessThan(0.2);
    expect(new Set(intervals).size).toBeGreaterThan(50);
  });

  it.each([
    [2, 400],
    [3, 600],
    [4, 800],
  ])("conducts every %i-th flutter wave of 300 per minute", (ratio, gapMs) => {
    const params = { qrsMs: 90, atrialRateBpm: 300, conductionRatio: ratio };
    const events = rhythmEvents("atrial-flutter", params, 300 / ratio, MINUTE_MS);

    expect(new Set(gapsOf(qrsTimes(events)))).toEqual(new Set([gapMs]));
    expect(events.every((event) => event.at % 200 === 0)).toBe(true);
    expect(events.every((event) => event.pWaveAt === undefined && event.conducted)).toBe(true);
  });

  it("conducts a flutter in the whole ratio nearest to the commanded rate", () => {
    const params = { qrsMs: 90, atrialRateBpm: 300, conductionRatio: 2 };
    const gapFor = (rateBpm: number | null): number | undefined =>
      gapsOf(qrsTimes(rhythmEvents("atrial-flutter", params, rateBpm, 10_000)))[0];

    expect(gapFor(150)).toBe(400);
    expect(gapFor(110)).toBe(600);
    expect(gapFor(100)).toBe(600);
    expect(gapFor(75)).toBe(800);
  });

  it("rounds the flutter ratio to the nearest whole number", () => {
    const params = { qrsMs: 90, atrialRateBpm: 300, conductionRatio: 2 };
    const gapFor = (rateBpm: number): number | undefined =>
      gapsOf(qrsTimes(rhythmEvents("atrial-flutter", params, rateBpm, 10_000)))[0];

    // 300 / 125 = 2.4 gives 2; 300 / 120 = 2.5 gives 3; 300 / 85 = 3.53 gives 4.
    expect(gapFor(125)).toBe(400);
    expect(gapFor(120)).toBe(600);
    expect(gapFor(85)).toBe(800);
  });

  it("keeps the flutter ratio between 1 and 8", () => {
    const params = { qrsMs: 90, atrialRateBpm: 300, conductionRatio: 2 };
    const gapFor = (rateBpm: number): number | undefined =>
      gapsOf(qrsTimes(rhythmEvents("atrial-flutter", params, rateBpm, 20_000)))[0];

    expect(gapFor(300)).toBe(200);
    expect(gapFor(250)).toBe(200);
    expect(gapFor(40)).toBe(1600);
    expect(gapFor(1)).toBe(1600);
  });

  it("uses the catalogue ratio of a flutter without a rate", () => {
    const gapFor = (conductionRatio: number): number | undefined =>
      gapsOf(
        qrsTimes(
          rhythmEvents(
            "atrial-flutter",
            { qrsMs: 90, atrialRateBpm: 300, conductionRatio },
            null,
            10_000,
          ),
        ),
      )[0];

    expect([2, 3, 4].map(gapFor)).toEqual([400, 600, 800]);
  });

  it("follows another atrial rate of the flutter", () => {
    const params = { qrsMs: 90, atrialRateBpm: 240, conductionRatio: 2 };

    expect(gapsOf(qrsTimes(rhythmEvents("atrial-flutter", params, 120, 10_000)))[0]).toBe(500);
  });

  it("rejects a flutter rate of 0", () => {
    const params = { qrsMs: 90, atrialRateBpm: 300, conductionRatio: 2 };

    expect(codeOf(() => rhythmEvents("atrial-flutter", params, 0, 1000))).toBe("INVALID_RATE");
  });

  it("makes an SVT regular and narrow without P waves", () => {
    const events = eventsOf(fixtureNamed("svt"), 0, MINUTE_MS);
    const gaps = gapsOf(qrsTimes(events));

    expect(events.length).toBe(180);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
    expect(events.every((event) => event.pWaveAt === undefined && event.kind === "atrial")).toBe(
      true,
    );
  });

  it("puts the retrograde P wave of a junctional rhythm right after the QRS", () => {
    const events = eventsOf(fixtureNamed("junctional"), 0, 10_000);

    expect(events.every((event) => event.kind === "junctional" && !event.conducted)).toBe(true);
    expect(events.every((event) => event.pWaveAt === event.at + event.qrsMs)).toBe(true);
  });

  it("gives a junctional rhythm without P wave none", () => {
    const params = { qrsMs: 90, rateVariability: 0.02, pWave: "absent" };
    const events = rhythmEvents("junctional", params, 50, 10_000);

    expect(events.length).toBeGreaterThan(5);
    expect(events.every((event) => event.pWaveAt === undefined && !event.conducted)).toBe(true);
  });
});

describe("conduction patterns: AV blocks", () => {
  it("lengthens the PR of a Mobitz I block until a QRS is dropped", () => {
    const events = eventsOf(fixtureNamed("mobitz I"), 0, 3000);

    expect(events).toEqual([
      { at: 160, kind: "sinus", qrsMs: 90, conducted: true, beatIndex: 0, pWaveAt: 0 },
      { at: 950, kind: "sinus", qrsMs: 90, conducted: true, beatIndex: 1, pWaveAt: 750 },
      { at: 1740, kind: "sinus", qrsMs: 90, conducted: true, beatIndex: 2, pWaveAt: 1500 },
      { at: 2250, kind: "sinus", qrsMs: 0, conducted: false, beatIndex: 3, pWaveAt: 2250 },
    ]);
  });

  it("repeats the Mobitz I cycle and keeps the ventricular rate", () => {
    const events = eventsOf(fixtureNamed("mobitz I"), 0, MINUTE_MS);
    const qrs = events.filter((event) => event.qrsMs > 0);
    const dropped = events.filter((event) => !event.conducted);

    expect(qrs.length).toBe(60);
    expect(dropped.length).toBe(20);
    expect(dropped.every((event) => event.qrsMs === 0 && event.pWaveAt === event.at)).toBe(true);
    expect(qrs.map(prOf).slice(0, 6)).toEqual([160, 200, 240, 160, 200, 240]);
  });

  it("keeps the PR of a Mobitz II block fixed and drops a QRS in every cycle", () => {
    const events = eventsOf(fixtureNamed("mobitz II"), 0, 2000);

    expect(events).toEqual([
      { at: 200, kind: "sinus", qrsMs: 120, conducted: true, beatIndex: 0, pWaveAt: 0 },
      { at: 867, kind: "sinus", qrsMs: 120, conducted: true, beatIndex: 1, pWaveAt: 667 },
      { at: 1333, kind: "sinus", qrsMs: 0, conducted: false, beatIndex: 2, pWaveAt: 1333 },
    ]);
  });

  it("drops one QRS in three P waves and gives 60 QRS complexes per minute for Mobitz II", () => {
    const events = eventsOf(fixtureNamed("mobitz II"), 0, MINUTE_MS);
    const conducted = events.filter((event) => event.conducted);

    expect(conducted.length).toBe(60);
    expect(events.length).toBe(90);
    expect(conducted.every((event) => Math.abs((prOf(event) ?? 0) - 200) <= 1)).toBe(true);
  });

  it("lets the atria and ventricles of a third-degree block beat independently", () => {
    const events = eventsOf(fixtureNamed("third-degree block"), 0, MINUTE_MS);
    const atrial = events.filter((event) => event.qrsMs === 0);
    const escape = events.filter((event) => event.qrsMs > 0);

    // The first P wave comes a seeded fraction of a period after the start (index 0 is kept).
    expect(atrial.length).toBe(75);
    expect(escape.length).toBe(40);
    expect(new Set(gapsOf(atrial.map((event) => event.at))).size).toBeLessThanOrEqual(2);
    expect(new Set(gapsOf(escape.map((event) => event.at)))).toEqual(new Set([1500]));
    expect(atrial.every((event) => !event.conducted && event.pWaveAt === event.at)).toBe(true);
    expect(
      escape.every(
        (event) => event.kind === "escape" && !event.conducted && event.pWaveAt === undefined,
      ),
    ).toBe(true);
  });

  it("does not let a P wave of a third-degree block coincide with a QRS at the same rate ratio", () => {
    const events = eventsOf(fixtureNamed("third-degree block"), 0, 10_000);
    const escapeTimes = new Set(events.filter((event) => event.qrsMs > 0).map((event) => event.at));
    const atrial = events.filter((event) => event.qrsMs === 0);

    expect(atrial[0]?.at).toBeGreaterThan(0);
    expect(atrial.some((event) => escapeTimes.has(event.at))).toBe(false);
  });

  it("lets the P waves of a third-degree block walk through the QRS at other rates", () => {
    const params = { atrialRateBpm: 80, qrsMs: 120 };
    const events = rhythmEvents("av-block-3", params, 47, TWO_MINUTES_MS);
    const escape = events.filter((event) => event.qrsMs > 0).map((event) => event.at);
    const distanceToPreviousP = escape.map((time) => {
      const previous = events.filter((event) => event.qrsMs === 0 && event.at <= time).at(-1);
      return time - (previous?.at ?? 0);
    });

    expect(new Set(distanceToPreviousP).size).toBeGreaterThan(10);
  });
});

describe("conduction patterns: ventricular and paced", () => {
  it("gives ventricular tachycardia wide unconducted beats without P waves", () => {
    const events = eventsOf(fixtureNamed("ventricular tachycardia"), 0, MINUTE_MS);

    expect(events.length).toBe(180);
    expect(
      events.every(
        (event) =>
          event.kind === "ventricular" &&
          event.qrsMs === 180 &&
          !event.conducted &&
          event.pWaveAt === undefined,
      ),
    ).toBe(true);
  });

  it("varies the beat interval of an idioventricular rhythm", () => {
    const events = eventsOf(fixtureNamed("idioventricular"), 0, TWO_MINUTES_MS);
    const intervals = gapsOf(qrsTimes(events));

    expect(events[0]?.qrsMs).toBe(160);
    expect(new Set(intervals).size).toBeGreaterThan(5);
    expect(meanOf(intervals)).toBeCloseTo(2000, -1);
  });

  it("gives polymorphic VT regular ventricular beats", () => {
    const events = eventsOf(fixtureNamed("polymorphic vt"), 0, MINUTE_MS);
    const gaps = gapsOf(qrsTimes(events));

    expect(events.length).toBe(220);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
    expect(events.every((event) => event.kind === "ventricular" && event.qrsMs === 180)).toBe(true);
  });

  it("gives a paced rhythm regular paced beats", () => {
    const events = eventsOf(fixtureNamed("paced"), 0, MINUTE_MS);

    expect(new Set(gapsOf(qrsTimes(events)))).toEqual(new Set([1000]));
    expect(events.every((event) => event.kind === "paced" && event.qrsMs === 160)).toBe(true);
  });

  it("gives PEA the organised beats of the sinus generator", () => {
    const sinus = fixtureNamed("sinus");
    const pea = rhythmEvents("sinus", sinus.params, 80, 10_000);

    expect(pea).toEqual(eventsOf(sinus, 0, 10_000));
    expect(pea.every((event) => event.qrsMs > 0)).toBe(true);
  });
});
