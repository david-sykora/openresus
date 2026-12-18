import { z } from "zod";

/** Longest accepted name of a receiving station (site), in characters (the length of a site name of the setup profiles, OQ-214). */
export const MAX_SITE_NAME_LENGTH = 14;

/** Identifier of a recorded 12-lead ECG (UUID), see `TwelveLeadAcquiredPayloadSchema`. */
export const ReportIdSchema = z.uuid().brand<"ReportId">();

/**
 * Kind of a report a device can create or transmit: a 12-lead ECG
 * (`twelveLead`), the event summary (`eventSummary`), vital signs
 * (`vitalSigns`), a snapshot of the waveforms (`snapshot`) or a continuous
 * recording (`continuous`).
 */
export const ReportKindSchema = z.enum([
  "twelveLead",
  "eventSummary",
  "vitalSigns",
  "snapshot",
  "continuous",
]);

/** Name of a receiving station a report is transmitted to (1 to 14 characters). */
export const ReportSiteSchema = z.string().min(1).max(MAX_SITE_NAME_LENGTH);

/** Branded identifier of a recorded 12-lead ECG. */
export type ReportId = z.infer<typeof ReportIdSchema>;

/** Kind of a report. */
export type ReportKind = z.infer<typeof ReportKindSchema>;
