import { describe, expect, it } from "vitest";

import { STEMI_PRESETS } from "@openresus/protocol";
import type { EcgPathology, EcgPathologyPresetId, EcgPathologyStage } from "@openresus/protocol";

import { createBeatSchedule } from "../../schedule/create-beat-schedule.js";
import { ECG_LEADS } from "../ecg-lead.js";
import { parseEcgLeadsInput } from "../ecg-leads-input.js";
import { renderLeads } from "../ecg-render.js";
import { leadRecord, REFERENCE_QT_MS, sinusRhythm } from "../measure/beat-fixtures.test-support.js";
import { contextOf } from "./preset-context.test-support.js";
import { readingOfBeat } from "./preset-readings.test-support.js";
import { stageRules } from "./stage-rules.test-support.js";

import type { MeasuredBeat } from "../measure/beat-fixtures.test-support.js";
import type { PresetContext } from "./preset-context.test-support.js";
import type { Rule } from "./rule.test-support.js";

/**
 * The Q/R rules (AM-01 to AM-03) at other sample rates and with shifted sample windows: a numeric rule of
 * the Q/R data may not hold only because a sample happens to fall on a peak. The beat is drawn at
 * 500 Hz and 1 kHz, with the window start moved by fractions of a sample, and read with the same
 * measures and rules as the 500 Hz fixture of the preset tests.
 */

const QRS_MS = 90;
const LEAD_IN_MS = 300;
const LEAD_OUT_MS = 800;
const STAGES: readonly EcgPathologyStage[] = ["evolved", "old"];

/** The sampling: the sample rate and the shift of the window start from the fixture's, in milliseconds. */
interface Sampling {
  readonly rateHz: number;
  readonly shiftMs: number;
}

const SAMPLINGS: readonly Sampling[] = [
  { rateHz: 500, shiftMs: 0 },
  { rateHz: 500, shiftMs: 0.5 },
  { rateHz: 500, shiftMs: 1 },
  { rateHz: 500, shiftMs: 1.5 },
  { rateHz: 1000, shiftMs: 0 },
  { rateHz: 1000, shiftMs: 0.25 },
  { rateHz: 1000, shiftMs: 0.5 },
  { rateHz: 1000, shiftMs: 1.3 },
];

function beatAt(pathology: EcgPathology | undefined, sampling: Sampling): MeasuredBeat {
  const rhythm = sinusRhythm({ morphology: "normal", qrsMs: QRS_MS });
  const event = createBeatSchedule(rhythm)
    .beatsBetween(0, 6000)
    .filter((candidate) => candidate.qrsMs > 0)
    .at(3);
  if (event === undefined) {
    throw new Error("The rhythm has no beat to measure");
  }
  const startMs = event.at - LEAD_IN_MS + sampling.shiftMs;
  const window = parseEcgLeadsInput({
    rhythm,
    leads: [...ECG_LEADS],
    t0Ms: startMs,
    count: ((LEAD_IN_MS + LEAD_OUT_MS) * sampling.rateHz) / 1000,
    sampleRateHz: sampling.rateHz,
    ...(pathology === undefined ? {} : { pathology }),
  });
  const rendered = renderLeads(window, ECG_LEADS).map((samples) => Float32Array.from(samples));
  return {
    rhythm,
    leads: leadRecord((lead) => ({
      samples: rendered.at(ECG_LEADS.indexOf(lead)) ?? new Float32Array(0),
      startMs,
      sampleRateHz: sampling.rateHz,
    })),
    beat: { onsetMs: event.at, qrsMs: event.qrsMs },
    tEndMs: event.at + REFERENCE_QT_MS,
  };
}

/** The context of a preset in a stage with the beat drawn at another sampling. */
function contextAt(
  id: EcgPathologyPresetId,
  stage: EcgPathologyStage,
  sampling: Sampling,
): PresetContext {
  const context = contextOf(id, { stage });
  return {
    ...context,
    reading: readingOfBeat(beatAt(context.pathology, sampling)),
    normal: readingOfBeat(beatAt(undefined, sampling)),
  };
}

/**
 * The rules of Q and R: the Q rule, the W rule, the rules of the Q/R data and the posterior
 * override (the ST and T rules are read at 500 Hz only).
 */
function qrRules(id: EcgPathologyPresetId, stage: EcgPathologyStage): readonly Rule[] {
  return stageRules(id, stage).filter(
    ({ name }) =>
      !name.startsWith("ST ") && !name.startsWith("T wave") && !name.startsWith("no lead pair"),
  );
}

describe("AM-01 AM-02 AM-03 sampling", () => {
  for (const id of STEMI_PRESETS) {
    for (const stage of STAGES) {
      it(`${id} ${stage}: the rules of Q and R hold at 500 Hz and 1 kHz and with shifted windows`, () => {
        for (const sampling of SAMPLINGS) {
          const context = contextAt(id, stage, sampling);
          for (const rule of qrRules(id, stage)) {
            const verdict = rule.check(context);

            expect(
              verdict.ok,
              `${rule.name} at ${String(sampling.rateHz)} Hz, shift ${String(sampling.shiftMs)} ms: ${verdict.detail}`,
            ).toBe(true);
          }
        }
      });
    }
  }
});
