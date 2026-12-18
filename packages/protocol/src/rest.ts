import { z } from "zod";

import { PresetIdSchema, RhythmIdSchema } from "./catalogue-ids.js";
import { EventLogEntrySchema } from "./event-log.js";
import {
  InstructorTokenSchema,
  ProtocolVersionSchema,
  SessionCodeSchema,
  SessionIdSchema,
} from "./identifiers.js";
import { MAX_RATE_BPM, RhythmCategorySchema } from "./patient-rhythm.js";
import { AllowedDevicesSchema } from "./session.js";
import { PartialNumericVitalsSchema } from "./vitals.js";

/**
 * Body of `POST /api/sessions`: the device models the session accepts. The
 * setup profile of each model is not part of it: the instructor chooses it in
 * the session with the command `setDefaultSetupProfile`.
 */
export const CreateSessionRequestSchema = z.strictObject({
  allowedDevices: AllowedDevicesSchema,
});

/** Request to create a session. */
export type CreateSessionRequest = z.infer<typeof CreateSessionRequestSchema>;

/**
 * Response of `POST /api/sessions`. This is the only place the plain
 * instructor token is ever sent.
 */
export const CreateSessionResponseSchema = z.strictObject({
  sessionId: SessionIdSchema,
  sessionCode: SessionCodeSchema,
  instructorToken: InstructorTokenSchema,
});

/** Response to a session creation. */
export type CreateSessionResponse = z.infer<typeof CreateSessionResponseSchema>;

/**
 * Response of `GET /api/health`: liveness, the server's protocol version and
 * its uptime in milliseconds (measured with the injected clock).
 */
export const HealthResponseSchema = z.strictObject({
  status: z.literal("ok"),
  protocolVersion: ProtocolVersionSchema,
  uptimeMs: z.int().nonnegative(),
});

/** Liveness response. */
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

const HTTP_PROTOCOL = /^https?$/u;

/**
 * The analytics part of the client config: the tracker the operator's instance serves.
 * `scriptUrl` is the tracker, `websiteId` its site id and `recorderUrl` the optional session
 * recorder on the same origin. The addresses are the ones the server read from its environment.
 */
export const AnalyticsClientConfigSchema = z.strictObject({
  provider: z.literal("umami"),
  scriptUrl: z.url({ protocol: HTTP_PROTOCOL }),
  websiteId: z.uuid(),
  recorderUrl: z.url({ protocol: HTTP_PROTOCOL }).optional(),
});

/** The analytics part of the client config. */
export type AnalyticsClientConfig = z.infer<typeof AnalyticsClientConfigSchema>;

/**
 * Response of `GET /api/client-config`: what the browser needs to know about this
 * installation. `analytics` is `null` unless the operator switched it on, and then the page loads
 * nothing of it.
 */
export const ClientConfigSchema = z.strictObject({
  analytics: AnalyticsClientConfigSchema.nullable(),
});

/** Client config of the installation. */
export type ClientConfig = z.infer<typeof ClientConfigSchema>;

// Literal patterns (no RegExp constructor): a message key of the `physiology` catalogue, a group
// (`rhythm` or `preset`) and a camel-case name.
const RHYTHM_LABEL_KEY_PATTERN = /^physiology\.rhythm\.[a-z][A-Za-z0-9]*$/u;
const PRESET_LABEL_KEY_PATTERN = /^physiology\.preset\.[a-z][A-Za-z0-9]*$/u;

const rateBpm = z.number().min(0).max(MAX_RATE_BPM);

/** Lowest and highest rate an instructor may set for a rhythm, in beats per minute (bpm). */
export const RhythmRateRangeSchema = z
  .strictObject({ minBpm: rateBpm, maxBpm: rateBpm })
  .refine((range) => range.minBpm <= range.maxBpm, {
    message: "minBpm must not be above maxBpm",
  });

/**
 * One rhythm an instructor can select, as `GET /api/rhythms` lists it: what a
 * control panel needs to offer it and to limit its rate. `defaultRateBpm` and
 * `rateRange` are both `null` for a rhythm without a rate (for example asystole).
 */
export const RhythmSummarySchema = z.strictObject({
  /** Catalogue key of the rhythm. */
  id: RhythmIdSchema,
  /** Key of the rhythm's name in the `physiology` message catalogue. */
  labelKey: z.string().regex(RHYTHM_LABEL_KEY_PATTERN),
  /** Whether the rhythm produces cardiac output. */
  category: RhythmCategorySchema,
  /** Rate in beats per minute (bpm) when none is given; `null` for a rhythm without a rate. */
  defaultRateBpm: rateBpm.nullable(),
  /** Range of the rate in beats per minute (bpm); `null` exactly when `defaultRateBpm` is. */
  rateRange: RhythmRateRangeSchema.nullable(),
  /**
   * Heart rate vital in beats per minute (bpm) that selecting the rhythm sets (its default vitals):
   * the rhythm rate for a perfusing rhythm, 0 or the catalogue's own value for one without
   * perfusion (PEA 80). The panel need not guess it from the rhythm rate.
   */
  defaultHrBpm: rateBpm.optional(),
});

