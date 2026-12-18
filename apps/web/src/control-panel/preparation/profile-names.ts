import type { TranslationKey, Translator } from "@openresus/i18n";
import type { SetupProfileSummary } from "@openresus/protocol";

/** Names of the built-in setup profiles, matching the protocol `nameKey`. */
const PROFILE_NAMES = [
  "controlPanel.setupProfiles.builtin.factory",
  "controlPanel.setupProfiles.builtin.aedTraining",
  "controlPanel.setupProfiles.builtin.aedPasscode",
  "controlPanel.setupProfiles.builtin.alsTraining",
  "controlPanel.setupProfiles.builtin.alarmTraining",
] as const satisfies readonly TranslationKey[];

/** Known built-in profile ids → catalogue keys, for a label before `/setup-profiles` loads. */
const BUILTIN_LABEL_BY_ID = {
  factory: "controlPanel.setupProfiles.builtin.factory",
  "aed-training": "controlPanel.setupProfiles.builtin.aedTraining",
  "aed-passcode": "controlPanel.setupProfiles.builtin.aedPasscode",
  "als-training": "controlPanel.setupProfiles.builtin.alsTraining",
  "alarm-training": "controlPanel.setupProfiles.builtin.alarmTraining",
} as const satisfies Readonly<Record<string, TranslationKey>>;

/** Translates one key. */
type Translate = Translator["t"];

function nameKey<TKey extends TranslationKey>(
  labels: readonly TKey[],
  labelKey: string,
): TKey | undefined {
  return labels.find((item) => item === labelKey);
}

/**
 * The visible name of a setup profile id when the list has not loaded yet. Known built-ins use
 * their i18n name; anything else shows the id.
 *
 * @param t - The page translator.
 * @param profileId - The selected profile id.
 */
export function profileIdLabel(t: Translate, profileId: string): string {
  const entry = Object.entries(BUILTIN_LABEL_BY_ID).find(([id]) => id === profileId);
  const key = entry?.[1];
  return key === undefined ? profileId : t(key);
}

/**
 * The visible name of one listed profile. A built-in name comes from
 * its message key; a custom name is the text the instructor gave it.
 *
 * @param t - The page translator.
 * @param profile - One row of the setup profile list.
 */
export function profileLabel(t: Translate, profile: SetupProfileSummary): string {
  if (!profile.builtin) {
    return profile.name;
  }
  const key = nameKey(PROFILE_NAMES, profile.nameKey);
  return key === undefined ? profile.id : t(key);
}
