import { describe, expect, it } from "vitest";

import { EcgPathologySchema } from "@openresus/protocol";
import type { EcgPathology, EcgPathologyValue, PatientRhythm } from "@openresus/protocol";

import { createBeatSchedule } from "../../schedule/create-beat-schedule.js";
import { makeRhythm, rhythmOf } from "../../schedule/fixtures.test-support.js";
import { fixtureNamed } from "../ecg-fixtures.test-support.js";
import { ECG_LEADS } from "../ecg-lead.js";
import { leadValue, sinusRhythm } from "../measure/beat-fixtures.test-support.js";
import {
  PRESET_CASES,
  FULL_LAYERS,
  OTHER_LAYERS,
  OTHER_PRESET,
  TEST_PRESET,
  differences,
  pathologyOf,
  renderAll,
  tableOf,
} from "./layer-fixtures.test-support.js";
import { ACS_LAYER_TABLE } from "./layer-table.js";

import type { BeatEvent } from "../../schedule/beat-event.js";
import type { EcgLead } from "../ecg-lead.js";
import type { EcgOverlays } from "../ecg-overlays.js";
import type { LayerTable } from "./layer-data.js";

const TABLE: LayerTable = tableOf({
  [TEST_PRESET]: { stages: { acute: FULL_LAYERS } },
  [OTHER_PRESET]: { stages: { acute: OTHER_LAYERS } },
});

const PATHOLOGY = pathologyOf(TEST_PRESET, 4.5, "acute");

const RATE_HZ = 500;
const WINDOW_MS = 8000;

/** The largest absolute value of `d` over all twelve leads and the window. */
function largestDifference(
  rhythm: PatientRhythm,
  pathology: EcgPathology = PATHOLOGY,
  overlays: EcgOverlays = {},
): number {
  const d = differences({
    rhythm,
    pathology,
    table: TABLE,
    t0Ms: 0,
    count: (WINDOW_MS * RATE_HZ) / 1000,
    sampleRateHz: RATE_HZ,
    overlays,
  });
  return Math.max(...ECG_LEADS.map((lead) => Math.max(...leadValue(d, lead).map(Math.abs))));
}

function bitIdentical(
  rhythm: PatientRhythm,
  overlays: EcgOverlays = {},
  pathology: EcgPathology = PATHOLOGY,
): boolean {
  const window = {
    rhythm,
    t0Ms: 0,
    count: (WINDOW_MS * RATE_HZ) / 1000,
    sampleRateHz: RATE_HZ,
    overlays,
  };
  const without = renderAll(window, TABLE);
  const withPathology = renderAll({ ...window, pathology }, TABLE);
  return ECG_LEADS.every(
    (lead) =>
      JSON.stringify(Array.from(leadValue(without, lead))) ===
      JSON.stringify(Array.from(leadValue(withPathology, lead))),
  );
}

function rhythmNamed(name: string): PatientRhythm {
  return rhythmOf(fixtureNamed(name));
}

/** Atrial fibrillation slow enough that the layers of one beat end before the next beat starts. */
function slowFibrillation(): PatientRhythm {
  return makeRhythm({
    generatorId: "atrial-fibrillation",
    params: { qrsMs: 90, rateVariability: 0.2 },
    rateBpm: 40,
  });
}

function sinusWith(morphology: string): PatientRhythm {
  return makeRhythm({
    generatorId: "sinus",
    params: { prMs: 160, qrsMs: 140, rateVariability: 0, morphology },
    rateBpm: 60,
  });
}

