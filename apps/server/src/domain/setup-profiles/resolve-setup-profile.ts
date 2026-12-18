import { DeviceIdSchema, findBuiltinSetupProfile } from "@openresus/protocol";
import type {
  AnySetupProfile,
  BuiltinSetupProfile,
  DeviceId,
  SessionId,
  SetupProfileId,
} from "@openresus/protocol";

import type { SetupProfileRecord, SetupProfileRepository } from "../../storage/index.js";

/** A built-in setup profile of a device model. */
export interface ResolvedBuiltinProfile {
  readonly kind: "builtin";
  readonly deviceId: DeviceId;
  readonly entry: BuiltinSetupProfile;
}

/** A custom setup profile of a session. */
export interface ResolvedCustomProfile {
  readonly kind: "custom";
  readonly record: SetupProfileRecord;
}

/** A built-in or custom setup profile that exists for a device model. */
export type ResolvedSetupProfile = ResolvedBuiltinProfile | ResolvedCustomProfile;

/** The values of a resolved profile, for a snapshot or a REST detail. */
export interface ResolvedProfileValues {
  readonly profileId: SetupProfileId;
  readonly deviceId: DeviceId;
  readonly profile: AnySetupProfile;
}

function sameDevice(left: string, right: string): boolean {
  return left === right;
}

/**
 * Finds a setup profile of a device model: a built-in first, then a custom of the session and model.
 *
 * @param profiles - Custom profiles.
 * @param sessionId - The session that asks; a custom profile of another session is not found.
 * @param deviceId - The device model.
 * @param profileId - The profile id.
 * @returns The profile, or `undefined` when neither a built-in nor a custom matches.
 */
export function resolveSetupProfile(
  profiles: Pick<SetupProfileRepository, "findById">,
  sessionId: SessionId,
  deviceId: DeviceId,
  profileId: SetupProfileId,
): ResolvedSetupProfile | undefined {
  const builtin = findBuiltinSetupProfile(deviceId, profileId);
  if (builtin !== undefined) {
    return { kind: "builtin", deviceId, entry: builtin };
  }
  const record = profiles.findById(sessionId, profileId);
  if (record === undefined || !sameDevice(record.deviceId, deviceId)) {
    return undefined;
  }
  return { kind: "custom", record };
}

/**
 * Finds a setup profile by id alone: a custom one of the session, or a built-in of any model.
 *
 * @param profiles - Custom profiles.
 * @param sessionId - The session that asks; a custom profile of another session is not found.
 * @param profileId - The profile id.
 * @returns The profile, or `undefined` when there is none.
 */
export function resolveSetupProfileById(
  profiles: Pick<SetupProfileRepository, "findById">,
  sessionId: SessionId,
  profileId: SetupProfileId,
): ResolvedSetupProfile | undefined {
  const record = profiles.findById(sessionId, profileId);
  if (record !== undefined) {
    return { kind: "custom", record };
  }
  for (const deviceId of DeviceIdSchema.options) {
    const builtin = findBuiltinSetupProfile(deviceId, profileId);
    if (builtin !== undefined) {
      return { kind: "builtin", deviceId, entry: builtin };
    }
  }
  return undefined;
}

/**
 * The values of a resolved profile, for a snapshot or a REST detail.
 *
 * @param resolved - The profile.
 * @returns The id, the model and the values.
 */
export function valuesOf(resolved: ResolvedSetupProfile): ResolvedProfileValues {
  return resolved.kind === "builtin"
    ? {
        profileId: resolved.entry.id,
        deviceId: resolved.deviceId,
        profile: resolved.entry.profile,
      }
    : {
        profileId: resolved.record.id,
        deviceId: resolved.record.deviceId,
        profile: resolved.record.profile,
      };
}
