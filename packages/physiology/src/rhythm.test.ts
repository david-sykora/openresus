import { describe, expect, it } from "vitest";

import { GeneratorIdSchema, ShockAdvisoryDescriptorSchema } from "@openresus/protocol";

import { toSessionTime } from "./context.js";
import {
  asystoleDefinition,
  deepFreeze,
  fibrillationDefinition,
  noRateDefinition,
  sinusDefinition,
} from "./fixtures.test-support.js";
import {
  createRhythm,
  PR_SHORTENING_FROM_BPM,
  rhythmVitals,
  SHORTEST_PR_AT_BPM,
  SHORTEST_PR_MS,
  sinusPrMs,
} from "./rhythm.js";

import type { RhythmDefinition } from "./catalogue.js";

const STARTED_AT = toSessionTime(12_000);

describe("createRhythm", () => {
  it("copies the catalogue entry and uses its default rate and amplitude", () => {
    const definition = sinusDefinition();

    expect(createRhythm(definition, {}, 99, STARTED_AT)).toEqual({
      id: definition.id,
      category: "perfusing",
      generator: definition.generator,
      rateBpm: 80,
      amplitudeMv: 1,
      seed: 99,
      startedAtMs: 12_000,
      shockAdvisory: definition.shockAdvisory,
    });
  });

  it("lets the options replace the rate and the amplitude", () => {
    const rhythm = createRhythm(sinusDefinition(), { rateBpm: 130, amplitudeMv: 2 }, 1, STARTED_AT);

    expect(rhythm.rateBpm).toBe(130);
    expect(rhythm.amplitudeMv).toBe(2);
  });

  it("treats a rate and an amplitude of 0 as given, not as absent", () => {
    const rhythm = createRhythm(sinusDefinition(), { rateBpm: 0, amplitudeMv: 0 }, 1, STARTED_AT);

    expect(rhythm.rateBpm).toBe(0);
    expect(rhythm.amplitudeMv).toBe(0);
  });

  it("keeps a missing rate as null", () => {
    expect(createRhythm(asystoleDefinition(), {}, 1, STARTED_AT).rateBpm).toBeNull();
  });
});

describe("PR interval of a fast sinus rhythm", () => {
  function sinusGenerator(prMs: number): RhythmDefinition {
    return {
      ...sinusDefinition(),
      generator: {
        id: GeneratorIdSchema.parse("sinus"),
        params: { prMs, qrsMs: 90, rateVariability: 0.02, morphology: "normal" },
      },
    };
  }

  it("keeps 160 ms up to 120/min and shortens it to 80 ms at 180/min", () => {
    expect([PR_SHORTENING_FROM_BPM, SHORTEST_PR_AT_BPM, SHORTEST_PR_MS]).toEqual([120, 180, 80]);
    expect(
      [80, 120, 121, 135, 150, 165, 180, 200].map((rateBpm) => sinusPrMs(160, rateBpm)),
    ).toEqual([160, 160, 159, 140, 120, 100, 80, 80]);
  });

  it("leaves a PR interval at or below the shortest one alone", () => {
    expect(sinusPrMs(80, 180)).toBe(80);
    expect(sinusPrMs(70, 150)).toBe(70);
  });

  it("gives a sinus generator the PR interval of the rate and copies the rest", () => {
    const rhythm = createRhythm(sinusGenerator(160), { rateBpm: 150 }, 1, STARTED_AT);

    expect(rhythm.generator.params).toEqual({
      prMs: 120,
      qrsMs: 90,
      rateVariability: 0.02,
      morphology: "normal",
    });
    expect(createRhythm(sinusGenerator(160), { rateBpm: 100 }, 1, STARTED_AT).generator).toEqual(
      sinusGenerator(160).generator,
    );
  });

  it("leaves the generator of another rhythm as the catalogue has it", () => {
    const definition: RhythmDefinition = {
      ...sinusDefinition(),
      generator: {
        id: GeneratorIdSchema.parse("av-block-1"),
        params: { prMs: 240, qrsMs: 90, rateVariability: 0.02 },
      },
    };

    expect(createRhythm(definition, { rateBpm: 170 }, 1, STARTED_AT).generator).toEqual(
      definition.generator,
    );
  });
});

