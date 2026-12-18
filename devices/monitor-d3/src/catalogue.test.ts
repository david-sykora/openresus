import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { MessageTree, TranslationKey } from "@openresus/i18n";

import { catalogueNode, catalogueText } from "./catalogue.test-support.js";
import { monitorD3 } from "./definition.js";
import { FRONT_CONTROLS } from "./front-panel/controls.js";
import { DEVICE_MENUS } from "./menus/device-menus.js";
import { testView } from "./menus/test-menus.test-support.js";
import { MESSAGE_CATALOGUE } from "./messages/message-catalogue.js";
import { plainText } from "./plain-text.js";
import { CHOICE_LABELS, SHARED_CHOICE_LABELS } from "./setup-choice-keys.js";
import { monitorD3SetupFields } from "./setup-fields.js";
import { GROUP_KEYS } from "./setup-group-keys.js";

/** The locales of the catalogues (MD-28). */
const LOCALES = ["en", "cs", "uk"] as const;

/** The root of the catalogue of the device. */
const NAMESPACE = "device.monitorD3";

/** The keys of the power screens (D3-PWR-020, D3-PWR-023) that `PowerScreens.tsx` shows; the wordmark of the splash is `device.monitorD3.name`. */
const POWER_SCREEN_KEYS: readonly string[] = [
  "device.monitorD3.screen.systemWillShutDown",
  "device.monitorD3.screen.shutdownCount",
  "device.monitorD3.screen.shuttingDown",
];

/** The keys of the main screen (D3-SCR-021 to D3-SCR-057) that `main-screen-model.ts`, `block-model.ts`, `wave-rows.ts` and `soft-keys.ts` show. */
const MAIN_SCREEN_KEYS: readonly string[] = [
  "device.monitorD3.screen.category.adult",
  "device.monitorD3.screen.category.pediatric",
  "device.monitorD3.screen.block.ecg",
  "device.monitorD3.screen.block.spo2",
  "device.monitorD3.screen.block.pr",
  "device.monitorD3.screen.block.co2",
  "device.monitorD3.screen.block.nibp",
  "device.monitorD3.screen.block.pvcs",
  "device.monitorD3.screen.block.awrr",
  "device.monitorD3.screen.block.fi",
  "device.monitorD3.screen.block.cuff",
  "device.monitorD3.screen.nibpMode.manual",
  "device.monitorD3.screen.nibpMode.auto",
  "device.monitorD3.screen.nibpMode.stat",
  "device.monitorD3.screen.leadPads",
  "device.monitorD3.screen.filterDiagnostic",
  "device.monitorD3.screen.unit.bpm",
  "device.monitorD3.screen.unit.percent",
  "device.monitorD3.screen.notch",
  "device.monitorD3.screen.calibration.oneMv",
  "device.monitorD3.screen.calibration.halfMv",
  "device.monitorD3.screen.mode.manual",
  "device.monitorD3.screen.mode.aed",
  "device.monitorD3.softkey.freeze",
  "device.monitorD3.softkey.trends",
  // The Manual Defib window (`ManualWindow.tsx`) and its soft keys (`manualSoftKeys`).
  "device.monitorD3.screen.energy",
  "device.monitorD3.screen.shocks",
  "device.monitorD3.screen.sync",
  "device.monitorD3.softkey.disarm",
  "device.monitorD3.softkey.enterSync",
  "device.monitorD3.softkey.exitSync",
  "device.monitorD3.softkey.alarmReset",
  "device.monitorD3.softkey.pauseForCpr",
  "device.monitorD3.softkey.resumeAnalyzing",
  "device.monitorD3.softkey.highContrast",
  "device.monitorD3.softkey.fullColor",
  "device.monitorD3.softkey.voiceVolume",
  // The pacer window (`PacerWindow.tsx`, `pacer-window-model.ts`) and its soft keys
  // (`pacerSoftKeys`).
  "device.monitorD3.screen.pacer.demandMode",
  "device.monitorD3.screen.pacer.fixedMode",
  "device.monitorD3.screen.pacer.rateLabel",
  "device.monitorD3.screen.pacer.outputLabel",
  "device.monitorD3.screen.pacer.rateUnit",
  "device.monitorD3.screen.pacer.outputUnit",
  "device.monitorD3.softkey.startPacing",
  "device.monitorD3.softkey.stopPacing",
  "device.monitorD3.softkey.fourToOne",
];

