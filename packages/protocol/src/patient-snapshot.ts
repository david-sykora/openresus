import { z } from "zod";

import { AttachmentsSchema, FlagsSchema, PacingResponseSchema } from "./attachments.js";
import { EcgPathologySchema } from "./ecg-pathology.js";
import { HemodynamicsSchema } from "./hemodynamics.js";
import { SessionTimeMsSchema } from "./identifiers.js";
import { PatientRhythmSchema } from "./patient-rhythm.js";
import { RespirationSchema } from "./respiration.js";
import { VitalsSchema } from "./vitals.js";

/**
 * The simulated patient as clients see it: the patient state evaluated at
 * `sessionTimeMs` (vital trends already interpolated). Clients keep the
 * snapshot with the highest `seq` and drop older ones.
 */
export const PatientSnapshotSchema = z.strictObject({
  /** Sequence number; increases with every published snapshot of a session. */
  seq: z.int().nonnegative(),
  /** Session time the snapshot is evaluated at, in milliseconds. */
  sessionTimeMs: SessionTimeMsSchema,
  /** The rhythm, self-contained (see {@link PatientRhythmSchema}). */
  rhythm: PatientRhythmSchema,
  /** Current vital signs. */
  vitals: VitalsSchema,
  /** What is attached to the patient. */
  attachments: AttachmentsSchema,
  /** Patient flags. */
  flags: FlagsSchema,
  /** How the patient responds to pacing. */
  pacingResponse: PacingResponseSchema,
  /** The ECG pathology of the acute coronary syndrome, independent of the rhythm (see {@link EcgPathologySchema}). */
  ecgPathology: EcgPathologySchema,
  /** Seed and start of the breath schedule (see {@link RespirationSchema}). */
  respiration: RespirationSchema,
  /**
   * The hemodynamic state the instructor set (RP-05): `null` until it is set, and again after a
   * `setRhythm` to a rhythm that is not perfusing. A snapshot without the field means `null`; the server always sends it.
   */
  hemodynamics: HemodynamicsSchema.nullable().default(null),
});

/** The simulated patient at one point in session time. */
export type PatientSnapshot = z.infer<typeof PatientSnapshotSchema>;
