import { describe, expect, it } from "vitest";

import * as waveforms from "../index.js";
import { makeRhythm, rhythmOf } from "../schedule/fixtures.test-support.js";
import { WaveformError } from "../waveform-error.js";
import {
  ALL_FIXTURES,
  RATE_HZ,
  fixtureNamed,
  isAmplifierSample,
  maxDifference,
} from "./ecg-fixtures.test-support.js";
import { MAX_ECG_SAMPLES } from "./ecg-input.js";
import { ECG_LEADS, LIMB_LEADS } from "./ecg-lead.js";
import { sampleEcgLeads } from "./sample-ecg-leads.js";
import { sampleEcg } from "./sample-ecg.js";

import type { EcgSampleInput } from "./ecg-input.js";
import type { EcgLead } from "./ecg-lead.js";
import type { EcgLeadsSampleInput } from "./ecg-leads-input.js";
import type { EcgOverlays } from "./ecg-overlays.js";

const SINUS = rhythmOf(fixtureNamed("sinus"), 31);
const STEP_MS = 1000 / RATE_HZ;
const ALL_LEADS: readonly EcgLead[] = ECG_LEADS;

/** The overlay cases of the guard and one with everything. */
const OVERLAY_CASES: ReadonlyMap<string, EcgOverlays> = new Map<string, EcgOverlays>([
  [
    "noise",
    {
      cpr: { rateCpm: 110, quality: 0.8 },
      motion: { intensity: 0.5 },
      mains: { frequencyHz: 50, amplitudeMv: 0.1 },
    },
  ],
  [
    "pacing with capture",
    { pacing: { pulseTimesMs: [300, 900, 1500], currentMa: 80, captureThresholdMa: 70 } },
  ],
  ["one shock", { shocks: { shockTimesMs: [1000] } }],
  [
    "everything",
    {
      cpr: { rateCpm: 110, quality: 0.6 },
      motion: { intensity: 0.5 },
      mains: { frequencyHz: 60, amplitudeMv: 0.05 },
      shocks: { shockTimesMs: [1700] },
      pacing: { pulseTimesMs: [300, 900, 1500], currentMa: 70, captureThresholdMa: 60 },
    },
  ],
]);

function leadsOf(
  input: Omit<EcgLeadsSampleInput, "leads">,
  leads: readonly EcgLead[] = ALL_LEADS,
): ReadonlyMap<EcgLead, Float32Array> {
  const result = sampleEcgLeads({ ...input, leads: [...leads] });
  return new Map(
    result.leads.map((lead, index) => [lead, result.samples.at(index) ?? new Float32Array(0)]),
  );
}

function of(samples: ReadonlyMap<EcgLead, Float32Array>, lead: EcgLead): Float32Array {
  return samples.get(lead) ?? new Float32Array(0);
}

describe("identities through sampleEcgLeads", () => {
  function worstIdentityErrors(
    rhythmInput: Omit<EcgLeadsSampleInput, "leads">,
    overlays: EcgOverlays,
  ): readonly number[] {
    const samples = leadsOf(rhythmInput);
    const [i, ii, iii, avr, avl, avf] = LIMB_LEADS.map((lead) => Array.from(of(samples, lead)));
    const einthoven = (i ?? []).map((value, index) =>
      isAmplifierSample(overlays, index)
        ? 0
        : Math.abs(value + (iii?.at(index) ?? Number.NaN) - (ii?.at(index) ?? Number.NaN)),
    );
    const goldberger = (avr ?? []).map((value, index) =>
      isAmplifierSample(overlays, index)
        ? 0
        : Math.abs(value + (avl?.at(index) ?? Number.NaN) + (avf?.at(index) ?? Number.NaN)),
    );
    return [Math.max(...einthoven), Math.max(...goldberger)];
  }

  it.each(ALL_FIXTURES.map((fixture) => [fixture.name] as const))(
    "gives I + III = II and aVR + aVL + aVF = 0 within 1e-6 mV in every sample of %s",
    (name) => {
      const rhythm = rhythmOf(fixtureNamed(name), 41);

      const [einthoven, goldberger] = worstIdentityErrors({ rhythm, t0Ms: 1000, count: 2500 }, {});

      expect(einthoven).toBeLessThan(1e-6);
      expect(goldberger).toBeLessThan(1e-6);
    },
  );

  it.each([...OVERLAY_CASES])(
    "gives the identities with the overlay case %s in every sample the amplifier does not cover",
    (_name, overlays) => {
      const [einthoven, goldberger] = worstIdentityErrors(
        { rhythm: SINUS, t0Ms: 0, count: 500, overlays },
        overlays,
      );

      expect(einthoven).toBeLessThan(1e-6);
      expect(goldberger).toBeLessThan(1e-6);
    },
  );

  it("breaks the identities only under a pace marker or after a shock (the amplifier, not the heart)", () => {
    const overlays = OVERLAY_CASES.get("pacing with capture") ?? {};
    const samples = leadsOf({ rhythm: SINUS, t0Ms: 0, count: 500, overlays });
    const spike = Math.round(300 / STEP_MS) + 1;

    const at = (lead: EcgLead): number => of(samples, lead).at(spike) ?? Number.NaN;
    const residue = at("I") + at("III") - at("II");
    expect(isAmplifierSample(overlays, spike)).toBe(true);
    expect(residue).toBeCloseTo(2, 5);
  });
});