/** The keys of the menus: the titles and the static labels of the definitions, the palette labels a function chooses and the footer. */
const MENU_KEYS: readonly string[] = [
  ...[...DEVICE_MENUS.values()].flatMap((definition) => [
    definition.titleKey,
    ...definition.items.flatMap((item) => (typeof item.label === "string" ? [item.label] : [])),
    ...definition.items.flatMap((item) =>
      item.kind === "dropdown" ? item.choices.map((choice) => choice.label) : [],
    ),
    // The headings and the row names of a table (D3-ALM-185) and the words its cells show (`On`, `High`, `---`).
    ...Array.from({ length: definition.pages ?? 1 }, (_page, index) =>
      (definition.statics?.(testView(), index) ?? []).map((text) => text.key),
    ).flat(),
    ...definition.items.flatMap((item) =>
      item.kind === "numeric" && item.valueKey !== undefined
        ? Array.from(
            { length: item.max - item.min + 1 },
            (_value, index) => item.valueKey?.(item.min + index, testView()) ?? "",
          )
        : [],
    ),
  ]),
  "device.monitorD3.menu.main.highContrast",
  "device.monitorD3.menu.main.fullColor",
  "device.monitorD3.menu.common.exit",
  "device.monitorD3.menu.common.previousMenu",
];

/** The keys of the dialogs (D3-PWR-071, D3-PWR-073), the sync dialogs (D3-SYN-001, D3-SYN-021) and of the names of the marked events (D3-EVT-008). */
const DIALOG_KEYS: readonly string[] = [
  "device.monitorD3.screen.prompt",
  "device.monitorD3.screen.enterPassword",
  "device.monitorD3.screen.passwordDel",
  "device.monitorD3.screen.passwordOk",
  "device.monitorD3.screen.passwordCancel",
  "device.monitorD3.softkey.confirm",
  "device.monitorD3.softkey.cancel",
  "device.monitorD3.msg.areYouSureEnterManualDefib",
  "device.monitorD3.msg.areYouSureEnterPacer",
  "device.monitorD3.msg.areYouSureEnterSync",
  "device.monitorD3.msg.selectSyncMode",
  "device.monitorD3.menu.syncSource.local",
  "device.monitorD3.menu.syncSource.remote",
  "device.monitorD3.menu.syncSource.exit",
  "device.monitorD3.msg.eventGeneric",
  "device.monitorD3.msg.eventAdrenalin",
  "device.monitorD3.msg.eventLidocaine",
  "device.monitorD3.msg.eventAtropine",
  "device.monitorD3.msg.eventNitroglycerin",
  "device.monitorD3.msg.eventMorphine",
];

/** The English accessible names of D3-CTL-014 by the key of `frontPanel`. */
const FRONT_PANEL_NAMES: readonly (readonly [string, string])[] = [
  ["lead", "Lead Select"],
  ["gain", "Gain"],
  ["nibp", "NIBP"],
  ["alarmPause", "Alarm Pause"],
  ["event", "Event"],
  ["menu", "Menu"],
  ["navKnob", "Navigation knob"],
  ["modeKnob", "Mode Select knob"],
  ["modeKnobManual", "Manual Defib"],
  ["modeKnobMonitor", "Monitor"],
  ["modeKnobOff", "Off"],
  ["modeKnobPacer", "Pacer"],
  ["modeKnobAed", "AED"],
  ["energyDown", "Energy down"],
  ["energyUp", "Energy up"],
  ["charge", "Charge"],
  ["shock", "Shock"],
  ["soft1", "Soft key 1"],
  ["soft2", "Soft key 2"],
  ["soft3", "Soft key 3"],
];

/** The control names that read the same in Czech or Ukrainian: a word of the device that both languages keep. */
const SAME_AS_ENGLISH = new Set(["modeKnobMonitor", "modeKnobAed"]);

/** The dot paths of all the texts below a node of a catalogue. */
function pathsOf(node: string | MessageTree | undefined, prefix: string): readonly string[] {
  if (node === undefined) {
    return [];
  }
  if (typeof node === "string") {
    return [prefix];
  }
  return Object.entries(node).flatMap(([name, child]) => pathsOf(child, `${prefix}.${name}`));
}

