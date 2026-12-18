import { z } from "zod";

import { describeIssues } from "../schedule/describe-issues.js";
import { WaveformError } from "../waveform-error.js";
import { WINDOW_FIELDS, checkWindow, pathologyField } from "./ecg-input.js";
import { EcgLeadSchema } from "./ecg-lead.js";
import { ECG_SAMPLE_RATE_HZ } from "./sample-grid.js";

import type { EcgWindow } from "./ecg-input.js";
import type { EcgLead } from "./ecg-lead.js";

function hasNoDuplicates(leads: readonly EcgLead[]): boolean {
  return new Set(leads).size === leads.length;
}

/**
 * Input of {@link sampleEcgLeads}: the rhythm, the leads, the window and the overlays. The
 * leads are not empty and do not repeat. There is no `previousRhythm`: a record of several
 * leads is drawn with the rhythm in force at each time, like the history of a device.
 */
export const EcgLeadsSampleInputSchema = z.strictObject({
  ...WINDOW_FIELDS,
  leads: z.array(EcgLeadSchema).min(1).refine(hasNoDuplicates, { error: "leads must not repeat" }),
});

/** Input of `sampleEcgLeads`. */
export type EcgLeadsSampleInput = z.input<typeof EcgLeadsSampleInputSchema>;

/** Validated input of `sampleEcgLeads`, with the defaults filled in. */
export interface ParsedEcgLeadsInput extends EcgWindow {
  /** The leads to draw, in the order of the result. */
  readonly leads: readonly EcgLead[];
}

/**
 * Validates the input of a multi-lead query.
 *
 * @param input - The input to check.
 * @returns The input with the default sample rate.
 * @throws {WaveformError} `INVALID_SAMPLE_INPUT` when a field violates the schema (an empty or
 *   repeating `leads`, a `previousRhythm`, a count or rate out of range) or the window is longer
 *   than the schedule can serve.
 */
export function parseEcgLeadsInput(input: unknown): ParsedEcgLeadsInput {
  const result = EcgLeadsSampleInputSchema.safeParse(input);
  if (!result.success) {
    throw new WaveformError("INVALID_SAMPLE_INPUT", describeIssues(result.error.issues));
  }
  const sampleRateHz = result.data.sampleRateHz ?? ECG_SAMPLE_RATE_HZ;
  checkWindow(result.data.rhythm, undefined, result.data.count, sampleRateHz);
  return {
    rhythm: result.data.rhythm,
    leads: result.data.leads,
    t0Ms: result.data.t0Ms,
    count: result.data.count,
    sampleRateHz,
    overlays: result.data.overlays ?? {},
    ...pathologyField(result.data.pathology),
  };
}