describe("sampleEcgLeads", () => {
  it("is exported from the package entry", () => {
    expect(waveforms.sampleEcgLeads).toBe(sampleEcgLeads);
    expect(waveforms.EcgLeadsSampleInputSchema).toBeDefined();
  });

  it("returns the leads in the order asked and one Float32Array of count samples for each", () => {
    const leads: readonly EcgLead[] = ["V4", "I", "aVF", "V1"];

    const result = sampleEcgLeads({ rhythm: SINUS, leads: [...leads], t0Ms: 500, count: 750 });

    expect(result.leads).toEqual(leads);
    expect(result.samples).toHaveLength(4);
    for (const samples of result.samples) {
      expect(samples).toBeInstanceOf(Float32Array);
      expect(samples).toHaveLength(750);
    }
  });

  it("gives each lead its own samples", () => {
    const samples = leadsOf({ rhythm: SINUS, t0Ms: 1000, count: 500 });

    for (const [first, second] of [
      ["I", "II"],
      ["V1", "V6"],
      ["aVR", "aVF"],
    ] as const) {
      expect(maxDifference(of(samples, first), of(samples, second))).toBeGreaterThan(0.1);
    }
  });

  it("accepts one lead and all twelve leads", () => {
    expect(
      sampleEcgLeads({ rhythm: SINUS, leads: ["II"], t0Ms: 0, count: 10 }).samples,
    ).toHaveLength(1);
    expect(
      sampleEcgLeads({ rhythm: SINUS, leads: [...ECG_LEADS], t0Ms: 0, count: 10 }).samples,
    ).toHaveLength(12);
  });

  it("uses 250 Hz unless the sample rate is given, from 25 to 2000 Hz", () => {
    const leads: EcgLead[] = ["II"];
    const base = { rhythm: SINUS, leads, t0Ms: 0 };

    expect(sampleEcgLeads({ ...base, count: 500 }).samples.at(0)).toEqual(
      sampleEcgLeads({ ...base, count: 500, sampleRateHz: 250 }).samples.at(0),
    );
    expect(sampleEcgLeads({ ...base, count: 25, sampleRateHz: 25 }).samples.at(0)).toHaveLength(25);
    expect(sampleEcgLeads({ ...base, count: 20, sampleRateHz: 2000 }).samples.at(0)).toHaveLength(
      20,
    );
  });

  it("returns empty arrays for a count of 0", () => {
    const result = sampleEcgLeads({ rhythm: SINUS, leads: ["I", "V3"], t0Ms: 5, count: 0 });

    expect(result.samples.map((samples) => samples.length)).toEqual([0, 0]);
  });

  it("draws nothing but baseline before a beat rhythm starts, in every lead", () => {
    const later = rhythmOf(fixtureNamed("sinus"), 31, 10_000);

    const samples = leadsOf({ rhythm: later, t0Ms: 0, count: 2000 });

    for (const lead of ECG_LEADS) {
      expect(Math.max(...of(samples, lead).map(Math.abs)), lead).toBeLessThan(0.05);
    }
  });
});