/** Every key the package names in a source file: controls, definition, descriptors and the choice and group tables. */
function usedKeys(): readonly string[] {
  return [
    ...FRONT_CONTROLS.map((control) => control.labelKey),
    "device.monitorD3.frontPanel.imageAlt",
    ...POWER_SCREEN_KEYS,
    ...MAIN_SCREEN_KEYS,
    ...MENU_KEYS,
    ...DIALOG_KEYS,
    ...MESSAGE_CATALOGUE.map((spec) => spec.textKey),
    monitorD3.manifest.titleKey,
    monitorD3.profileHintKey ?? "",
    ...Object.values(monitorD3.batterySlotLabelKeys ?? {}),
    ...monitorD3SetupFields.map((field) => field.labelKey),
    ...CHOICE_LABELS.values(),
    ...SHARED_CHOICE_LABELS.values(),
    ...GROUP_KEYS.values(),
  ];
}

describe("MonitorD3 catalogue", () => {
  it("has every key the package uses in English, Czech and Ukrainian", () => {
    const keys = usedKeys();
    expect(keys.length).toBeGreaterThan(300);
    for (const key of keys) {
      for (const locale of LOCALES) {
        expect(catalogueText(locale, key)?.length ?? 0, `${locale} ${key}`).toBeGreaterThan(0);
      }
    }
  });

  it("has no key that the package does not use", () => {
    const used = new Set<string>(usedKeys());
    const present = pathsOf(catalogueNode("en", NAMESPACE), NAMESPACE);
    expect(present.filter((key) => !used.has(key))).toEqual([]);
    expect(used.size).toBe(present.length);
  });

  it("has the same keys in the three languages", () => {
    const english = pathsOf(catalogueNode("en", NAMESPACE), NAMESPACE);
    for (const locale of LOCALES) {
      expect(pathsOf(catalogueNode(locale, NAMESPACE), NAMESPACE), locale).toEqual(english);
    }
  });

  it("names the model MonitorD3 in every language", () => {
    for (const locale of LOCALES) {
      expect(catalogueText(locale, "device.monitorD3.name"), locale).toBe("MonitorD3");
    }
  });

  it.each(FRONT_PANEL_NAMES)(
    "D3-CTL-014 names the control %s %s in English and translates it into Czech and Ukrainian",
    (key, english) => {
      const [en, cs, uk] = LOCALES.map((locale) =>
        catalogueText(locale, `device.monitorD3.frontPanel.${key}`),
      );
      expect(en).toBe(english);
      expect(cs?.length ?? 0).toBeGreaterThan(0);
      expect(uk?.length ?? 0).toBeGreaterThan(0);
      if (!SAME_AS_ENGLISH.has(key)) {
        expect(cs, key).not.toBe(english);
        expect(uk, key).not.toBe(english);
      }
    },
  );

  it("D3-CTL-014 names exactly the controls of the front panel and the alternative text of the art", () => {
    const names = pathsOf(catalogueNode("en", `${NAMESPACE}.frontPanel`), "frontPanel");
    expect(names).toHaveLength(FRONT_PANEL_NAMES.length + 1);
    expect(catalogueText("en", "device.monitorD3.frontPanel.imageAlt")).toBe(
      "Front face of MonitorD3",
    );
    expect(FRONT_CONTROLS.map((control) => control.labelKey)).toEqual(
      FRONT_PANEL_NAMES.map(([key]) => `device.monitorD3.frontPanel.${key}`),
    );
  });

  it("labels the one battery slot Battery in English", () => {
    expect(catalogueText("en", "device.monitorD3.battery.slot1")).toBe("Battery");
    expect(catalogueText("cs", "device.monitorD3.battery.slot1")).toBe("Baterie");
    expect(catalogueText("uk", "device.monitorD3.battery.slot1")).toBe("Батарея");
  });
});

describe("plainText", () => {
  it("returns the translated text of a key without parameters in the language of the translator", () => {
    const czech = createTranslator({ locale: "cs", catalogues });
    expect(
      plainText(
        createTranslator({ locale: "en", catalogues }),
        "device.monitorD3.frontPanel.shock",
      ),
    ).toBe("Shock");
    expect(plainText(czech, "device.monitorD3.frontPanel.shock")).toBe("Výboj");
  });

  it("shows the key itself for a text that needs parameters, so the mistake is visible", () => {
    const key: TranslationKey = "common.dev.layout.hotspotLabel";
    expect(plainText(createTranslator({ locale: "en", catalogues }), key)).toBe(key);
  });
});
