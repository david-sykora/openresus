import { factoryProfile } from "./setup-factory.js";

import type { SetupProfile } from "./setup-profile.js";

/**
 * The `als-training` profile (D3-SET-051): the profile name `ALS Training`, mains on, the auxiliary
 * parameter CO2 and the contact impedance indicator on (OQ-2121); every other field as
 * `factory`. The control panel offers it as the default profile of every monitor model.
 */
export const alsTrainingProfile: SetupProfile = {
  ...factoryProfile,
  general: { ...factoryProfile.general, profileName: "ALS Training" },
  manual: { ...factoryProfile.manual, monitorPara: "co2", impedanceIndicator: true },
  simulation: { ...factoryProfile.simulation, mains: true },
};

/**
 * The `aed-training` profile (D3-SET-052): as `als-training`, with the profile name `AED
 * Training` and the manual therapy access by the password `0000`, so trainees work in AED mode and
 * need the password for Manual Defib and Pacer mode.
 */
export const aedTrainingProfile: SetupProfile = {
  ...alsTrainingProfile,
  general: { ...alsTrainingProfile.general, profileName: "AED Training" },
  manual: { ...alsTrainingProfile.manual, therapyAccess: "password", therapyPassword: "0000" },
};

/**
 * The built-in setup profiles of MonitorD3 by ID (`factory`, `als-training`, `aed-training`), in
 * the order they are listed. The IDs are kebab-case and per model (D3-SET-004).
 */
export const monitorD3SetupProfiles: Readonly<Record<string, SetupProfile>> = {
  factory: factoryProfile,
  "als-training": alsTrainingProfile,
  "aed-training": aedTrainingProfile,
};
