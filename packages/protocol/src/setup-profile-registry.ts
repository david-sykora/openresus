import { SetupProfileIdSchema } from "./catalogue-ids.js";
import {
  MONITOR_B8_SETUP_PROFILES,
  MONITOR_C3_SETUP_PROFILES,
  MONITOR_D3_SETUP_PROFILES,
  MONITOR_G1_SETUP_PROFILES,
  MONITOR_L15_SETUP_PROFILES,
  MonitorB8SetupProfileSchema,
  MonitorC3SetupProfileSchema,
  MonitorD3SetupProfileSchema,
  MonitorG1SetupProfileSchema,
  MonitorL15SetupProfileSchema,
} from "./devices/index.js";
import { kebabToCamel } from "./kebab-to-camel.js";
import { MessageKeySchema } from "./message-key.js";

import type { SetupProfileId } from "./catalogue-ids.js";
import type { DeviceId } from "./identifiers.js";
import type { MessageKey } from "./message-key.js";
import type { z } from "zod";

/** Prefix of the message key of the name of a built-in setup profile. */
export const BUILTIN_SETUP_PROFILE_NAME_KEY_PREFIX = "controlPanel.setupProfiles.builtin.";

/** Id of the setup profile every device model has and a device runs when it has no other. */
export const FACTORY_SETUP_PROFILE_ID: SetupProfileId = SetupProfileIdSchema.parse("factory");

/**
 * Registry of the setup profile schema of every device model (ADR 0012). Adding a device id
 * without an entry here does not compile.
 */
export const SETUP_PROFILE_SCHEMAS = {
  "monitor-l15": MonitorL15SetupProfileSchema,
  "monitor-c3": MonitorC3SetupProfileSchema,
  "monitor-b8": MonitorB8SetupProfileSchema,
  "monitor-d3": MonitorD3SetupProfileSchema,
  "monitor-g1": MonitorG1SetupProfileSchema,
} as const satisfies Readonly<Record<DeviceId, z.ZodType>>;

/** The setup profile type of one device model. */
export type SetupProfileOf<TDeviceId extends DeviceId> = z.infer<
  (typeof SETUP_PROFILE_SCHEMAS)[TDeviceId]
>;

/** The setup profile of any device model. */
export type AnySetupProfile = SetupProfileOf<DeviceId>;

/** A built-in setup profile: read-only, the same on every server. */
export interface BuiltinSetupProfile {
  /** Kebab-case id, unique for the model. */
  readonly id: SetupProfileId;
  /** Message key of the display name, `controlPanel.setupProfiles.builtin.<camelCaseId>`. */
  readonly nameKey: MessageKey;
  /** The values. */
  readonly profile: AnySetupProfile;
}

/** The message key of the name of a built-in setup profile. */
function builtinNameKey(id: SetupProfileId): MessageKey {
  return MessageKeySchema.parse(`${BUILTIN_SETUP_PROFILE_NAME_KEY_PREFIX}${kebabToCamel(id)}`);
}

function listBuiltin(
  profiles: Readonly<Record<string, AnySetupProfile>>,
): readonly BuiltinSetupProfile[] {
  return Object.entries(profiles).map(([key, profile]) => {
    const id = SetupProfileIdSchema.parse(key);
    return { id, nameKey: builtinNameKey(id), profile };
  });
}

/**
 * Registry of the built-in setup profiles of every device model, in the order they are listed
 * (`factory` first). Adding a device id without an entry here does not compile.
 */
export const BUILTIN_SETUP_PROFILES = {
  "monitor-l15": listBuiltin(MONITOR_L15_SETUP_PROFILES),
  "monitor-c3": listBuiltin(MONITOR_C3_SETUP_PROFILES),
  "monitor-b8": listBuiltin(MONITOR_B8_SETUP_PROFILES),
  "monitor-d3": listBuiltin(MONITOR_D3_SETUP_PROFILES),
  "monitor-g1": listBuiltin(MONITOR_G1_SETUP_PROFILES),
} as const satisfies Readonly<Record<DeviceId, readonly BuiltinSetupProfile[]>>;

// Maps, so that a device id coming from outside is never used as a property name.
const SCHEMAS_BY_DEVICE: ReadonlyMap<string, z.ZodType<AnySetupProfile>> = new Map(
  Object.entries(SETUP_PROFILE_SCHEMAS),
);
const BUILTIN_BY_DEVICE: ReadonlyMap<string, readonly BuiltinSetupProfile[]> = new Map(
  Object.entries(BUILTIN_SETUP_PROFILES),
);

/**
 * The setup profile schema of a device model.
 *
 * @param deviceId - The device model.
 * @returns The schema of one setup profile of the model, or `undefined` for an unknown model.
 */
export function setupProfileSchemaOf(deviceId: string): z.ZodType<AnySetupProfile> | undefined {
  return SCHEMAS_BY_DEVICE.get(deviceId);
}

/**
 * The built-in setup profiles of a device model in the order they are listed.
 *
 * @param deviceId - The device model.
 * @returns The profiles, `factory` first; empty for an unknown model.
 */
export function builtinSetupProfilesOf(deviceId: string): readonly BuiltinSetupProfile[] {
  return BUILTIN_BY_DEVICE.get(deviceId) ?? [];
}

/**
 * Finds a built-in setup profile of a device model.
 *
 * @param deviceId - The device model.
 * @param profileId - The profile id.
 * @returns The profile, or `undefined` when the model has no built-in profile with that id.
 */
export function findBuiltinSetupProfile(
  deviceId: string,
  profileId: SetupProfileId,
): BuiltinSetupProfile | undefined {
  return builtinSetupProfilesOf(deviceId).find((entry) => entry.id === profileId);
}
