import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { spo2AlarmsTab } from "./alarm-column-tabs.js";
import { withAlarmApply, withAlarmValues } from "./alarm-controls.js";
import {
  checkboxControl,
  choiceControl,
  menuOf,
  radioControl,
  submenuOf,
  tabOf,
} from "./controls.js";
import { IDLE_MENU_SCENE } from "./idle-scene.js";
import {
  LEFT_COLUMN_X,
  RIGHT_COLUMN_X,
  changed,
  indexIn,
  noticeOnly,
  plainChoices,
  valuesOfEntries,
} from "./menu-values.js";
import {
  applyShared,
  beatSourceControl,
  beatVolumeControl,
  hemoSweepControl,
  primaryHrSourceControl,
  sharedValues,
} from "./shared-controls.js";

import type {
  ChoiceText,
  MenuDefinition,
  MenuScene,
  PanelValues,
  ValueChange,
  ValueOutcome,
} from "./menu-definition.js";

type Spo2Settings = MonitorB8SetupProfile["spo2"];

/** The sizes of the pleth (B8-SPO-022). */
export const SPO2_SIZES: readonly Spo2Settings["size"][] = ["1x", "2x", "4x", "8x"];

/** The values of `Averaging` in seconds (B8-SPO-024). */
export const SPO2_AVERAGINGS_S: readonly Spo2Settings["averagingS"][] = [2, 4, 8, 10, 12, 14, 16];

/** The choices of `Variable Beat Tone Source`; the second one shows the notice (B8-SPO-027). */
const VARIABLE_BEAT_CHOICES: readonly ChoiceText[] = [
  { kind: "key", key: "device.monitorB8.menu.choice.spo2" },
  { kind: "key", key: "device.monitorB8.menu.choice.spo2Second" },
  { kind: "key", key: "device.monitorB8.menu.choice.off" },
];

/** The index of `SpO2(2)` in the list of `Variable Beat Tone Source` (B8-SPO-027). */
const VARIABLE_BEAT_SECOND_INDEX = 1;

/** The option of the radio button `Maximum` in the group `Sensitivity` (B8-SPO-025). */
const SENSITIVITY_MAXIMUM = 1;

function variableBeatIndex(source: Spo2Settings["variableBeatToneSource"]): number {
  return source === "spo2" ? 0 : 2;
}

function setupControls(): ReturnType<typeof tabOf> {
  return tabOf("setup", "device.monitorB8.menu.tab.setup", [
    choiceControl(
      "list",
      "size",
      { x: LEFT_COLUMN_X, row: 0 },
      "device.monitorB8.menu.field.size",
      plainChoices(SPO2_SIZES),
    ),
    hemoSweepControl(LEFT_COLUMN_X, 1),
    primaryHrSourceControl(LEFT_COLUMN_X, 2),
    checkboxControl(
      "showPulseRate",
      { x: LEFT_COLUMN_X, row: 3 },
      "device.monitorB8.menu.field.showPulseRate",
    ),
    choiceControl(
      "list",
      "averaging",
      { x: LEFT_COLUMN_X, row: 4 },
      "device.monitorB8.menu.field.averaging",
      plainChoices(SPO2_AVERAGINGS_S.map((seconds) => `${String(seconds)} s`)),
    ),
    radioControl(
      "sensitivityNormal",
      { x: LEFT_COLUMN_X, row: 5 },
      "device.monitorB8.menu.choice.normal",
      "sensitivity",
      0,
      "device.monitorB8.menu.field.sensitivity",
    ),
    radioControl(
      "sensitivityMaximum",
      { x: LEFT_COLUMN_X, row: 6 },
      "device.monitorB8.menu.choice.maximum",
      "sensitivity",
      SENSITIVITY_MAXIMUM,
    ),
    beatVolumeControl(RIGHT_COLUMN_X, 0),
    beatSourceControl(RIGHT_COLUMN_X, 1),
    choiceControl(
      "list",
      "variableBeatToneSource",
      { x: RIGHT_COLUMN_X, row: 2 },
      "device.monitorB8.menu.field.variableBeatToneSource",
      VARIABLE_BEAT_CHOICES,
    ),
  ]);
}

