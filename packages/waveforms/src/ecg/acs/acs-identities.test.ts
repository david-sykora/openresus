import { describe, expect, it } from "vitest";

import { NO_ECG_PATHOLOGY } from "@openresus/protocol";

import { rhythmOf } from "../../schedule/fixtures.test-support.js";
import {
  ALL_FIXTURES,
  RATE_HZ,
  isAmplifierSample,
  maxDifference,
  fixtureNamed,
} from "../ecg-fixtures.test-support.js";
import { parseEcgInput } from "../ecg-input.js";
import { ECG_LEADS, LIMB_LEADS } from "../ecg-lead.js";
import { renderLeads } from "../ecg-render.js";
import { ZERO_VECTOR } from "../heart-vector.js";
import { leadRecord, leadValue } from "../measure/beat-fixtures.test-support.js";
import { sampleEcgLeads } from "../sample-ecg-leads.js";
import { sampleEcg } from "../sample-ecg.js";
import {
  FULL_LAYERS,
  OTHER_LAYERS,
  OTHER_PRESET,
  TEST_CHEST_MM,
  TEST_PRESET,
  PRESET_CASES,
  identityResidue,
  pathologyOf,
  renderAll,
  tableOf,
} from "./layer-fixtures.test-support.js";
import { ACS_LAYER_TABLE } from "./layer-table.js";

import type { EcgLead } from "../ecg-lead.js";
import type { EcgOverlays } from "../ecg-overlays.js";
import type { LayerSet, LayerTable } from "./layer-data.js";

const TABLE: LayerTable = tableOf({
  [TEST_PRESET]: { stages: { acute: FULL_LAYERS } },
  [OTHER_PRESET]: { stages: { acute: OTHER_LAYERS } },
});

const PATHOLOGY = pathologyOf(TEST_PRESET, 4.5, "acute");

const COUNT = 1000;

const OVERLAY_CASES: ReadonlyMap<string, EcgOverlays> = new Map<string, EcgOverlays>([
  ["no overlay", {}],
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
  ["one shock", { shocks: { shockTimesMs: [1700] } }],
  [
    "everything",
    {
      cpr: { rateCpm: 110, quality: 0.6 },
      motion: { intensity: 0.5 },
      mains: { frequencyHz: 60, amplitudeMv: 0.05 },
      shocks: { shockTimesMs: [3100] },
      pacing: { pulseTimesMs: [300, 900, 1500], currentMa: 70, captureThresholdMa: 60 },
    },
  ],
]);

const FIXTURE_NAMES: readonly string[] = ALL_FIXTURES.map((fixture) => fixture.name);

function samplesOf(
  name: string,
  overlays: EcgOverlays,
  pathology?: Parameters<typeof sampleEcgLeads>[0]["pathology"],
): readonly (readonly number[])[] {
  return sampleEcgLeads({
    rhythm: rhythmOf(fixtureNamed(name)),
    leads: [...ECG_LEADS],
    t0Ms: 0,
    count: COUNT,
    sampleRateHz: RATE_HZ,
    overlays,
    ...(pathology === undefined ? {} : { pathology }),
  }).samples.map((samples) => Array.from(samples));
}

describe("no pathology", () => {
  it.each(FIXTURE_NAMES)(
    "gives bit-identical samples in every lead of %s and every overlay case with the pathology absent or none",
    (name) => {
      for (const [caseName, overlays] of OVERLAY_CASES) {
        const reference = samplesOf(name, overlays);

        expect(samplesOf(name, overlays, NO_ECG_PATHOLOGY), `${caseName} none`).toEqual(reference);
        expect(
          samplesOf(name, overlays, { ...NO_ECG_PATHOLOGY, sinceMs: 1500 }),
          `${caseName} none since 1500`,
        ).toEqual(reference);
      }
    },
  );

  it("gives bit-identical samples through sampleEcg, with a previous rhythm and the pathology none", () => {
    const rhythm = rhythmOf(fixtureNamed("sinus"));
    const previousRhythm = rhythmOf(fixtureNamed("atrial fibrillation"));
    const input = {
      rhythm: { ...rhythm, startedAtMs: 500 },
      previousRhythm,
      lead: "V2",
      t0Ms: 0,
      count: COUNT,
      sampleRateHz: RATE_HZ,
    } as const;

    const reference = Array.from(sampleEcg(input));

    expect(Array.from(sampleEcg({ ...input, pathology: NO_ECG_PATHOLOGY }))).toEqual(reference);
  });

  it.each(FIXTURE_NAMES)(
    "gives bit-identical samples in %s when the pathology is none and the table holds layers",
    (name) => {
      const window = {
        rhythm: rhythmOf(fixtureNamed(name)),
        t0Ms: 0,
        count: COUNT,
        sampleRateHz: RATE_HZ,
      };
      const reference = renderAll(window, TABLE);
      const none = renderAll(
        { ...window, pathology: { ...NO_ECG_PATHOLOGY, sinceMs: 1500 } },
        TABLE,
      );

      for (const lead of ECG_LEADS) {
        expect(Array.from(leadValue(none, lead)), lead).toEqual(
          Array.from(leadValue(reference, lead)),
        );
      }
    },
  );

  it("has a test layer set that does change the samples (the identity is not trivial)", () => {
    const window = {
      rhythm: rhythmOf(fixtureNamed("sinus")),
      t0Ms: 0,
      count: COUNT,
      sampleRateHz: RATE_HZ,
    };
    const reference = renderAll(window, TABLE);
    const changed = renderAll({ ...window, pathology: PATHOLOGY }, TABLE);

    expect(maxDifference(changed.V3, reference.V3)).toBeGreaterThan(0.2);
    expect(maxDifference(changed.II, reference.II)).toBeGreaterThan(0.05);
  });
});

