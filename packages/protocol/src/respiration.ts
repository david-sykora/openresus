import { z } from "zod";

import { SessionTimeMsSchema } from "./identifiers.js";

/**
 * The breath schedule of the patient, self-contained like the rhythm: a device
 * samples the capnogram from `seed` and `startedAtMs` together with `rr` and
 * `etco2` of the vitals, so that every device places the breaths at the same
 * times. Both stay the same while the patient breathes on and change only when
 * breathing starts again after apnoea.
 */
export const RespirationSchema = z.strictObject({
  /** Seed of the breath times (unsigned 32-bit integer). */
  seed: z.uint32(),
  /** Session time at which the current breathing started, in milliseconds. */
  startedAtMs: SessionTimeMsSchema,
});

/** The breath schedule of the patient as clients see it. */
export type Respiration = z.infer<typeof RespirationSchema>;
