import type { Translator } from "@openresus/i18n";
import type { SetupProfileSummary } from "@openresus/protocol";

import { profileIdLabel, profileLabel } from "../preparation/profile-names.js";

import type { SelectOption } from "../../ui/Select.js";

/**
 * The text of a profile id that is not in the list of profiles: the profile was deleted while a
 * device or the session default still names it (ST-07).
 *
 * @param t - The page translator.
 * @param profiles - The loaded profile list.
 * @param profileId - The id to label.
 * @returns "Custom profile (deleted)" once the list is known and lacks the id, the id's name
 *   otherwise.
 */
export function unlistedProfileLabel(
  t: Translator["t"],
  profiles: readonly SetupProfileSummary[],
  profileId: string,
): string {
  return profiles.length > 0
    ? t("controlPanel.settings.profileDeleted")
    : profileIdLabel(t, profileId);
}

/**
 * The options of the profile select: built-in profiles, then the custom ones marked "(custom)",
 * which belong to the training they were made in. A profile that is not listed is labelled as
 * deleted (ST-07).
 *
 * @param t - The page translator.
 * @param profiles - The loaded profile list.
 * @param current - The profile the editor edits.
 * @returns The options.
 */
export function profileSelectOptions(
  t: Translator["t"],
  profiles: readonly SetupProfileSummary[],
  current: string,
): SelectOption[] {
  const listed = profiles.map((profile) => ({
    value: profile.id,
    label: profile.builtin
      ? profileLabel(t, profile)
      : t("controlPanel.settings.profileShared", { name: profile.name }),
  }));
  if (listed.some((option) => option.value === current)) {
    return listed;
  }
  return [{ value: current, label: unlistedProfileLabel(t, profiles, current) }, ...listed];
}