describe("identities with a test layer set", () => {
  it.each(FIXTURE_NAMES)(
    "keeps I + III = II and aVR + aVL + aVF = 0 within 1e-6 mV in every sample of %s except the amplifier samples",
    (name) => {
      for (const [caseName, overlays] of OVERLAY_CASES) {
        const leads = renderAll(
          {
            rhythm: rhythmOf(fixtureNamed(name)),
            t0Ms: 0,
            count: COUNT,
            sampleRateHz: RATE_HZ,
            overlays,
            pathology: PATHOLOGY,
          },
          TABLE,
        );
        const worst = identityResidue(leads, (index) => isAmplifierSample(overlays, index));

        expect(worst, `${name} ${caseName}`).toBeLessThan(1e-6);
      }
    },
  );

  it("keeps the identities through a rhythm change that cross-fades, in single-lead queries with the chest corrections blended", () => {
    const input = {
      rhythm: { ...rhythmOf(fixtureNamed("sinus")), startedAtMs: 1200 },
      previousRhythm: rhythmOf(fixtureNamed("junctional")),
      t0Ms: 0,
      count: COUNT,
      sampleRateHz: RATE_HZ,
      pathology: PATHOLOGY,
    } as const;
    const lead = (name: EcgLead): Float64Array =>
      renderLeads(parseEcgInput({ ...input, lead: name }), [name], TABLE).at(0) ??
      new Float64Array(0);

    const singles = leadRecord((name) => lead(name));
    const worst = identityResidue(singles);

    expect(worst).toBeLessThan(1e-6);
    expect(
      maxDifference(
        lead("V3"),
        renderLeads(
          parseEcgInput({ ...input, pathology: undefined, lead: "V3" }),
          ["V3"],
          TABLE,
        ).at(0) ?? [],
      ),
    ).toBeGreaterThan(0.1);
  });

  it("leaves the limb leads bit for bit when a layer set with chest corrections only crosses a rhythm change", () => {
    const chestOnly: LayerSet = {
      stFactor: 1,
      st: { vectorMm: ZERO_VECTOR, chestCorrectionMm: TEST_CHEST_MM, shape: "convex" },
    };
    const table = tableOf({ [TEST_PRESET]: { stages: { acute: chestOnly } } });
    const base = {
      rhythm: { ...rhythmOf(fixtureNamed("sinus")), startedAtMs: 1200 },
      previousRhythm: rhythmOf(fixtureNamed("junctional")),
      t0Ms: 0,
      count: COUNT,
      sampleRateHz: RATE_HZ,
    } as const;
    const render = (lead: EcgLead, withPathology: boolean): readonly number[] =>
      Array.from(
        renderLeads(
          parseEcgInput({ ...base, lead, ...(withPathology ? { pathology: PATHOLOGY } : {}) }),
          [lead],
          table,
        ).at(0) ?? [],
      );

    for (const lead of LIMB_LEADS) {
      expect(render(lead, true), lead).toEqual(render(lead, false));
    }
    expect(render("V2", true)).not.toEqual(render("V2", false));
  });

  it.each([
    "sinus",
    "junctional",
    "atrial fibrillation",
    "atrial flutter 2:1",
    "svt",
    "bundle branch block",
  ])(
    "gives the same samples for a window asked in two parts as for the whole window, %s",
    (name) => {
      const window = {
        rhythm: rhythmOf(fixtureNamed(name)),
        sampleRateHz: RATE_HZ,
        pathology: PATHOLOGY,
      };
      const whole = renderAll({ ...window, t0Ms: 400, count: 800 }, TABLE);
      const first = renderAll({ ...window, t0Ms: 400, count: 300 }, TABLE);
      const second = renderAll(
        { ...window, t0Ms: 400 + (300 * 1000) / RATE_HZ, count: 500 },
        TABLE,
      );

      for (const lead of ECG_LEADS) {
        const joined = [...leadValue(first, lead), ...leadValue(second, lead)];
        expect(maxDifference(joined, leadValue(whole, lead)), `${name} ${lead}`).toBeLessThan(1e-9);
      }
    },
  );

  it.each(["sinus", "junctional", "atrial flutter 2:1", "atrial fibrillation"])(
    "gives for sampleEcgLeads and for one lead at a time the same samples within 1e-6 mV, %s",
    (name) => {
      const window = {
        rhythm: rhythmOf(fixtureNamed(name)),
        t0Ms: 250,
        count: 700,
        sampleRateHz: RATE_HZ,
        pathology: PATHOLOGY,
      };
      const all = renderAll(window, TABLE);
      const parsed = parseEcgInput({ ...window, lead: "II" });

      for (const lead of ECG_LEADS) {
        const single = renderLeads(parsed, [lead], TABLE).at(0) ?? new Float64Array(0);
        expect(maxDifference(single, leadValue(all, lead)), `${name} ${lead}`).toBeLessThan(1e-6);
      }
    },
  );
});