describe("gating by template", () => {
  it.each([
    ["the left bundle-branch block template", sinusWith("bundle-branch-block")],
    ["the right bundle-branch block template", sinusWith("right-bundle-branch-block")],
    ["the ventricular tachycardia template", rhythmNamed("ventricular tachycardia")],
    ["the ventricular (idioventricular) template", rhythmNamed("idioventricular")],
    ["polymorphic ventricular tachycardia", rhythmNamed("polymorphic vt")],
    ["the escape and P-only events of third-degree block", rhythmNamed("third-degree block")],
    ["the paced template", rhythmNamed("paced")],
    ["ventricular fibrillation", rhythmNamed("vf")],
    ["asystole", rhythmNamed("asystole")],
  ])("leaves %s bit for bit unchanged by any layer", (_name, rhythm) => {
    expect(bitIdentical(rhythm)).toBe(true);
    expect(largestDifference(rhythm)).toBe(0);
  });

  it("leaves the beats of the blocks unchanged while the sinus rhythm with the normal template is changed", () => {
    expect(largestDifference(sinusWith("normal"))).toBeGreaterThan(0.1);
    expect(largestDifference(sinusWith("bundle-branch-block"))).toBe(0);
  });

  it.each([
    ["sinus", "sinus"],
    ["junctional", "junctional"],
    ["atrial flutter 2:1", "flutter-conducted"],
    ["atrial fibrillation", "normal"],
    ["svt", "normal"],
    ["first-degree block", "normal"],
    ["mobitz I", "normal"],
  ])("changes the beats of %s (template %s)", (name) => {
    expect(largestDifference(rhythmNamed(name))).toBeGreaterThan(0.1);
  });

  it("changes the junctional beats by their template, not by conduction: they are not conducted", () => {
    const rhythm = rhythmNamed("junctional");
    const events = createBeatSchedule(rhythm).beatsBetween(0, WINDOW_MS);

    expect(events.length).toBeGreaterThan(3);
    expect(events.every((event) => event.kind === "junctional" && !event.conducted)).toBe(true);
    expect(largestDifference(rhythm)).toBeGreaterThan(0.1);
  });

  it("leaves a P wave without a QRS unchanged: no difference around the dropped beats of a second-degree block", () => {
    const rhythm = rhythmNamed("mobitz I");
    const shortReach = tableOf({
      [TEST_PRESET]: { stages: { acute: { ...FULL_LAYERS, t: { pulses: [] } } } },
    });
    const events = createBeatSchedule(rhythm).beatsBetween(0, WINDOW_MS);
    const dropped = events.filter((event) => event.qrsMs === 0);
    const d = differences({
      rhythm,
      pathology: PATHOLOGY,
      table: shortReach,
      t0Ms: 0,
      count: (WINDOW_MS * RATE_HZ) / 1000,
      sampleRateHz: RATE_HZ,
    });

    expect(dropped.length).toBeGreaterThan(0);
    expect(Math.max(...leadValue(d, "V3").map(Math.abs))).toBeGreaterThan(0.1);
    for (const event of dropped) {
      const first = Math.ceil(((event.at - 50) * RATE_HZ) / 1000);
      for (const lead of ECG_LEADS) {
        const around = leadValue(d, lead).subarray(first, first + (200 * RATE_HZ) / 1000);
        expect(Math.max(...Array.from(around, Math.abs)), `${lead} at ${String(event.at)}`).toBe(0);
      }
    }
  });

  it.each([
    ["the fibrillatory waves of atrial fibrillation", slowFibrillation()],
    [
      "the flutter waves",
      makeRhythm({
        generatorId: "atrial-flutter",
        params: { qrsMs: 90, atrialRateBpm: 200, conductionRatio: 4 },
        rateBpm: 50,
      }),
    ],
  ])(
    "changes only the beats, not %s: the difference is 0 well after every QRS",
    (_name, rhythm) => {
      const events: readonly BeatEvent[] = createBeatSchedule(rhythm).beatsBetween(0, WINDOW_MS);
      const d = differences({
        rhythm,
        pathology: PATHOLOGY,
        table: TABLE,
        t0Ms: 0,
        count: (WINDOW_MS * RATE_HZ) / 1000,
        sampleRateHz: RATE_HZ,
      });
      const reachMs = 700;
      let checked = 0;

      for (const lead of ECG_LEADS) {
        const samples = leadValue(d, lead);
        samples.forEach((value, index) => {
          const timeMs = (index * 1000) / RATE_HZ;
          const nearBeat = events.some(
            (event) => timeMs >= event.at - 40 && timeMs <= event.at + reachMs,
          );
          if (!nearBeat && timeMs > 3000 && timeMs < 7000) {
            checked += 1;
            expect(value, `${lead} at ${String(timeMs)}`).toBe(0);
          }
        });
      }
      expect(checked).toBeGreaterThan(1000);
      expect(
        Math.max(...ECG_LEADS.map((lead) => Math.max(...leadValue(d, lead).map(Math.abs)))),
      ).toBeGreaterThan(0.1);
    },
  );

  it("leaves every overlay unchanged: the difference is the same with compression, motion and mains noise", () => {
    const rhythm = rhythmNamed("sinus");
    const overlays: EcgOverlays = {
      cpr: { rateCpm: 110, quality: 0.8 },
      motion: { intensity: 0.5 },
      mains: { frequencyHz: 50, amplitudeMv: 0.1 },
    };
    const count = (4000 * RATE_HZ) / 1000;
    const plain = differences({
      rhythm,
      pathology: PATHOLOGY,
      table: TABLE,
      t0Ms: 0,
      count,
      sampleRateHz: RATE_HZ,
    });
    const noisy = differences({
      rhythm,
      pathology: PATHOLOGY,
      table: TABLE,
      t0Ms: 0,
      count,
      sampleRateHz: RATE_HZ,
      overlays,
    });

    for (const lead of ECG_LEADS) {
      const { [lead]: expected } = plain;
      const { [lead]: samples } = noisy;
      const worst = Math.max(
        ...samples.map((value, index) => Math.abs(value - (expected.at(index) ?? 0))),
      );
      expect(worst, lead).toBeLessThan(1e-12);
    }
  });

  it("leaves a captured paced complex and a beat whose ventricular part pacing suppresses unchanged", () => {
    const rhythm = rhythmNamed("sinus");
    const onsets = createBeatSchedule(rhythm)
      .beatsBetween(0, WINDOW_MS)
      .filter((event) => event.qrsMs > 0)
      .map((event) => event.at);
    const pacing: EcgOverlays = {
      pacing: {
        pulseTimesMs: onsets.map((onset) => onset - 100),
        currentMa: 80,
        captureThresholdMa: 60,
      },
    };

    expect(onsets.length).toBeGreaterThan(5);
    expect(bitIdentical(rhythm, pacing)).toBe(true);
    expect(bitIdentical(rhythm, {})).toBe(false);
  });
});