function valuesOf(settings: MonitorB8SetupProfile): PanelValues {
  const { spo2 } = settings;
  return valuesOfEntries([
    ["size", indexIn(SPO2_SIZES, spo2.size)],
    ["showPulseRate", spo2.showPulseRate ? 1 : 0],
    ["averaging", indexIn(SPO2_AVERAGINGS_S, spo2.averagingS)],
    ["sensitivity", 0],
    ["variableBeatToneSource", variableBeatIndex(spo2.variableBeatToneSource)],
    ...sharedValues(settings),
  ]);
}

function withSpo2(settings: MonitorB8SetupProfile, spo2: Partial<Spo2Settings>): ValueOutcome {
  return changed({ ...settings, spo2: { ...settings.spo2, ...spo2 } });
}

/** `Variable Beat Tone Source`: `SpO2(2)` shows the notice and keeps the value (B8-SPO-027). */
function applyVariableBeat(settings: MonitorB8SetupProfile, value: number): ValueOutcome {
  if (value === VARIABLE_BEAT_SECOND_INDEX) {
    return noticeOnly(settings);
  }
  return withSpo2(settings, { variableBeatToneSource: value === 0 ? "spo2" : "off" });
}

/** The lists `Size` and `Averaging` and the check box `Show Pulse Rate` (B8-SPO-022 to B8-SPO-024). */
function applyDisplay(settings: MonitorB8SetupProfile, change: ValueChange): ValueOutcome {
  const { value } = change;
  const size = change.control === "size" ? SPO2_SIZES.at(value) : undefined;
  const averagingS = change.control === "averaging" ? SPO2_AVERAGINGS_S.at(value) : undefined;
  if (size !== undefined) {
    return withSpo2(settings, { size });
  }
  if (averagingS !== undefined) {
    return withSpo2(settings, { averagingS });
  }
  return change.control === "showPulseRate"
    ? withSpo2(settings, { showPulseRate: value !== 0 })
    : changed(settings);
}

function apply(settings: MonitorB8SetupProfile, change: ValueChange): ValueOutcome {
  switch (change.control) {
    case "sensitivity":
      return change.value === SENSITIVITY_MAXIMUM ? noticeOnly(settings) : changed(settings);
    case "variableBeatToneSource":
      return applyVariableBeat(settings, change.value);
    case "size":
    case "averaging":
    case "showPulseRate":
      return applyDisplay(settings, change);
    default:
      return applyShared(settings, change) ?? changed(settings);
  }
}

/**
 * The `SpO2` menu (B8-SPO-020 to B8-SPO-028): the submenu tabs `SpO2` and `SpO2(2)` (the notice) and
 * the tabs `Setup` and `Alarms` (B8-ALM-182). `Sensitivity` `Maximum` and
 * `Variable Beat Tone Source` `SpO2(2)` show the Not Implemented notice and keep the value.
 */
export function spo2MenuFor(scene: MenuScene): MenuDefinition {
  return menuOf({
    id: "spo2",
    titleKey: "device.monitorB8.menu.title.spo2",
    submenus: [
      submenuOf("spo2", "device.monitorB8.menu.tab.spo2", [setupControls(), spo2AlarmsTab(scene)]),
      submenuOf("spo2Second", "device.monitorB8.menu.tab.spo2Second", [], true),
    ],
    valuesOf: withAlarmValues(valuesOf),
    apply: withAlarmApply(apply),
    adapt: spo2MenuFor,
  });
}

/** The `SpO2` menu before the first scene. */
export const SPO2_MENU: MenuDefinition = spo2MenuFor(IDLE_MENU_SCENE);
