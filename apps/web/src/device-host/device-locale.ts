import { FALLBACK_LOCALE } from "@openresus/i18n";

/** The language a setup profile names, read as unknown data. */
function languageOf(value: unknown): unknown {
  if (typeof value === "object" && value !== null && "language" in value) {
    return value.language;
  }
  return undefined;
}

/**
 * Picks the language of a device from its setup profile: the top-level `language`,
 * the `general.language` of a MonitorL15 profile (L15-SET-014) or the `system.language` of a MonitorC3
 * profile (C3-SET-010), when it names a locale that has a catalogue; otherwise English
 * (docs/architecture/i18n.md, "Language selection").
 *
 * A model whose profile has no language field at all (MonitorG1, OQ-2601) shows its screen in
 * `withoutField`, the language of the participant's own UI; a profile that names a language the
 * app has no catalogue for still gives English.
 *
 * The setup profile is device-defined, so it is read as unknown data.
 *
 * @param setup - The setup profile, as the device definition declares it.
 * @param available - Locales that have a catalogue.
 * @param withoutField - The language of a profile that has no language field; English by default.
 */
export function resolveDeviceLocale(
  setup: unknown,
  available: readonly string[],
  withoutField: string = FALLBACK_LOCALE,
): string {
  const group = (name: string): unknown =>
    typeof setup === "object" && setup !== null && name in setup
      ? new Map(Object.entries(setup)).get(name)
      : undefined;
  // MonitorL15: `general.language`; MonitorC3: `system.language`; a top-level `language` is read first.
  const fields = [languageOf(setup), languageOf(group("general")), languageOf(group("system"))];
  for (const language of fields) {
    if (typeof language === "string" && available.includes(language)) {
      return language;
    }
  }
  const hasField = fields.some((language) => language !== undefined);
  return !hasField && available.includes(withoutField) ? withoutField : FALLBACK_LOCALE;
}
