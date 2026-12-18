import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { temperatureAlarmsTab } from "./alarm-column-tabs.js";
import { withAlarmApply, withAlarmValues } from "./alarm-controls.js";
import { choiceControl, menuOf, radioControl, submenuOf, tabOf } from "./controls.js";
import { IDLE_MENU_SCENE } from "./idle-scene.js";
import { LEFT_COLUMN_X, changed, indexIn, plainChoices, valuesOfEntries } from "./menu-values.js";

import type {
  MenuDefinition,
  MenuScene,
  PanelValues,
  ValueChange,
  ValueOutcome,
} from "./menu-definition.js";

/** The labels of the temperature window in the order of the list (B8-TMP-007). */
export const TEMPERATURE_LABELS: readonly MonitorB8SetupProfile["temperature"]["label"][] = [
  "T1",
  "Eso",
  "Naso",
  "Tymp",
  "Rect",
  "Axil",
  "Skin",
  "AirW",
  "Room",
  "Myo",
  "Core",
  "Surf",
  "Blad",
];

/** The option of the radio button `Off` in the group `Measurement` (B8-TMP-005). */
const MEASUREMENT_OFF = 1;

const SETUP_TAB = tabOf("setup", "device.monitorB8.menu.tab.setup", [
  radioControl(
    "measurementOn",
    { x: LEFT_COLUMN_X, row: 0 },
    "device.monitorB8.menu.choice.on",
    "measurement",
    0,
    "device.monitorB8.menu.field.measurement",
  ),
  radioControl(
    "measurementOff",
    { x: LEFT_COLUMN_X, row: 1 },
    "device.monitorB8.menu.choice.off",
    "measurement",
    MEASUREMENT_OFF,
  ),
  choiceControl(
    "list",
    "label",
    { x: LEFT_COLUMN_X, row: 2 },
    "device.monitorB8.menu.field.label",
    plainChoices(TEMPERATURE_LABELS),
  ),
]);

function valuesOf(settings: MonitorB8SetupProfile): PanelValues {
  return valuesOfEntries([
    ["measurement", settings.temperature.measurement ? 0 : MEASUREMENT_OFF],
    ["label", indexIn(TEMPERATURE_LABELS, settings.temperature.label)],
  ]);
}

function apply(settings: MonitorB8SetupProfile, change: ValueChange): ValueOutcome {
  const { temperature } = settings;
  if (change.control === "measurement") {
    return changed({
      ...settings,
      temperature: { ...temperature, measurement: change.value !== MEASUREMENT_OFF },
    });
  }
  const label = change.control === "label" ? TEMPERATURE_LABELS.at(change.value) : undefined;
  return label === undefined
    ? changed(settings)
    : changed({ ...settings, temperature: { ...temperature, label } });
}

/**
 * The `Temperature` menu (B8-TMP-006, B8-TMP-007): the submenu tabs `T1` and `T2` (the notice) and
 * the tabs `Setup` and `Alarms` (B8-ALM-185). `Setup` has `Measurement` `On` and
 * `Off` (OQ-1436) and the list `Label`.
 */
export function temperatureMenuFor(scene: MenuScene): MenuDefinition {
  return menuOf({
    id: "temperature",
    titleKey: "device.monitorB8.menu.title.temperature",
    submenus: [
      submenuOf("t1", "device.monitorB8.menu.tab.t1", [SETUP_TAB, temperatureAlarmsTab(scene)]),
      submenuOf("t2", "device.monitorB8.menu.tab.t2", [], true),
    ],
    valuesOf: withAlarmValues(valuesOf),
    apply: withAlarmApply(apply),
    adapt: temperatureMenuFor,
  });
}

/** The `Temperature` menu before the first scene. */
export const TEMPERATURE_MENU: MenuDefinition = temperatureMenuFor(IDLE_MENU_SCENE);
