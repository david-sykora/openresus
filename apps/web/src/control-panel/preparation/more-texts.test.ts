import { describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

/** The texts of the page More that SX-84 changed, and the words of the two new gallery samples. */
interface MoreTexts {
  readonly unitsNote: string;
  readonly profileLater: string;
  readonly profileGroup: string;
  readonly inline: string;
  readonly section: string;
}

const CS: MoreTexts = {
  unitsNote: "Jednotky na obrazovce monitoru určuje jeho profil nastavení (Pokročilé).",
  profileLater: "Další profily podle modelu se nabídnou, až se zařízení připojí.",
  profileGroup: "Profil nastavení monitoru",
  inline: "EtCO2 (kapnometrie)",
  section: "Pokročilé",
};

const EN: MoreTexts = {
  unitsNote: "The units on the monitor screen come from its setup profile (Advanced).",
  profileLater: "More profiles by model are offered once a device is connected.",
  profileGroup: "Monitor setup profile",
  inline: "EtCO2 (capnometry)",
  section: "Advanced",
};

const UK: MoreTexts = {
  unitsNote: "Одиниці на екрані монітора визначає його профіль налаштувань (Додатково).",
  profileLater: "Інші профілі за моделлю з’являться, щойно підключиться пристрій.",
  profileGroup: "Профіль налаштувань монітора",
  inline: "EtCO2 (капнометрія)",
  section: "Додатково",
};

describe("SX-84 the texts of the page More", () => {
  it.each([
    ["cs", CS],
    ["en", EN],
    ["uk", UK],
  ] as const)(
    "SX-84 has the texts of units, profiles and the new samples in %s, none missing",
    (locale, expected) => {
      const onMissing = vi.fn();
      const { t } = createTranslator({ locale, catalogues, onMissing });
      expect(t("controlPanel.preparation.unitsNote")).toBe(expected.unitsNote);
      expect(t("controlPanel.preparation.profileLater")).toBe(expected.profileLater);
      expect(t("controlPanel.preparation.profileGroup")).toBe(expected.profileGroup);
      expect(t("controlPanel.ui.gallery.paperChoiceInline")).toBe(expected.inline);
      expect(t("controlPanel.ui.gallery.paperDisclosureSection")).toBe(expected.section);
      expect(onMissing).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["cs", CS],
    ["en", EN],
    ["uk", UK],
  ] as const)(
    "SX-84 says device, not monitor, in the line about more profiles in %s, and points the units note to Advanced",
    (locale, expected) => {
      const { t } = createTranslator({ locale, catalogues });
      expect(t("controlPanel.preparation.profileLater")).not.toMatch(/monitor|монітор/iu);
      expect(t("controlPanel.preparation.unitsNote")).toContain(`(${expected.section})`);
    },
  );
});
