import type { DerivedSetupValue, SetupFieldChange } from "@openresus/device-sdk";

import { startModeOf } from "./machine/start-mode.js";

import type { StartMode } from "./machine/context.js";
import type { SetupProfile } from "./setup-profile.js";

/**
 * Manual access a shortcut writes when the profile would otherwise stay in
 * Manual mode. Any other access is kept, because the shortcut must not invent
 * a passcode policy the instructor already chose (L15-SET-200).
 *
 * @param profile - The profile the form is editing.
 * @returns The access change, or none when the current access is already an AED access.
 */
function accessForAedLike(profile: SetupProfile): readonly SetupFieldChange[] {
  if (profile.manual.manualAccess !== "manualDirect") {
    return [];
  }
  return [{ path: "manual.manualAccess", value: "aedConfirmOnce" }];
}

/**
 * Channel 1 for advisory monitoring: an ECG lead. `II` replaces `paddles`;
 * a lead that is already selected stays.
 *
 * @param profile - The profile the form is editing.
 * @returns The channel change, or none when channel 1 is already a lead.
 */
function channelForAdvisory(profile: SetupProfile): readonly SetupFieldChange[] {
  if (profile.monitoring.channel1Default !== "paddles") {
    return [];
  }
  return [{ path: "monitoring.channel1Default", value: "II" }];
}

/**
 * Start mode derived from manual access and channel 1 (L15-PWR-010).
 *
 * `compute` is {@link startModeOf}, the same rule the machine uses at power-on.
 * `shortcuts` are a convenience of the settings form. The device never reads
 * them and they are not device behaviour.
 */
export const startModeDerived: DerivedSetupValue<SetupProfile, StartMode> = {
  id: "startMode",
  labelKey: "device.monitorL15.setup.derived.startMode",
  fromPaths: ["manual.manualAccess", "monitoring.channel1Default"],
  compute: (profile) => startModeOf(profile),
  shortcuts: (profile) => [
    {
      value: "manual",
      changes: [{ path: "manual.manualAccess", value: "manualDirect" }],
    },
    {
      value: "aed",
      changes: [
        { path: "monitoring.channel1Default", value: "paddles" },
        ...accessForAedLike(profile),
      ],
    },
    {
      value: "advisory",
      changes: [...channelForAdvisory(profile), ...accessForAedLike(profile)],
    },
  ],
};

/** Derived setup values of MonitorL15. */
export const monitorL15DerivedSetupValues: readonly DerivedSetupValue<SetupProfile>[] = [
  startModeDerived,
];
