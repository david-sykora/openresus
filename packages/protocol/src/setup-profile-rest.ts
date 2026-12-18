import { z } from "zod";

import { SetupProfileIdSchema } from "./catalogue-ids.js";
import { DeviceIdSchema } from "./identifiers.js";
import { MessageKeySchema } from "./message-key.js";

import type { SetupProfileId } from "./catalogue-ids.js";

/** Prefix of a custom setup profile id (`custom-<uuid>`). */
export const CUSTOM_SETUP_PROFILE_ID_PREFIX = "custom-";

/**
 * Builds the id of a custom setup profile from a UUID (`custom-<uuid>`).
 *
 * @param uuid - A canonical UUID from the injected `SecureRandom`.
 * @returns The branded profile id.
 */
export function customSetupProfileId(uuid: string): SetupProfileId {
  return SetupProfileIdSchema.parse(`${CUSTOM_SETUP_PROFILE_ID_PREFIX}${uuid}`);
}

/**
 * Snapshot stored on a device instance and sent as `applySetupProfile`: the id and a copy of the
 * values. A later edit of the named profile does not change this object.
 */
export const SetupProfileSnapshotSchema = z.strictObject({
  profileId: SetupProfileIdSchema,
  /** Values of the profile; the server checks them with the schema of the device model. */
  profile: z.json(),
});

/** A stored snapshot of a setup profile. */
export type SetupProfileSnapshot = z.infer<typeof SetupProfileSnapshotSchema>;

/** Longest name of a custom setup profile, in characters (after trimming). */
export const MAX_SETUP_PROFILE_NAME_LENGTH = 40;

/**
 * Name an instructor gives a custom setup profile: 1 to {@link MAX_SETUP_PROFILE_NAME_LENGTH}
 * characters after the surrounding white space is trimmed. It is unique for the device model,
 * ignoring case.
 */
export const SetupProfileNameSchema = z.string().trim().min(1).max(MAX_SETUP_PROFILE_NAME_LENGTH);

/** A custom setup profile name. */
export type SetupProfileName = z.infer<typeof SetupProfileNameSchema>;

/**
 * A built-in setup profile in a listing. It is read-only and has no name of its own: the client
 * shows the text of `nameKey` from its message catalogue.
 */
export const BuiltinSetupProfileSummarySchema = z.strictObject({
  id: SetupProfileIdSchema,
  deviceId: DeviceIdSchema,
  builtin: z.literal(true),
  /** Message key of the display name. */
  nameKey: MessageKeySchema,
});

/** A custom setup profile in a listing. */
export const CustomSetupProfileSummarySchema = z.strictObject({
  /** `custom-<uuid>`, chosen by the server. */
  id: SetupProfileIdSchema,
  deviceId: DeviceIdSchema,
  builtin: z.literal(false),
  /** The name the instructor gave it. */
  name: SetupProfileNameSchema,
  /** The profile it was made from (a built-in or another custom one, which may be deleted since). */
  baseProfileId: SetupProfileIdSchema,
  /** When it was last saved, as wall-clock milliseconds since the Unix epoch (ms). */
  updatedAt: z.int().nonnegative(),
});

/** One setup profile in a listing, discriminated by `builtin`. */
export const SetupProfileSummarySchema = z.discriminatedUnion("builtin", [
  BuiltinSetupProfileSummarySchema,
  CustomSetupProfileSummarySchema,
]);

/** One setup profile in a listing. */
export type SetupProfileSummary = z.infer<typeof SetupProfileSummarySchema>;

/** Query of `GET /api/sessions/:id/setup-profiles`: the device model whose profiles are listed. */
export const SetupProfileListQuerySchema = z.strictObject({ deviceId: DeviceIdSchema });

/** Query of the setup profile list. */
export type SetupProfileListQuery = z.infer<typeof SetupProfileListQuerySchema>;

/**
 * Response of `GET /api/sessions/:id/setup-profiles`: the built-in profiles in their fixed order
 * (`factory` first), then the custom ones by name.
 */
export const SetupProfileListResponseSchema = z.strictObject({
  profiles: z.array(SetupProfileSummarySchema),
});

/** The setup profile list. */
export type SetupProfileListResponse = z.infer<typeof SetupProfileListResponseSchema>;

/**
 * Response of `GET /api/sessions/:id/setup-profiles/:profileId`: the summary and the values.
 * `profile` is checked against the schema of the model of `deviceId` (`setupProfileSchemaOf`).
 */
export const SetupProfileDetailResponseSchema = z.discriminatedUnion("builtin", [
  BuiltinSetupProfileSummarySchema.extend({ profile: z.json() }),
  CustomSetupProfileSummarySchema.extend({ profile: z.json() }),
]);

/** One setup profile with its values. */
export type SetupProfileDetailResponse = z.infer<typeof SetupProfileDetailResponseSchema>;

/**
 * Body of `POST /api/sessions/:id/setup-profiles`. The server validates `profile` with the setup
 * profile schema of `deviceId` and answers `invalidPayload` with the field paths when it fails.
 */
export const CreateSetupProfileRequestSchema = z.strictObject({
  deviceId: DeviceIdSchema,
  name: SetupProfileNameSchema,
  baseProfileId: SetupProfileIdSchema,
  profile: z.json(),
});

/** Request to save a custom setup profile. */
export type CreateSetupProfileRequest = z.infer<typeof CreateSetupProfileRequestSchema>;

const UPDATE_NEEDS_A_FIELD_MESSAGE = "name or profile must be given";

/**
 * Body of `PUT /api/sessions/:id/setup-profiles/:profileId`: a new name, new values or both. The
 * device model of a profile cannot change.
 */
export const UpdateSetupProfileRequestSchema = z
  .strictObject({
    name: SetupProfileNameSchema.optional(),
    profile: z.json().optional(),
  })
  .refine((request) => request.name !== undefined || request.profile !== undefined, {
    message: UPDATE_NEEDS_A_FIELD_MESSAGE,
  });

/** Request to change a custom setup profile. */
export type UpdateSetupProfileRequest = z.infer<typeof UpdateSetupProfileRequestSchema>;
