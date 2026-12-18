import { describe, expect, it } from "vitest";

import { createPatientCatalogue } from "@openresus/physiology";
import type { CatalogueRhythm } from "@openresus/physiology";
import { createBeatSchedule, sampleCapnogram } from "@openresus/waveforms";

import {
  command,
  createRuntimeFixture,
  lastOf,
  setVitals,
  tickFor,
} from "./fixtures.test-support.js";
import { TICK_INTERVAL_MS } from "./patient-session-runtime.js";

import type { RuntimeFixture } from "./fixtures.test-support.js";

const CATALOGUE = createPatientCatalogue();
const SELECTABLE = CATALOGUE.rhythms.filter((rhythm) => rhythm.selectable);
const CONTINUOUS_GENERATORS: ReadonlySet<string> = new Set(["fibrillation", "asystole"]);
const WINDOW_MS = 60_000;
const LONGEST_GAP_MS = 10_000;

interface RateCase {
  readonly label: string;
  readonly rhythm: CatalogueRhythm;
  readonly rateBpm: number | undefined;
}

function rateCases(rhythm: CatalogueRhythm): readonly RateCase[] {
  if (rhythm.rateRange === null || rhythm.defaultRateBpm === null) {
    return [{ label: `${rhythm.id} without a rate`, rhythm, rateBpm: undefined }];
  }
  return [
    { label: `${rhythm.id} at its default rate`, rhythm, rateBpm: rhythm.defaultRateBpm },
    { label: `${rhythm.id} at its lowest rate`, rhythm, rateBpm: rhythm.rateRange.minBpm },
    { label: `${rhythm.id} at its highest rate`, rhythm, rateBpm: rhythm.rateRange.maxBpm },
  ];
}

function select(fixture: RuntimeFixture, rate: RateCase): void {
  const result = fixture.runtime.handleInstructorCommand(
    command({
      type: "setRhythm",
      rhythmId: rate.rhythm.id,
      ...(rate.rateBpm === undefined ? {} : { rateBpm: rate.rateBpm }),
    }),
  );
  expect(result, rate.label).toEqual({ ok: true });
  tickFor(fixture, TICK_INTERVAL_MS);
}

describe("the catalogue against the waveform engine", () => {
  it.each(SELECTABLE.flatMap(rateCases))(
    "builds a beat schedule for $label",
    ({ label, rhythm, rateBpm }) => {
      const fixture = createRuntimeFixture();
      select(fixture, { label, rhythm, rateBpm });
      const published = fixture.runtime.snapshot().rhythm;

      const schedule = createBeatSchedule(published);
      const events = schedule.beatsBetween(
        published.startedAtMs,
        published.startedAtMs + WINDOW_MS,
      );

      if (CONTINUOUS_GENERATORS.has(published.generator.id)) {
        expect(events).toEqual([]);
        return;
      }
      expect(events.length).toBeGreaterThan(0);
      const times = [published.startedAtMs, ...events.map((event) => event.at)];
      times.push(published.startedAtMs + WINDOW_MS);
      for (const [index, time] of times.entries()) {
        const previous = times[index - 1];
        if (previous !== undefined) {
          expect(
            time - previous,
            `${label} between ${String(previous)} and ${String(time)}`,
          ).toBeLessThan(LONGEST_GAP_MS);
        }
      }
    },
  );

  it("builds a schedule for every rhythm that a preset selects", () => {
    for (const preset of CATALOGUE.presets) {
      const fixture = createRuntimeFixture();
      expect(
        fixture.runtime.handleInstructorCommand(
          command({ type: "applyPreset", presetId: preset.id, transitionMs: 0 }),
        ),
        preset.id,
      ).toEqual({ ok: true });
      tickFor(fixture, TICK_INTERVAL_MS);

      const rhythm = fixture.runtime.snapshot().rhythm;

      expect(() => createBeatSchedule(rhythm), preset.id).not.toThrow();
    }
  });
});

describe("the respiration of the snapshot against the capnogram", () => {
  const SAMPLES = 400;

  function capnogramOf(fixture: RuntimeFixture, t0Ms: number): Float32Array {
    const { respiration, vitals } = fixture.runtime.snapshot();
    return sampleCapnogram({
      seed: respiration.seed,
      startedAtMs: respiration.startedAtMs,
      rr: vitals.rr,
      etco2: vitals.etco2,
      t0Ms,
      count: SAMPLES,
    });
  }

  it("gives a patient who breathes a capnogram that reaches the end-tidal CO2", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ rr: 12, etco2: 38 }));
    tickFor(fixture, TICK_INTERVAL_MS);

    const samples = capnogramOf(fixture, lastOf(fixture.published).sessionTimeMs);

    expect(Math.max(...samples)).toBeGreaterThan(30);
    expect(Math.min(...samples)).toBeGreaterThanOrEqual(0);
  });

  it("continues the same breaths in later snapshots, so the trace does not jump", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ rr: 12, etco2: 38 }));
    tickFor(fixture, TICK_INTERVAL_MS);
    const first = fixture.runtime.snapshot().respiration;
    const before = capnogramOf(fixture, 10_000);

    fixture.runtime.handleInstructorCommand(setVitals({ hr: 120 }));
    tickFor(fixture, 5000);

    expect(fixture.runtime.snapshot().respiration).toEqual(first);
    expect(capnogramOf(fixture, 10_000)).toEqual(before);
  });

  it("gives no breaths during apnoea", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ rr: 0, etco2: 38 }));
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(Math.max(...capnogramOf(fixture, 0))).toBe(0);
  });
});