/** A rhythm, the start of one of its beats and all its beats with a QRS. */
interface LaterBeat {
  readonly rhythm: PatientRhythm;
  readonly startMs: number;
  readonly beats: readonly BeatEvent[];
}

describe("change per beat", () => {
  const PREVIOUS: EcgPathologyValue = { preset: OTHER_PRESET, stMm: 2, stage: "acute" };

  /** A slow sinus rhythm (40 beats per minute: the layers of a beat end before the next beat starts) with a beat after 3 s. */
  function laterBeat(): LaterBeat {
    const rhythm = sinusRhythm({ morphology: "normal", qrsMs: 96, rateBpm: 40 });
    const beats = createBeatSchedule(rhythm)
      .beatsBetween(0, WINDOW_MS)
      .filter((event) => event.qrsMs > 0);
    const event = beats.find((candidate) => candidate.at > 3000);
    if (event === undefined) {
      throw new Error("No beat after 3 s");
    }
    return { rhythm, startMs: event.pWaveAt ?? event.at, beats };
  }

  function dOf(
    rhythm: PatientRhythm,
    pathology: EcgPathology,
  ): Readonly<Record<EcgLead, Float64Array>> {
    return differences({
      rhythm,
      pathology,
      table: TABLE,
      t0Ms: 0,
      count: (WINDOW_MS * RATE_HZ) / 1000,
      sampleRateHz: RATE_HZ,
    });
  }

  function mismatch(
    actual: Readonly<Record<EcgLead, Float64Array>>,
    expected: Readonly<Record<EcgLead, Float64Array>>,
    fromMs: number,
    toMs: number,
  ): number {
    const first = Math.ceil((fromMs * RATE_HZ) / 1000);
    const end = Math.ceil((toMs * RATE_HZ) / 1000);
    return Math.max(
      ...ECG_LEADS.map((lead) => {
        const mine = leadValue(actual, lead).subarray(first, end);
        const theirs = leadValue(expected, lead).subarray(first, end);
        return Math.max(...mine.map((value, index) => Math.abs(value - (theirs.at(index) ?? 0))));
      }),
    );
  }

  it("draws a beat that starts before sinceMs whole with the previous value and every later beat with the current value", () => {
    const { rhythm, startMs } = laterBeat();
    const mixed = dOf(rhythm, { ...pathologyOf(TEST_PRESET, 4.5, "acute", startMs, PREVIOUS) });
    const onlyPrevious = dOf(rhythm, pathologyOf(OTHER_PRESET, 2, "acute"));
    const onlyCurrent = dOf(rhythm, PATHOLOGY);

    expect(mismatch(mixed, onlyPrevious, 0, startMs)).toBeLessThan(1e-12);
    expect(mismatch(mixed, onlyCurrent, startMs, WINDOW_MS)).toBeLessThan(1e-12);
    expect(mismatch(onlyPrevious, onlyCurrent, 0, startMs)).toBeGreaterThan(0.05);
    expect(mismatch(onlyPrevious, onlyCurrent, startMs, WINDOW_MS)).toBeGreaterThan(0.05);
  });

  it("lets the beat in progress finish with the previous value when the change arrives inside it", () => {
    const { rhythm, beats } = laterBeat();
    const running = beats.find((event) => event.at > 4000 && event.at < 5000);
    if (running === undefined) {
      throw new Error("No beat between 4 s and 5 s");
    }
    const sinceMs = running.at + 100;
    const next = beats.find((event) => event.at > running.at);
    const nextStartMs = next?.pWaveAt ?? next?.at ?? Number.NaN;
    const mixed = dOf(rhythm, pathologyOf(TEST_PRESET, 4.5, "acute", sinceMs, PREVIOUS));
    const onlyPrevious = dOf(rhythm, pathologyOf(OTHER_PRESET, 2, "acute"));
    const onlyCurrent = dOf(rhythm, PATHOLOGY);

    expect(sinceMs).toBeLessThan(nextStartMs);
    expect(mismatch(mixed, onlyPrevious, 0, nextStartMs)).toBeLessThan(1e-12);
    expect(mismatch(mixed, onlyCurrent, nextStartMs, WINDOW_MS)).toBeLessThan(1e-12);
  });

  it("has no ramp and no cross-fade: the difference jumps from one beat to the next only through the beats' own layers", () => {
    const { rhythm, startMs } = laterBeat();
    const mixed = dOf(rhythm, pathologyOf(TEST_PRESET, 4.5, "acute", startMs, PREVIOUS));
    const onlyPrevious = dOf(rhythm, pathologyOf(OTHER_PRESET, 2, "acute"));
    const onlyCurrent = dOf(rhythm, PATHOLOGY);

    for (const lead of ECG_LEADS) {
      for (
        let index = Math.round(((startMs - 600) * RATE_HZ) / 1000);
        index < Math.round((startMs * RATE_HZ) / 1000) + 300;
        index += 1
      ) {
        const value = leadValue(mixed, lead).at(index) ?? Number.NaN;
        const fromPrevious = leadValue(onlyPrevious, lead).at(index) ?? Number.NaN;
        const fromCurrent = leadValue(onlyCurrent, lead).at(index) ?? Number.NaN;
        expect(
          Math.min(Math.abs(value - fromPrevious), Math.abs(value - fromCurrent)),
          `${lead} sample ${String(index)}`,
        ).toBeLessThan(1e-12);
      }
    }
  });

  it("starts the new value with the beat whose P wave starts exactly at sinceMs and keeps the old one if it starts a millisecond earlier", () => {
    const { rhythm, startMs } = laterBeat();
    const atStart = dOf(rhythm, pathologyOf(TEST_PRESET, 4.5, "acute", startMs, PREVIOUS));
    const oneLater = dOf(rhythm, pathologyOf(TEST_PRESET, 4.5, "acute", startMs + 1, PREVIOUS));
    const onlyPrevious = dOf(rhythm, pathologyOf(OTHER_PRESET, 2, "acute"));
    const onlyCurrent = dOf(rhythm, PATHOLOGY);
    const beatEnd = startMs + 700;

    expect(mismatch(atStart, onlyCurrent, startMs, beatEnd)).toBeLessThan(1e-12);
    expect(mismatch(oneLater, onlyPrevious, startMs, beatEnd)).toBeLessThan(1e-12);
  });

  it("takes the QRS onset as the start of a beat without a P wave (atrial fibrillation)", () => {
    const rhythm = slowFibrillation();
    const beats = createBeatSchedule(rhythm)
      .beatsBetween(0, WINDOW_MS)
      .filter((event) => event.qrsMs > 0);
    // The previous beat's layers must have ended (700 ms) and the time must be a sample of the 500 Hz grid.
    const event = beats.find(
      (candidate, index) =>
        candidate.at > 3000 &&
        candidate.at % 2 === 0 &&
        candidate.at - (beats.at(index - 1)?.at ?? 0) >= 700,
    );
    if (event === undefined) {
      throw new Error("No suitable beat after 3 s");
    }
    const onlyPrevious = dOf(rhythm, pathologyOf(OTHER_PRESET, 2, "acute"));
    const onlyCurrent = dOf(rhythm, PATHOLOGY);
    // Only the beat itself: the layers of the next beat start 40 ms before its QRS.
    const next = (beats.find((candidate) => candidate.at > event.at)?.at ?? WINDOW_MS) - 60;
    const at = dOf(rhythm, pathologyOf(TEST_PRESET, 4.5, "acute", event.at, PREVIOUS));
    const later = dOf(rhythm, pathologyOf(TEST_PRESET, 4.5, "acute", event.at + 1, PREVIOUS));

    expect(event.pWaveAt).toBeUndefined();
    expect(mismatch(at, onlyCurrent, event.at, next)).toBeLessThan(1e-12);
    expect(mismatch(later, onlyPrevious, event.at, next)).toBeLessThan(1e-12);
  });

  it("takes the QRS onset as the start of a junctional beat whose P wave lies after the QRS: a change inside its QRS keeps the previous value for that beat", () => {
    const rhythm = rhythmNamed("junctional");
    const beats = createBeatSchedule(rhythm)
      .beatsBetween(0, WINDOW_MS)
      .filter((event) => event.qrsMs > 0);
    const event = beats.find((candidate) => candidate.at > 3000);
    if (event === undefined) {
      throw new Error("No beat after 3 s");
    }
    const from = event.at - 40;
    const to = event.at + 700;
    const onlyPrevious = dOf(rhythm, pathologyOf(OTHER_PRESET, 2, "acute"));
    const onlyCurrent = dOf(rhythm, PATHOLOGY);
    const inside = dOf(rhythm, pathologyOf(TEST_PRESET, 4.5, "acute", event.at + 20, PREVIOUS));
    const before = dOf(rhythm, pathologyOf(TEST_PRESET, 4.5, "acute", event.at, PREVIOUS));

    expect(event.pWaveAt).toBeGreaterThanOrEqual(event.at + event.qrsMs);
    expect(mismatch(onlyPrevious, onlyCurrent, from, to)).toBeGreaterThan(0.05);
    expect(mismatch(inside, onlyPrevious, from, to)).toBeLessThan(1e-12);
    expect(mismatch(before, onlyCurrent, from, to)).toBeLessThan(1e-12);
  });

  it("draws every beat with the current value when sinceMs is 0, and none with a layer when both values are none", () => {
    const rhythm = rhythmNamed("sinus");
    const none = { preset: "none", stMm: null, stage: null } as const;
    const bothNone = EcgPathologySchema.parse({ ...none, sinceMs: 3000, previous: none });

    expect(
      largestDifference(rhythm, pathologyOf(TEST_PRESET, 4.5, "acute", 0, PREVIOUS)),
    ).toBeGreaterThan(0.1);
    expect(largestDifference(rhythm, bothNone)).toBe(0);
  });

  it("draws the beats before the change without a layer when the previous value is none", () => {
    const { rhythm, startMs } = laterBeat();
    const mixed = dOf(rhythm, pathologyOf(TEST_PRESET, 4.5, "acute", startMs));

    expect(mismatch(mixed, dOf(rhythm, PATHOLOGY), startMs, WINDOW_MS)).toBeLessThan(1e-12);
    for (const lead of ECG_LEADS) {
      const before = leadValue(mixed, lead).subarray(0, Math.floor((startMs * RATE_HZ) / 1000));
      expect(Math.max(...Array.from(before, Math.abs)), lead).toBe(0);
    }
  });
});

