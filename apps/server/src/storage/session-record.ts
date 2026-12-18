import { z } from "zod";

import {
  AllowedDevicesSchema,
  ScenarioIdSchema,
  SessionCodeSchema,
  SessionIdSchema,
  SessionStatusSchema,
} from "@openresus/protocol";
import type {
  AllowedDevices,
  ScenarioId,
  SessionCode,
  SessionId,
  SessionStatus,
} from "@openresus/protocol";

import {
  DefaultSetupProfilesSchema,
  EMPTY_DEFAULT_SETUP_PROFILES,
} from "./default-setup-profiles.js";
import { jsonText } from "./row-reader.js";
import { IsoTimestampSchema } from "./timestamps.js";

import type { DefaultSetupProfiles } from "./default-setup-profiles.js";
import type { IsoTimestamp } from "./timestamps.js";

/** A session as stored. The instructor token itself is never stored, only its hash. */
export interface SessionRecord {
  /** Server-assigned identifier. */
  readonly id: SessionId;
  /** Short code devices join with; unique among sessions that are not ended. */
  readonly code: SessionCode;
  /** Hash of the instructor token (the format is chosen by the caller). */
  readonly instructorTokenHash: string;
  /** Lifecycle state. */
  readonly status: SessionStatus;
  /** When the session was created. */
  readonly createdAt: IsoTimestamp;
  /** When the session last saw activity. */
  readonly lastActivityAt: IsoTimestamp;
  /** When the session ended, `null` while it has not. */
  readonly endedAt: IsoTimestamp | null;
  /** Seed of the session's random source (unsigned 32-bit integer). */
  readonly seed: number;
  /** The scenario the session runs, `null` for none. */
  readonly scenarioId: ScenarioId | null;
  /** Device models the session accepts. */
  readonly allowedDevices: AllowedDevices;
  /** Setup profile a joining device of each model gets when it has none of its own. */
  readonly defaultSetupProfiles: DefaultSetupProfiles;
}

/** What is needed to create a session; it starts `idle`. */
export interface NewSession {
  /** Identifier chosen by the caller. */
  readonly id: SessionId;
  /** Session code chosen by the caller. */
  readonly code: SessionCode;
  /** Hash of the instructor token. */
  readonly instructorTokenHash: string;
  /** Seed of the random source (unsigned 32-bit integer). */
  readonly seed: number;
  /** The scenario to run, `null` for none. */
  readonly scenarioId: ScenarioId | null;
  /** Device models the session accepts. */
  readonly allowedDevices: AllowedDevices;
}

export const NewSessionSchema = z.strictObject({
  id: SessionIdSchema,
  code: SessionCodeSchema,
  instructorTokenHash: z.string().min(1),
  seed: z.uint32(),
  scenarioId: ScenarioIdSchema.nullable(),
  allowedDevices: AllowedDevicesSchema,
});

export const SessionRowSchema = z.strictObject({
  id: SessionIdSchema,
  code: SessionCodeSchema,
  instructor_token_hash: z.string().min(1),
  status: SessionStatusSchema,
  created_at: IsoTimestampSchema,
  last_activity_at: IsoTimestampSchema,
  ended_at: IsoTimestampSchema.nullable(),
  seed: z.uint32(),
  scenario_id: ScenarioIdSchema.nullable(),
  allowed_devices: jsonText(AllowedDevicesSchema),
  default_setup_profiles: jsonText(DefaultSetupProfilesSchema),
});

export type SessionRow = z.infer<typeof SessionRowSchema>;

export const SESSION_COLUMNS =
  "id, code, instructor_token_hash, status, created_at, last_activity_at, ended_at, seed, scenario_id, allowed_devices, default_setup_profiles";

/** JSON of {@link EMPTY_DEFAULT_SETUP_PROFILES}, written when a session is created. */
export const EMPTY_DEFAULTS_JSON: string = JSON.stringify(EMPTY_DEFAULT_SETUP_PROFILES);

/** The only place where a session row becomes a {@link SessionRecord}. */
export function toSessionRecord(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    code: row.code,
    instructorTokenHash: row.instructor_token_hash,
    status: row.status,
    createdAt: row.created_at,
    lastActivityAt: row.last_activity_at,
    endedAt: row.ended_at,
    seed: row.seed,
    scenarioId: row.scenario_id,
    allowedDevices: row.allowed_devices,
    defaultSetupProfiles: row.default_setup_profiles,
  };
}
