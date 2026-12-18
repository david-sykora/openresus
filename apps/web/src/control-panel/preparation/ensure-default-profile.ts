import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import { SetupProfileIdSchema } from "@openresus/protocol";
import type { DeviceId } from "@openresus/protocol";

import { monitorModelIds } from "./default-monitor-model.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";

/** Built-in ALS training profile id (L15-SET-201, MP-10). */
export const ALS_TRAINING_PROFILE_ID = "als-training";

/**
 * Sends `setDefaultSetupProfile` with the ALS training profile for every monitor model of the
 * registry that the session has no default for and that this page has not sent yet (MP-10). A model
 * that already has a default is left alone, and nothing is sent while the session state is not
 * known.
 *
 * @param client - Joined instructor client.
 * @param alreadySent - The models this page sent the default for.
 * @param registry - The device registry, whose monitor models get the default.
 * @returns The models a command was sent for.
 */
export function ensureAlsTrainingDefaults(
  client: InstructorSessionClient,
  alreadySent: ReadonlySet<DeviceId>,
  registry: readonly AnyDeviceDefinition[],
): readonly DeviceId[] {
  const defaults = client.sessionState()?.defaultSetupProfiles;
  const profile = SetupProfileIdSchema.safeParse(ALS_TRAINING_PROFILE_ID);
  if (client.state() !== "joined" || defaults === undefined || !profile.success) {
    return [];
  }
  const withDefault = new Map(Object.entries(defaults));
  const missing = monitorModelIds(registry).filter(
    (deviceId) => !alreadySent.has(deviceId) && !withDefault.has(deviceId),
  );
  for (const deviceId of missing) {
    void client.send({ type: "setDefaultSetupProfile", deviceId, profileId: profile.data });
  }
  return missing;
}