/** Samples per second and length of the windows of the real-data gating tests. */
const REAL_RATE_HZ = 250;
const REAL_WINDOW_MS = 4000;

function realWindow(rhythm: PatientRhythm): Parameters<typeof renderAll>[0] {
  return {
    rhythm,
    t0Ms: 0,
    count: (REAL_WINDOW_MS * REAL_RATE_HZ) / 1000,
    sampleRateHz: REAL_RATE_HZ,
  };
}

/** The largest difference of any lead of the window with a pathology from the window without, in millivolts. */
function realDifference(
  rhythm: PatientRhythm,
  reference: ReturnType<typeof renderAll>,
  pathology: EcgPathology,
): number {
  const withPathology = renderAll({ ...realWindow(rhythm), pathology }, ACS_LAYER_TABLE);
  return Math.max(
    ...ECG_LEADS.map((lead) =>
      Math.max(
        ...leadValue(withPathology, lead).map((value, index) =>
          Math.abs(value - (leadValue(reference, lead).at(index) ?? 0)),
        ),
      ),
    ),
  );
}

describe("gating with the real preset data", () => {
  it.each([
    ["ventricular tachycardia", rhythmNamed("ventricular tachycardia")],
    ["bundle branch block", rhythmNamed("bundle branch block")],
    ["sinus with the morphology right-bundle-branch-block", sinusWith("right-bundle-branch-block")],
    ["paced", rhythmNamed("paced")],
    ["ventricular fibrillation", rhythmNamed("vf")],
    ["asystole", rhythmNamed("asystole")],
  ])("leaves %s bit for bit unchanged by every preset and stage", (_name, rhythm) => {
    const reference = renderAll(realWindow(rhythm), ACS_LAYER_TABLE);

    for (const { label, pathology } of PRESET_CASES) {
      expect(realDifference(rhythm, reference, pathology), label).toBe(0);
    }
  });

  it.each([
    ["atrial fibrillation", slowFibrillation()],
    ["atrial flutter 2:1", rhythmNamed("atrial flutter 2:1")],
    ["junctional", rhythmNamed("junctional")],
    ["first-degree block", rhythmNamed("first-degree block")],
  ])("shows every preset and stage in the conducted beats of %s", (_name, rhythm) => {
    const reference = renderAll(realWindow(rhythm), ACS_LAYER_TABLE);

    for (const { label, pathology } of PRESET_CASES) {
      expect(realDifference(rhythm, reference, pathology), label).toBeGreaterThan(0.02);
    }
  });
});
