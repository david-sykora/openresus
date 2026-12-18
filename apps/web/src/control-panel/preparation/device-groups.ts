/** The profile a model has when the session sets none. */
export const FACTORY_PROFILE_ID = "factory";

/**
 * The session default setup profile of a model, `undefined` when none is set.
 *
 * @param defaults - `session:state.defaultSetupProfiles`.
 * @param deviceId - The device model id.
 */
export function sessionDefaultOf(
  defaults: Readonly<Record<string, string>> | undefined,
  deviceId: string,
): string | undefined {
  return Object.entries(defaults ?? {}).find(([key]) => key === deviceId)?.[1];
}

/**
 * The session default setup profile of a model, or `factory` when none is set.
 *
 * @param defaults - `session:state.defaultSetupProfiles`.
 * @param deviceId - The device model id.
 */
export function defaultProfileId(
  defaults: Readonly<Record<string, string>> | undefined,
  deviceId: string,
): string {
  return sessionDefaultOf(defaults, deviceId) ?? FACTORY_PROFILE_ID;
}
