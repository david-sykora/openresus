import type { TranslationKey } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { offeredLeadsOf } from "../ecg-lead-table.js";
import { entryOf } from "../lookup.js";
import { FRESH_NIBP } from "../nibp/nibp-model.js";
import { nibpSignalsOf } from "../nibp/nibp-signals.js";
import { withAlarmApply, withAlarmValues } from "./alarm-controls.js";
import { buttonControl, choiceControl, menuOf, submenuOf, tabOf } from "./controls.js";
import { hrPrAlarmsTab } from "./hr-pr-alarm-tab.js";
import {
  LEFT_COLUMN_X,
  NO_ALARM_SCENE,
  RIGHT_COLUMN_X,
  changed,
  indexIn,
  plainChoices,
  valuesOfEntries,
} from "./menu-values.js";
import {
  applyShared,
  beatSourceControl,
  beatVolumeControl,
  hemoSweepControl,
  sharedValues,
} from "./shared-controls.js";

import type { LeadName } from "../ecg-lead-table.js";
import type {
  ChoiceControl,
  MenuDefinition,
  MenuScene,
  PanelValues,
  ValueChange,
  ValueOutcome,
} from "./menu-definition.js";

/** The sizes of the ECG rows (B8-ECG-012). */
export const ECG_SIZES: readonly MonitorB8SetupProfile["ecg"]["size"][] = [
  "0.5x",
  "1x",
  "2x",
  "4x",
];

/** The lead settings of the three ECG rows (B8-ECG-003). */
type LeadSetting = "ecg1Lead" | "ecg2Lead" | "ecg3Lead";

const LEAD_SETTINGS: readonly LeadSetting[] = ["ecg1Lead", "ecg2Lead", "ecg3Lead"];

/** The scene of a monitor without a cable: the base of the menu before the first snapshot. */
const NO_CABLE: MenuScene = {
  leadSet: "none",
  settings: monitorB8FactoryProfile,
  nibp: nibpSignalsOf(FRESH_NIBP),
  ...NO_ALARM_SCENE,
};

/** Whether a lead setting can be chosen on a cable: `limb3` only `ECG 1 Lead`, `none` none (B8-ECG-003). */
function leadSettingEnabled(setting: LeadSetting, scene: MenuScene): boolean {
  if (scene.leadSet === "none") {
    return false;
  }
  return scene.leadSet !== "limb3" || setting === "ecg1Lead";
}

/** The lead of a lead setting. */
function leadOf(settings: MonitorB8SetupProfile, setting: LeadSetting): LeadName {
  switch (setting) {
    case "ecg1Lead":
      return settings.ecg.ecg1Lead;
    case "ecg2Lead":
      return settings.ecg.ecg2Lead;
    case "ecg3Lead":
      return settings.ecg.ecg3Lead;
  }
}

/**
 * The leads a lead list offers (B8-ECG-003): those of the cable in the order of B8-ECG-001, with a
 * setting the cable does not offer kept at the end of the list; a greyed list shows only its value.
 *
 * @param setting - The lead setting.
 * @param scene - The cable and the settings in force.
 * @returns The leads of the list.
 */
export function leadChoicesOf(setting: LeadSetting, scene: MenuScene): readonly LeadName[] {
  const current = leadOf(scene.settings, setting);
  if (!leadSettingEnabled(setting, scene)) {
    return [current];
  }
  const offered = offeredLeadsOf(scene.leadSet);
  return offered.includes(current) ? offered : [...offered, current];
}

/** The field label of each lead setting; the keys are written out so that the key check reads them. */
const LEAD_FIELD_KEYS: Readonly<Record<LeadSetting, TranslationKey>> = {
  ecg1Lead: "device.monitorB8.menu.field.ecg1Lead",
  ecg2Lead: "device.monitorB8.menu.field.ecg2Lead",
  ecg3Lead: "device.monitorB8.menu.field.ecg3Lead",
};

function leadControl(setting: LeadSetting, row: number, scene: MenuScene): ChoiceControl {
  return choiceControl(
    "list",
    setting,
    { x: LEFT_COLUMN_X, row },
    entryOf(LEAD_FIELD_KEYS, setting),
    plainChoices(leadChoicesOf(setting, scene)),
    { enabled: leadSettingEnabled(setting, scene) },
  );
}