/** The overlay cases of the real-data identities: none, and everything at once. */
const REAL_DATA_OVERLAYS: readonly (readonly [string, EcgOverlays])[] = [
  ["no overlay", OVERLAY_CASES.get("no overlay") ?? {}],
  ["everything", OVERLAY_CASES.get("everything") ?? {}],
];

describe("identities with the real preset data", () => {
  it.each(["sinus", "junctional", "atrial fibrillation", "atrial flutter 2:1"])(
    "keeps I + III = II and aVR + aVL + aVF = 0 within 1e-6 mV in every sample of %s for every preset and stage, except the amplifier samples",
    (name) => {
      for (const { label, pathology } of PRESET_CASES) {
        for (const [caseName, overlays] of REAL_DATA_OVERLAYS) {
          const leads = renderAll(
            {
              rhythm: rhythmOf(fixtureNamed(name)),
              t0Ms: 0,
              count: COUNT,
              sampleRateHz: RATE_HZ,
              overlays,
              pathology,
            },
            ACS_LAYER_TABLE,
          );
          const worst = identityResidue(leads, (index) => isAmplifierSample(overlays, index));

          expect(worst, `${name} ${label} ${caseName}`).toBeLessThan(1e-6);
        }
      }
    },
  );

  it("keeps the identities through a rhythm change with the pathology of every STEMI stage", () => {
    for (const { label, pathology } of PRESET_CASES.filter(
      ({ pathology: p }) => p.stage !== null,
    )) {
      const input = {
        rhythm: { ...rhythmOf(fixtureNamed("sinus")), startedAtMs: 1200 },
        previousRhythm: rhythmOf(fixtureNamed("junctional")),
        t0Ms: 0,
        count: COUNT,
        sampleRateHz: RATE_HZ,
        pathology,
      } as const;
      const lead = (name: EcgLead): Float64Array =>
        renderLeads(parseEcgInput({ ...input, lead: name }), [name]).at(0) ?? new Float64Array(0);

      expect(identityResidue(leadRecord((name) => lead(name))), label).toBeLessThan(1e-6);
    }
  });

  it("changes the samples of the real data with a preset, and gives bit-identical samples with none", () => {
    const window = {
      rhythm: rhythmOf(fixtureNamed("sinus")),
      t0Ms: 0,
      count: COUNT,
      sampleRateHz: RATE_HZ,
    };
    const reference = renderAll(window, ACS_LAYER_TABLE);
    const none = renderAll({ ...window, pathology: NO_ECG_PATHOLOGY }, ACS_LAYER_TABLE);
    const changed = renderAll({ ...window, pathology: PATHOLOGY }, ACS_LAYER_TABLE);

    for (const lead of ECG_LEADS) {
      expect(Array.from(leadValue(none, lead)), lead).toEqual(
        Array.from(leadValue(reference, lead)),
      );
    }
    expect(maxDifference(changed.V3, reference.V3)).toBeGreaterThan(0.2);
  });
});
