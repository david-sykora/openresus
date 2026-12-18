import type { SetupProfileId } from "@openresus/protocol";

import type { RestorableSettings } from "./machine/context.js";
import type { SetupProfile } from "./setup-profile.js";

/**
 * Setup fields that apply at once while the device is on (L15-SET-001,
 * OQ-319). Every other field waits for the next power-on.
 * The descriptors use the same list for `applies`.
 */
export const IMMEDIATE_SETUP_PATHS = [
  "alarms.alarmVolume",
  "general.clockMode",
  "monitoring.channel2",
  "monitoring.channel3",
  "monitoring.co2Units",
  "monitoring.temperatureUnit",
] as const;

/**
 * Whether a field applies at once (L15-SET-001).
 *
 * @param path - Dot path of a setup field.
 * @returns True when the field is in {@link IMMEDIATE_SETUP_PATHS}.
 */
export function appliesImmediately(path: string): boolean {
  for (const immediate of IMMEDIATE_SETUP_PATHS) {
    if (immediate === path) {
      return true;
    }
  }
  return false;
}

/** The profile state a `setup.changed` event is applied to. */
export interface ProfileApplicationState {
  /** The profile that is active now. */
  readonly setup: SetupProfile;
  /** The settings a short power cycle restores. */
  readonly settings: RestorableSettings;
  /** Alarm volume the device is using. */
  readonly alarmVolume: number;
  /** True once the boot sequence has finished and the device is on. */
  readonly deviceOn: boolean;
}

/** What `setup.changed` stores. */
export interface ProfileCommand {
  /** Id of the profile the values come from. */
  readonly profileId: SetupProfileId;
  /** The values. */
  readonly profile: SetupProfile;
}

/** The context fields a profile command changes. */
export interface AppliedProfileCommand {
  readonly pendingSetup: SetupProfile;
  readonly pendingSetupProfileId: SetupProfileId;
  readonly setup: SetupProfile;
  readonly alarmVolume: number;
  readonly settings: RestorableSettings;
}

/**
 * Copies the fields that apply at once onto the active profile. The other fields
 * stay as they are until the pending profile is taken at power-on.
 *
 * @param active - The profile that is active.
 * @param incoming - The profile that was just received.
 * @returns The active profile with the immediate fields replaced.
 */
export function withImmediateFields(active: SetupProfile, incoming: SetupProfile): SetupProfile {
  return {
    ...active,
    general: { ...active.general, clockMode: incoming.general.clockMode },
    monitoring: {
      ...active.monitoring,
      channel2: incoming.monitoring.channel2,
      channel3: incoming.monitoring.channel3,
      co2Units: incoming.monitoring.co2Units,
      temperatureUnit: incoming.monitoring.temperatureUnit,
    },
    alarms: { ...active.alarms, alarmVolume: incoming.alarms.alarmVolume },
  };
}

/**
 * Stores a received profile as the profile of the next power-on. While the
 * device is on, the immediate fields (L15-SET-001) are copied onto the active
 * profile and the live channels. While it is off, nothing else changes.
 *
 * @param state - The profile state now.
 * @param command - The profile that was received.
 * @returns The fields to assign.
 */
export function profileAfterCommand(
  state: ProfileApplicationState,
  command: ProfileCommand,
): AppliedProfileCommand {
  const pending = {
    pendingSetup: command.profile,
    pendingSetupProfileId: command.profileId,
  };
  if (!state.deviceOn) {
    return {
      ...pending,
      setup: state.setup,
      alarmVolume: state.alarmVolume,
      settings: state.settings,
    };
  }
  return {
    ...pending,
    setup: withImmediateFields(state.setup, command.profile),
    alarmVolume: command.profile.alarms.alarmVolume,
    settings: {
      ...state.settings,
      channel2: command.profile.monitoring.channel2,
      channel3: command.profile.monitoring.channel3,
    },
  };
}
