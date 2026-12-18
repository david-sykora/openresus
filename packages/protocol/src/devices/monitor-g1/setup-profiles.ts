import { factoryProfile } from "./setup-profile.js";

import type { SetupProfile } from "./setup-profile.js";

/**
 * The `als-training` profile (G1-SET-001): identical to `factory`, because the model has no setup
 * field (G1-SET-001). The control panel offers it as the default profile of every monitor model.
 */
export const alsTrainingProfile: SetupProfile = { ...factoryProfile };

/**
 * The built-in setup profiles of MonitorG1 by ID (`factory`, `als-training`), in the order they are
 * listed. The IDs are kebab-case and per model (G1-SET-001).
 */
export const monitorG1SetupProfiles: Readonly<Record<string, SetupProfile>> = {
  factory: factoryProfile,
  "als-training": alsTrainingProfile,
};