/** Response of `GET /api/rhythms`: the selectable rhythms in catalogue order. */
export const RhythmListResponseSchema = z.strictObject({
  rhythms: z.array(RhythmSummarySchema),
});

const presetVitalStep = z.number().min(-MAX_RATE_BPM).max(MAX_RATE_BPM);

/**
 * Relative changes a preset makes to the vitals, as `GET /api/presets` lists them: each named vital
 * moves by the signed amount (bpm, mmHg or breaths per minute, within -300 to 300).
 */
export const PresetVitalStepsSchema = z
  .strictObject({
    hr: presetVitalStep,
    spo2: presetVitalStep,
    systolic: presetVitalStep,
    diastolic: presetVitalStep,
    mean: presetVitalStep,
    etco2: presetVitalStep,
    rr: presetVitalStep,
    temperatureC: presetVitalStep,
    perfusionIndex: presetVitalStep,
    cohb: presetVitalStep,
    methb: presetVitalStep,
  })
  .partial();

/**
 * One preset an instructor can apply, as `GET /api/presets` lists it. `rhythmId`, `vitals` and
 * `vitalSteps` let a control panel show what a preset sets without a copy of the catalogue.
 */
export const PresetSummarySchema = z.strictObject({
  /** Catalogue key of the preset. */
  id: PresetIdSchema,
  /** Key of the preset's name in the `physiology` message catalogue. */
  labelKey: z.string().regex(PRESET_LABEL_KEY_PATTERN),
  /** Rhythm the preset switches to; absent for a preset that keeps the current rhythm. */
  rhythmId: RhythmIdSchema.optional(),
  /** Vitals the preset moves to; `{}` for a preset that only steps the vitals. */
  vitals: PartialNumericVitalsSchema.optional(),
  /** Relative changes of the vitals (the trend presets); absent for the other presets. */
  vitalSteps: PresetVitalStepsSchema.optional(),
});

/** Response of `GET /api/presets`: every preset in catalogue order. */
export const PresetListResponseSchema = z.strictObject({
  presets: z.array(PresetSummarySchema),
});

/** A selectable rhythm in the rhythm list. */
export type RhythmSummary = z.infer<typeof RhythmSummarySchema>;

/** The rhythm list. */
export type RhythmListResponse = z.infer<typeof RhythmListResponseSchema>;

/** A preset in the preset list. */
export type PresetSummary = z.infer<typeof PresetSummarySchema>;

/** The preset list. */
export type PresetListResponse = z.infer<typeof PresetListResponseSchema>;

/** Entries `GET /api/sessions/:id/events` returns when the request names no limit. */
export const DEFAULT_EVENT_HISTORY_LIMIT = 200;

/** Most entries one page of `GET /api/sessions/:id/events` can have. */
export const MAX_EVENT_HISTORY_LIMIT = 500;

// Query values arrive as text: a literal pattern keeps anything but plain digits out before the number is checked.
const WHOLE_NUMBER_TEXT = /^\d+$/u;

const wholeNumberText = (): z.ZodPipe<z.ZodString, z.ZodTransform<number, string>> =>
  z
    .string()
    .regex(WHOLE_NUMBER_TEXT, "must be a whole number")
    .transform((text) => Number(text));

/**
 * Query of `GET /api/sessions/:id/events`: read the entries after the sequence
 * number `afterSeq` (default 0, from the start), at most `limit` of them (1 to
 * 500, default 200). Both arrive as plain decimal text.
 */
export const EventHistoryQuerySchema = z.strictObject({
  afterSeq: wholeNumberText().pipe(z.int().min(0)).default(0),
  limit: wholeNumberText()
    .pipe(z.int().min(1).max(MAX_EVENT_HISTORY_LIMIT))
    .default(DEFAULT_EVENT_HISTORY_LIMIT),
});

/**
 * Response of `GET /api/sessions/:id/events`: the entries in `seq` order and
 * the `afterSeq` of the next request, `null` when the log has no entry after
 * the last one returned.
 */
export const EventHistoryResponseSchema = z.strictObject({
  entries: z.array(EventLogEntrySchema),
  nextAfterSeq: z.int().nonnegative().nullable(),
});

/** Query of the event history. */
export type EventHistoryQuery = z.infer<typeof EventHistoryQuerySchema>;

/** One page of the event history. */
export type EventHistoryResponse = z.infer<typeof EventHistoryResponseSchema>;
