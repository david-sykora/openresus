import { z } from "zod";

import { SessionTimeMsSchema } from "./identifiers.js";
import { NUMERIC_VITAL_SHAPE } from "./vitals.js";

/** The numeric vitals a trend can move (the vitals of `setVitals`). */
export const TrendVitalSchema = z.enum([
  "hr",
  "spo2",
  "systolic",
  "diastolic",
  "mean",
  "etco2",
  "rr",
  "temperatureC",
  "perfusionIndex",
  "cohb",
  "methb",
]);

/**
 * One vital that is still moving towards its target: where it is heading (`to`,
 * within the range of the vital) and when it gets there (`endsAtMs`, a session
 * time).
 */
export const PatientTrendSchema = z
  .strictObject({
    /** The vital that moves. */
    vital: TrendVitalSchema,
    /** The value it is heading to, in the unit of the vital. */
    to: z.number(),
    /** Session time at which it reaches `to`. */
    endsAtMs: SessionTimeMsSchema,
  })
  .refine((trend) => NUMERIC_VITAL_SHAPE[trend.vital].safeParse(trend.to).success, {
    path: ["to"],
    message: "to must be within the range of the vital",
  });

/**
 * Payload of `patient:trends` (server to instructors): one entry per numeric
 * vital whose target is still moving, at most one per vital, in the order of
 * {@link TrendVitalSchema}; empty when every vital rests.
 */
export const PatientTrendsSchema = z
  .strictObject({
    /** The trends that are running. */
    trends: z.array(PatientTrendSchema),
  })
  .refine(
    (payload) => new Set(payload.trends.map((trend) => trend.vital)).size === payload.trends.length,
    {
      path: ["trends"],
      message: "a vital may have one trend at most",
    },
  );

/** A vital that is still moving. */
export type PatientTrend = z.infer<typeof PatientTrendSchema>;

/** The trends of the patient. */
export type PatientTrends = z.infer<typeof PatientTrendsSchema>;

/** A vital a trend can move. */
export type TrendVital = z.infer<typeof TrendVitalSchema>;