describe("invalid input", () => {
  const valid: EcgLeadsSampleInput = { rhythm: SINUS, leads: ["II"], t0Ms: 0, count: 10 };

  function problemOf(input: unknown): WaveformError {
    try {
      // The cast hands deliberately invalid input to the function that validates it.
      sampleEcgLeads(input as EcgLeadsSampleInput);
    } catch (error: unknown) {
      if (error instanceof WaveformError) {
        return error;
      }
      throw error;
    }
    throw new Error("sampleEcgLeads accepted the input");
  }

  it.each([
    ["no leads", { ...valid, leads: [] }],
    ["a lead twice", { ...valid, leads: ["II", "V1", "II"] }],
    ["a lead that does not exist", { ...valid, leads: ["II", "V9"] }],
    ["a missing leads field", { rhythm: SINUS, t0Ms: 0, count: 10 }],
    ["a single lead instead of a list", { ...valid, leads: "II" }],
    ["a previous rhythm", { ...valid, previousRhythm: SINUS }],
    ["the field lead of sampleEcg", { ...valid, lead: "II" }],
    ["a negative count", { ...valid, count: -1 }],
    ["a fractional count", { ...valid, count: 2.5 }],
    ["a count above the maximum", { ...valid, count: MAX_ECG_SAMPLES + 1 }],
    ["a sample rate that is too low", { ...valid, sampleRateHz: 24.9 }],
    ["a sample rate that is too high", { ...valid, sampleRateHz: 2000.1 }],
    ["a start that is not a number", { ...valid, t0Ms: Number.NaN }],
    ["a missing rhythm", { leads: ["II"], t0Ms: 0, count: 10 }],
    ["an unknown field", { ...valid, extra: 1 }],
    ["an overlay out of range", { ...valid, overlays: { cpr: { rateCpm: 5, quality: 2 } } }],
    ["a rhythm that violates the protocol", { ...valid, rhythm: { ...SINUS, seed: -1 } }],
  ])("rejects %s with INVALID_SAMPLE_INPUT", (_name, input) => {
    const error = problemOf(input);

    expect(error.code).toBe("INVALID_SAMPLE_INPUT");
    expect(error.message.length).toBeGreaterThan(0);
  });

  it("names the repeated leads in the message", () => {
    expect(problemOf({ ...valid, leads: ["V2", "V2"] }).message).toContain("leads");
  });

  it("rejects a window longer than the schedule can serve", () => {
    const error = problemOf({ ...valid, count: 950_000 });

    expect(error.code).toBe("INVALID_SAMPLE_INPUT");
    expect(error.message).toContain("too long");
  });

  it("passes on the errors of the schedule for a rhythm it cannot draw, also for no samples", () => {
    const broken = makeRhythm({ generatorId: "no-such-generator", params: {}, rateBpm: 60 });

    expect(() => sampleEcgLeads({ ...valid, rhythm: broken })).toThrow(WaveformError);
    expect(() => sampleEcgLeads({ ...valid, rhythm: broken, count: 0 })).toThrow(WaveformError);
  });
});

describe("sampleEcgLeads equals sampleEcg per lead", () => {
  const t0Ms = 1236;
  const count = 1500;

  it.each(ALL_FIXTURES.map((fixture) => [fixture.name] as const))(
    "gives the samples of sampleEcg for every lead of %s within 1e-6 mV",
    (name) => {
      const rhythm = rhythmOf(fixtureNamed(name), 43);

      const samples = leadsOf({ rhythm, t0Ms, count });

      for (const lead of ECG_LEADS) {
        expect(
          maxDifference(of(samples, lead), sampleEcg({ rhythm, lead, t0Ms, count })),
          lead,
        ).toBeLessThan(1e-6);
      }
    },
  );

  it.each([...OVERLAY_CASES])(
    "gives the samples of sampleEcg for every lead with the overlay case %s",
    (_name, overlays) => {
      const samples = leadsOf({ rhythm: SINUS, t0Ms, count, overlays });

      for (const lead of ECG_LEADS) {
        expect(
          maxDifference(
            of(samples, lead),
            sampleEcg({ rhythm: SINUS, lead, t0Ms, count, overlays }),
          ),
          lead,
        ).toBeLessThan(1e-6);
      }
    },
  );

  it("gives the same samples for a window asked in two parts, within 1e-6 mV", () => {
    const overlays = OVERLAY_CASES.get("everything") ?? {};
    for (const name of ["sinus", "atrial fibrillation", "vf", "polymorphic vt"]) {
      const rhythm = rhythmOf(fixtureNamed(name), 44);
      const leads: readonly EcgLead[] = ["II", "V2", "aVF"];
      const whole = leadsOf({ rhythm, t0Ms, count, overlays }, leads);
      const cut = 640;
      const first = leadsOf({ rhythm, t0Ms, count: cut, overlays }, leads);
      const second = leadsOf(
        { rhythm, t0Ms: t0Ms + cut * STEP_MS, count: count - cut, overlays },
        leads,
      );

      for (const lead of leads) {
        const parts = [...of(first, lead), ...of(second, lead)];
        expect(maxDifference(of(whole, lead), parts), `${name} ${lead}`).toBeLessThan(1e-6);
      }
    }
  });

  it("does not depend on the other leads asked for", () => {
    const alone = leadsOf({ rhythm: SINUS, t0Ms, count }, ["V3"]);
    const together = leadsOf({ rhythm: SINUS, t0Ms, count }, ["aVL", "V3", "II"]);

    expect(of(alone, "V3")).toEqual(of(together, "V3"));
  });

  it("keeps sampleEcg working with a previous rhythm on the shared renderer", () => {
    const previous = rhythmOf(fixtureNamed("svt"), 7, 0);
    const current = rhythmOf(fixtureNamed("sinus"), 8, 4000);
    const changing = sampleEcg({
      rhythm: current,
      previousRhythm: previous,
      lead: "II",
      t0Ms: 3500,
      count: 750,
    });
    const settled = sampleEcg({ rhythm: current, lead: "II", t0Ms: 3500, count: 750 });

    expect(changing).toHaveLength(750);
    expect(maxDifference(changing, settled)).toBeGreaterThan(0.1);
  });
});

