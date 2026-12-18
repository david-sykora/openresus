import { z } from "zod";

/**
 * A stored timestamp: ISO 8601 in UTC with exactly three decimals
 * (`2026-10-11T16:14:00.000Z`). One shape only, so timestamps compare as text.
 */
export const IsoTimestampSchema = z.iso.datetime({ precision: 3 });

/** A stored timestamp (see {@link IsoTimestampSchema}). */
export type IsoTimestamp = z.infer<typeof IsoTimestampSchema>;
