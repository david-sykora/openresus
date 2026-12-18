import type { Translator } from "@openresus/i18n";
import type { DeviceId, MonitorStatusView, SetupProfileSummary } from "@openresus/protocol";

import { profileNameOf } from "../device/device-rows.js";
import { FACTORY_PROFILE_ID, defaultProfileId } from "./device-groups.js";
import { ALS_TRAINING_PROFILE_ID } from "./ensure-default-profile.js";
import { profileIdLabel, profileLabel } from "./profile-names.js";
import { commonProfiles } from "./use-setup-profiles.js";

import type { ModelProfileList } from "./use-setup-profiles.js";

/** One option of a profile choice: the profile id and its visible name. */
export interface ProfileOption {
  readonly value: string;
  readonly label: string;
}

/**
 * The options of the shared choice "Factory / ALS training" (SX-43): the profiles every monitor
 * model has once the lists have loaded, else the two built-in ones, so the choice is there while it
 * loads.
 *
 * @param t - The page translator.
 * @param lists - The profile list of each monitor model that loaded.
 */
export function sharedProfileOptions(
  t: Translator["t"],
  lists: readonly ModelProfileList[],
): readonly ProfileOption[] {
  const common = commonProfiles(lists);
  if (common.length === 0) {
    return [FACTORY_PROFILE_ID, ALS_TRAINING_PROFILE_ID].map((id) => ({
      value: id,
      label: profileIdLabel(t, id),
    }));
  }
  return common.map((profile) => ({ value: profile.id, label: profileLabel(t, profile) }));
}

/**
 * The profile every monitor model has as its session default, or `undefined` when the models differ
 * (SX-43). A model without a default has the factory profile.
 *
 * @param defaults - `session:state.defaultSetupProfiles`.
 * @param models - The monitor models of the registry.
 */
export function agreedProfileId(
  defaults: Readonly<Record<string, string>> | undefined,
  models: readonly DeviceId[],
): string | undefined {
  const [first, ...others] = models.map((model) => defaultProfileId(defaults, model));
  return first !== undefined && others.every((id) => id === first) ? first : undefined;
}

/**
 * The options of one model's choice (SX-44): its listed profiles, built-in and custom, in list order. A
 * default that the list lacks (a deleted custom profile) stays at the front under its own name, so the
 * choice never shows a profile that is not there.
 *
 * @param t - The page translator.
 * @param profiles - The listed profiles of the model.
 * @param current - The session default of the model.
 */
export function modelProfileOptions(
  t: Translator["t"],
  profiles: readonly SetupProfileSummary[],
  current: string,
): readonly ProfileOption[] {
  const listed = profiles.map((profile) => ({
    value: profile.id,
    label: profileLabel(t, profile),
  }));
  return listed.some((option) => option.value === current)
    ? listed
    : [{ value: current, label: profileIdLabel(t, current) }, ...listed];
}

/**
 * "<active> · after power-on <pending>" while the device waits for its next power-on to apply
 * another profile (SX-44, ST-08), else `undefined`.
 *
 * @param t - The page translator.
 * @param status - The latest status of the device, if any.
 * @param profiles - The listed profiles of the device's model.
 */
export function pendingProfileLine(
  t: Translator["t"],
  status: MonitorStatusView | undefined,
  profiles: readonly SetupProfileSummary[],
): string | undefined {
  if (
    status?.pendingSetupProfileId === undefined ||
    status.pendingSetupProfileId === status.setupProfileId
  ) {
    return undefined;
  }
  return t("controlPanel.device.status.pendingProfile", {
    active: profileNameOf(t, status.setupProfileId, profiles),
    pending: profileNameOf(t, status.pendingSetupProfileId, profiles),
  });
}