describe("pathology input", () => {
  const validPathology = {
    preset: "stemiProximalLad",
    stMm: 4.5,
    stage: "acute",
    sinceMs: 1000,
    previous: { preset: "none", stMm: null, stage: null },
  };
  const leadsInput: EcgLeadsSampleInput = {
    rhythm: SINUS,
    leads: ["II", "V3"],
    t0Ms: 0,
    count: 50,
  };

  /** The queries with a pathology that may be invalid; the casts hand it to the functions that validate it. */
  function leadsQuery(pathology: unknown): EcgLeadsSampleInput {
    const query: unknown = { ...leadsInput, pathology };
    return query as EcgLeadsSampleInput;
  }

  function singleQuery(pathology: unknown): EcgSampleInput {
    const query: unknown = { rhythm: SINUS, lead: "V3", t0Ms: 0, count: 50, pathology };
    return query as EcgSampleInput;
  }

  function errorOf(run: () => unknown): WaveformError {
    try {
      run();
    } catch (error: unknown) {
      // The test wants the refusal: a WaveformError is returned for the assertions, anything else is a bug and is rethrown.
      if (error instanceof WaveformError) {
        return error;
      }
      throw error;
    }
    throw new Error("The function accepted the input");
  }

  it("accepts a valid pathology in both functions and draws the same samples as without one before its change time (sinceMs 1000)", () => {
    expect(sampleEcgLeads(leadsQuery(validPathology))).toEqual(sampleEcgLeads(leadsInput));
    expect(sampleEcg(singleQuery(validPathology))).toEqual(
      sampleEcg({ rhythm: SINUS, lead: "V3", t0Ms: 0, count: 50 }),
    );
  });

  it.each([
    ["an unknown preset", { ...validPathology, preset: "stemiNowhere" }],
    ["an ST value below the range of the preset", { ...validPathology, stMm: 0.4 }],
    ["an ST value above the range of the preset", { ...validPathology, stMm: 10.5 }],
    ["an ST value off the step grid", { ...validPathology, stMm: 4.6 }],
    ["a STEMI preset without a stage", { ...validPathology, stage: null }],
    ["an unknown stage", { ...validPathology, stage: "subacute" }],
    ["a stage for a preset without stages", { ...validPathology, preset: "deWinter", stMm: 2 }],
    [
      "an ST value for a preset without one",
      { ...validPathology, preset: "wellensA", stage: null },
    ],
    ["a negative change time", { ...validPathology, sinceMs: -1 }],
    ["a change time that is not a number", { ...validPathology, sinceMs: Number.NaN }],
    ["a missing change time", { ...validPathology, sinceMs: undefined }],
    [
      "a previous value that is invalid",
      { ...validPathology, previous: { preset: "none", stMm: 3, stage: null } },
    ],
    ["a missing previous value", { ...validPathology, previous: undefined }],
    ["an unknown field", { ...validPathology, extra: 1 }],
    ["null instead of a pathology", null],
    ["a string instead of a pathology", "stemiProximalLad"],
  ])(
    "rejects %s with INVALID_SAMPLE_INPUT in sampleEcgLeads and in sampleEcg",
    (_name, pathology) => {
      const leadsError = errorOf(() => sampleEcgLeads(leadsQuery(pathology)));
      const singleError = errorOf(() => sampleEcg(singleQuery(pathology)));

      expect(leadsError.code).toBe("INVALID_SAMPLE_INPUT");
      expect(singleError.code).toBe("INVALID_SAMPLE_INPUT");
      expect(leadsError.message).toContain("pathology");
      expect(singleError.message.length).toBeGreaterThan(0);
    },
  );
});