describe("createRhythm shock advisory descriptor", () => {
  it("keeps the catalogue descriptor at the default rate and amplitude", () => {
    const definition = sinusDefinition();

    expect(createRhythm(definition, {}, 1, STARTED_AT).shockAdvisory).toEqual(
      definition.shockAdvisory,
    );
    expect(
      createRhythm(definition, { rateBpm: 80, amplitudeMv: 1 }, 1, STARTED_AT).shockAdvisory,
    ).toEqual(definition.shockAdvisory);
  });

  it("uses the commanded rate as the descriptor rate, also 0 and 300", () => {
    for (const rateBpm of [0, 150, 300]) {
      const rhythm = createRhythm(sinusDefinition(), { rateBpm }, 1, STARTED_AT);

      expect(rhythm.shockAdvisory.rateBpm).toBe(rateBpm);
      expect(rhythm.shockAdvisory.qrsMs).toBe(90);
      expect(rhythm.shockAdvisory.pulseless).toBe(false);
    }
  });

  it("keeps the catalogue rate for a rhythm without a rate", () => {
    const rhythm = createRhythm(noRateDefinition(), {}, 1, STARTED_AT);

    expect(rhythm.rateBpm).toBeNull();
    expect(rhythm.shockAdvisory.rateBpm).toBe(80);
  });

  it("scales the peak-to-peak amplitude with the commanded amplitude", () => {
    const doubled = createRhythm(sinusDefinition(), { amplitudeMv: 2 }, 1, STARTED_AT);
    const flat = createRhythm(sinusDefinition(), { amplitudeMv: 0 }, 1, STARTED_AT);

    expect(doubled.shockAdvisory.peakToPeakMv).toBeCloseTo(2.4);
    expect(flat.shockAdvisory.peakToPeakMv).toBe(0);
  });

  it("gives a fine fibrillation a low peak-to-peak amplitude", () => {
    const rhythm = createRhythm(fibrillationDefinition(), { amplitudeMv: 0.1 }, 1, STARTED_AT);

    expect(rhythm.shockAdvisory.peakToPeakMv).toBeCloseTo(0.1);
    expect(rhythm.shockAdvisory.pulseless).toBe(true);
  });

  it("never exceeds the largest amplitude of the protocol", () => {
    const rhythm = createRhythm(sinusDefinition(), { amplitudeMv: 30 }, 1, STARTED_AT);

    expect(rhythm.shockAdvisory.peakToPeakMv).toBe(30);
    expect(ShockAdvisoryDescriptorSchema.safeParse(rhythm.shockAdvisory).success).toBe(true);
  });

  it("keeps the catalogue amplitude when the default amplitude is 0", () => {
    const rhythm = createRhythm(asystoleDefinition(), { amplitudeMv: 5 }, 1, STARTED_AT);

    expect(rhythm.shockAdvisory.peakToPeakMv).toBe(0);
  });

  it("does not change the catalogue entry", () => {
    const definition = deepFreeze(sinusDefinition());

    expect(() =>
      createRhythm(definition, { rateBpm: 150, amplitudeMv: 2 }, 1, STARTED_AT),
    ).not.toThrow();
  });
});

describe("rhythmVitals", () => {
  it("sets the heart rate of a perfusing rhythm to its rate", () => {
    const definition = sinusDefinition();
    const rhythm = createRhythm(definition, { rateBpm: 130 }, 1, STARTED_AT);

    expect(rhythmVitals(definition, rhythm)).toEqual({ ...definition.defaultVitals, hr: 130 });
  });

  it("sets the heart rate of a perfusing rhythm without a rate to 0", () => {
    const definition = noRateDefinition();

    expect(rhythmVitals(definition, createRhythm(definition, {}, 1, STARTED_AT)).hr).toBe(0);
  });

  it("sets the heart rate of a non-perfusing rhythm to 0 when the defaults give none", () => {
    const definition = fibrillationDefinition();
    const rhythm = createRhythm(definition, {}, 1, STARTED_AT);

    expect(rhythmVitals(definition, rhythm).hr).toBe(0);
    expect(rhythmVitals(definition, rhythm).systolic).toBe(0);
  });

  it("takes the heart rate of a non-perfusing rhythm from the defaults when they give one", () => {
    const definition = asystoleDefinition();

    expect(rhythmVitals(definition, createRhythm(definition, {}, 1, STARTED_AT)).hr).toBe(12);
  });
});
