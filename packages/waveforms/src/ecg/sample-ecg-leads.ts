import { parseEcgLeadsInput } from "./ecg-leads-input.js";
import { renderLeads } from "./ecg-render.js";

import type { EcgLead } from "./ecg-lead.js";
import type { EcgLeadsSampleInput } from "./ecg-leads-input.js";

/** The result of {@link sampleEcgLeads}: the leads that were asked for and one array of samples per lead. */
export interface EcgLeadSamples {
  /** The leads, in the order of the query. */
  readonly leads: readonly EcgLead[];
  /** Voltages in millivolts per lead, in the order of `leads`; all arrays have `count` samples. */
  readonly samples: readonly Float32Array[];
}

/**
 * Samples the ECG of a rhythm in several leads at once: voltages in millivolts for the window
 * `[t0Ms, t0Ms + count / sampleRateHz)`, 250 samples per second unless the input says otherwise.
 *
 * Every pulse shape and every continuous component (the fibrillatory waves of atrial
 * fibrillation included) is worked out once per call as a heart vector and projected on the
 * requested leads, so the leads of a record are simultaneous by construction and a 12-lead
 * record costs little more than one lead. Each lead equals what {@link sampleEcg} gives for it
 * (without `previousRhythm`) within 1e-6 mV, and the result is a closed form of session time:
 * a window asked in two parts gives the same samples. `pathology` adds the ACS layers as
 * {@link sampleEcg} does: the limb leads keep the identities of the heart vector and the chest
 * corrections reach V1 to V6 only.
 *
 * @param input - Rhythm, leads, window and overlays.
 * @returns The leads and their samples.
 * @throws {WaveformError} `INVALID_SAMPLE_INPUT` for invalid input (also an empty or repeating
 *   `leads` or a `previousRhythm`), and the errors of `createBeatSchedule` for a rhythm that
 *   cannot be scheduled.
 */
export function sampleEcgLeads(input: EcgLeadsSampleInput): EcgLeadSamples {
  const parsed = parseEcgLeadsInput(input);
  return {
    leads: parsed.leads,
    samples: renderLeads(parsed, parsed.leads).map((samples) => Float32Array.from(samples)),
  };
}
