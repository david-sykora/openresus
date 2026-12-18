import { DeviceIdSchema } from "@openresus/protocol";
import type { DeviceId } from "@openresus/protocol";
import { findBuiltinScenario, lockedDevicesOf } from "@openresus/scenario-engine";

import { LandingPicturesError } from "./landing-pictures-error.js";

/** The scenario of the run the panel pictures show. */
export const RUN_SCENARIO_ID = "als-adult";

/**
 * The scenario chosen on the setup page of the pictures: one that every monitor model can run, so no
 * scenario row is disabled and no refusal hint hides the summary of the scenario (NT-13). It has
 * no matcher for a 12-lead (MonitorD3 has none, MD-24) and none for therapy (MonitorB8 has none):
 * `post-rosc-adult`, the scenario of the setup picture until MonitorD3, waits for a 12-lead.
 */
export const SETUP_SCENARIO_ID = "anaphylaxis";

/** The scenario whose first phase the five device pictures show. */
export const DEVICE_SCENARIO_ID = "post-rosc-adult";

/** The phase the panel pictures show at their moment: after the third shock, the drugs given. */
export const PANEL_PHASE_ID = "vf-after-third-shock";

/**
 * The monitor models that cannot run `scenarioId`, in the order of the protocol. Since MP-06 the
 * server refuses the first join of such a model while the session has the scenario, so a picture of it
 * is taken from a page that joined before the scenario was chosen.
 *
 * @param scenarioId - The id of a built-in scenario.
 * @throws {LandingPicturesError} When no built-in scenario has the id.
 */
export function modelsLockedOutOf(scenarioId: string): readonly DeviceId[] {
  const scenario = findBuiltinScenario(scenarioId);
  if (scenario === undefined) {
    throw new LandingPicturesError(`The scenario ${scenarioId} is not a built-in scenario.`);
  }
  return lockedDevicesOf(scenario, DeviceIdSchema.options).map((locked) => locked.deviceId);
}

/**
 * The models of the device pictures that join their session before the scenario of the pictures is
 * chosen and rejoin as the known instance after it. Derived, not listed: a scenario or a
 * device that changes the lock changes the list, and `scenes.test.ts` fails first.
 */
export const PRE_JOIN_MODELS: readonly DeviceId[] = modelsLockedOutOf(DEVICE_SCENARIO_ID);

/**
 * The part of {@link PRE_JOIN_MODELS} that is `deviceId`: the model joins early in the session of its own
 * picture, and no other model has to (a session has one device picture).
 *
 * @param deviceId - The model of the picture.
 * @returns `[deviceId]` when the model cannot run the scenario of the device pictures, otherwise nothing.
 */
export function preJoinOf(deviceId: DeviceId): readonly DeviceId[] {
  return PRE_JOIN_MODELS.filter((locked) => locked === deviceId);
}