/** The `ECG` tab `Setup` for a scene (B8-ECG-051): the left column in the rows 0 to 3, 5 and 6, the right column in the rows 0, 1 and 3 to 6; the rows 4 (left) and 2 (right) stay empty. */
function setupTab(scene: MenuScene): ReturnType<typeof tabOf> {
  return tabOf("setup", "device.monitorB8.menu.tab.setup", [
    ...LEAD_SETTINGS.map((setting, row) => leadControl(setting, row, scene)),
    choiceControl(
      "list",
      "vaLeadPosition",
      { x: LEFT_COLUMN_X, row: 3 },
      "device.monitorB8.menu.field.vaLeadPosition",
      plainChoices(["V1"]),
      { notice: true },
    ),
    buttonControl(
      "updateLeadSet",
      { x: LEFT_COLUMN_X, row: 5 },
      "device.monitorB8.menu.button.updateLeadSet",
      {
        enabled: false,
        chevron: false,
      },
    ),
    buttonControl(
      "ecgSource",
      { x: LEFT_COLUMN_X, row: 6 },
      "device.monitorB8.menu.button.ecgSource",
    ),
    beatVolumeControl(RIGHT_COLUMN_X, 0),
    beatSourceControl(RIGHT_COLUMN_X, 1),
    choiceControl(
      "list",
      "size",
      { x: RIGHT_COLUMN_X, row: 3 },
      "device.monitorB8.menu.field.size",
      plainChoices(ECG_SIZES),
    ),
    hemoSweepControl(RIGHT_COLUMN_X, 4),
    buttonControl(
      "twelveLeadAnalysis",
      { x: RIGHT_COLUMN_X, row: 5 },
      "device.monitorB8.menu.button.ecgTwelveLeadAnalysis",
      {
        outcome: { kind: "event", event: { type: "twelveLead.open" } },
      },
    ),
    buttonControl(
      "allEcgWaveforms",
      { x: RIGHT_COLUMN_X, row: 6 },
      "device.monitorB8.menu.button.allEcgWaveforms",
    ),
  ]);
}

function valuesOf(settings: MonitorB8SetupProfile, scene: MenuScene): PanelValues {
  const leads = LEAD_SETTINGS.map((setting): readonly [string, number] => [
    setting,
    indexIn(leadChoicesOf(setting, scene), leadOf(settings, setting)),
  ]);
  return valuesOfEntries([
    ...leads,
    ["vaLeadPosition", 0],
    ["size", indexIn(ECG_SIZES, settings.ecg.size)],
    ...sharedValues(settings),
  ]);
}

function withLead(
  settings: MonitorB8SetupProfile,
  setting: LeadSetting,
  lead: LeadName,
): MonitorB8SetupProfile {
  const { ecg } = settings;
  switch (setting) {
    case "ecg1Lead":
      return { ...settings, ecg: { ...ecg, ecg1Lead: lead } };
    case "ecg2Lead":
      return { ...settings, ecg: { ...ecg, ecg2Lead: lead } };
    case "ecg3Lead":
      return { ...settings, ecg: { ...ecg, ecg3Lead: lead } };
  }
}

function applyLead(
  settings: MonitorB8SetupProfile,
  setting: LeadSetting,
  value: number,
  scene: MenuScene,
): ValueOutcome | undefined {
  const lead = leadChoicesOf(setting, scene).at(value);
  return lead === undefined ? undefined : changed(withLead(settings, setting, lead));
}

function apply(
  settings: MonitorB8SetupProfile,
  change: ValueChange,
  scene: MenuScene,
): ValueOutcome {
  const setting = LEAD_SETTINGS.find((name) => name === change.control);
  if (setting !== undefined) {
    return applyLead(settings, setting, change.value, scene) ?? changed(settings);
  }
  if (change.control === "size") {
    const size = ECG_SIZES.at(change.value);
    return size === undefined
      ? changed(settings)
      : changed({ ...settings, ecg: { ...settings.ecg, size } });
  }
  return applyShared(settings, change) ?? changed(settings);
}

/**
 * The `ECG` menu for a cable (B8-ECG-050 to B8-ECG-056): the submenu tabs `ECG`, `ST`, `QT`,
 * `Arrhythmia` and the tabs `Setup`, `Advanced`, `HR/PR Alarms`, `PVC/SVC Alarms`. `ST`, `QT`,
 * `Arrhythmia`, `Advanced` and `PVC/SVC Alarms` show the Not Implemented notice; `HR/PR Alarms`
 * is the alarm table (B8-ALM-180).
 *
 * @param scene - The cable and the settings in force.
 * @returns The menu.
 */
export function ecgMenuFor(scene: MenuScene): MenuDefinition {
  return menuOf({
    id: "ecg",
    titleKey: "device.monitorB8.menu.title.ecg",
    submenus: [
      submenuOf("ecg", "device.monitorB8.menu.tab.ecg", [
        setupTab(scene),
        tabOf("advanced", "device.monitorB8.menu.tab.advanced", [], true),
        hrPrAlarmsTab(scene),
        tabOf("pvcSvcAlarms", "device.monitorB8.menu.tab.pvcSvcAlarms", [], true),
      ]),
      submenuOf("st", "device.monitorB8.menu.tab.st", [], true),
      submenuOf("qt", "device.monitorB8.menu.tab.qt", [], true),
      submenuOf("arrhythmia", "device.monitorB8.menu.tab.arrhythmia", [], true),
    ],
    valuesOf: withAlarmValues(valuesOf),
    apply: withAlarmApply(apply),
    adapt: ecgMenuFor,
  });
}

/** The `ECG` menu before the first snapshot: no cable (B8-ECG-003). */
export const ECG_MENU: MenuDefinition = ecgMenuFor(NO_CABLE);
