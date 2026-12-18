import { FACTORY_SETUP_PROFILE_ID } from "@openresus/protocol";
import type { DeviceId } from "@openresus/protocol";

import type { JsonValue } from "./json-value.js";
import type { ProfileApi } from "./profile-api.js";
import type { ZodType } from "zod";

/** A profile the editor could load, with what the editor needs to know about it. */
export interface LoadedProfile {
  readonly kind: "ready";
  /** The values, checked with the schema of the model. */
  readonly profile: JsonValue;
  /** A built-in profile cannot be overwritten, renamed or deleted. */
  readonly builtin: boolean;
  /** The name of a custom profile; absent for a built-in one. */
  readonly name: string | undefined;
}

/** The profile is gone; the editor starts from the factory values (OQ-323). */
export interface DeletedProfile {
  readonly kind: "deleted";
  /** The values of the factory profile. */
  readonly profile: JsonValue;
}

/** The profile could not be loaded. */
export interface FailedProfile {
  readonly kind: "failed";
}

/** The outcome of loading the profile the editor edits. */
export type ProfileLoad = LoadedProfile | DeletedProfile | FailedProfile;

/**
 * Loads a profile and checks its values with the schema of the model (ST-05).
 *
 * A profile that does not exist any more (`notFound`) was deleted while a device may still use it:
 * the editor then starts from the factory values and the select says so (ST-07).
 *
 * @param api - The setup profile service.
 * @param schema - The setup profile schema of the model.
 * @param profileId - The profile to load.
 * @param deviceId - The model of the editor; a profile of another model is not found (FD-03).
 * @returns The profile, a deleted-profile stand-in or a failure.
 */
export async function loadProfile(
  api: ProfileApi,
  schema: ZodType,
  profileId: string,
  deviceId: DeviceId,
): Promise<ProfileLoad> {
  const result = await api.get(profileId, deviceId);
  if (!result.ok) {
    return result.failure.code === "notFound"
      ? loadFactory(api, schema, deviceId)
      : { kind: "failed" };
  }
  const parsed = schema.safeParse(result.data.profile);
  if (!parsed.success) {
    return { kind: "failed" };
  }
  return {
    kind: "ready",
    profile: result.data.profile,
    builtin: result.data.builtin,
    name: result.data.builtin ? undefined : result.data.name,
  };
}

async function loadFactory(
  api: ProfileApi,
  schema: ZodType,
  deviceId: DeviceId,
): Promise<ProfileLoad> {
  const factory = await api.get(FACTORY_SETUP_PROFILE_ID, deviceId);
  if (!factory.ok || !schema.safeParse(factory.data.profile).success) {
    return { kind: "failed" };
  }
  return { kind: "deleted", profile: factory.data.profile };
}
