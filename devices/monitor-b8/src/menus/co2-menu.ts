import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { co2AlarmsTab } from "./alarm-column-tabs.js";
import { withAlarmApply, withAlarmValues } from "./alarm-controls.js";
import { choiceControl, menuOf, submenuOf, tabOf } from "./controls.js";
import { IDLE_MENU_SCENE } from "./idle-scene.js";
import {
  LEFT_COLUMN_X,
  changed,
  indexIn,
  noticeOnly,
  plainChoices,
  valuesOfEntries,
} from "./menu-values.js";
import { speedText } from "./shared-controls.js";

import type {
  MenuDefinition,
  MenuScene,
  PanelValues,
  ValueChange,
  ValueOutcome,
} from "./menu-definition.js";

type Co2Settings = MonitorB8SetupProfile["co2"];

/** The upper ends of the CO2 scale in mmHg (B8-CO2-006). */
export const CO2_SCALES_MAX_MMHG: readonly Co2Settings["scaleMaxMmHg"][] = [50, 75, 100];

/** The values of `CO2 Sweep Speed` in mm/s (B8-CO2-007). */
export const CO2_SWEEP_SPEEDS: readonly Co2Settings["sweepSpeedMmPerS"][] = [
  0.625, 6.25, 12.5, 25, 50,
];

/** The values of `Show with EtCO2`; `FiO2` shows the notice (B8-CO2-015). */
const SHOW_WITH_ETCO2: readonly string[] = ["FiCO2", "FiO2"];

/** The index of `FiO2` in `Show with EtCO2` (B8-CO2-015). */
const SHOW_FIO2_INDEX = 1;

const SETUP_TAB = tabOf("setup", "device.monitorB8.menu.tab.setup", [
  choiceControl(
    "list",
    "scale",
    { x: LEFT_COLUMN_X, row: 0 },
    "device.monitorB8.menu.field.scale",
    plainChoices(CO2_SCALES_MAX_MMHG.map((max) => `0 - ${String(max)}`)),
  ),
  choiceControl(
    "list",
    "co2SweepSpeed",
    { x: LEFT_COLUMN_X, row: 1 },
    "device.monitorB8.menu.field.co2SweepSpeed",
    plainChoices(CO2_SWEEP_SPEEDS.map(speedText)),
  ),
  choiceControl(
    "list",
    "showWithEtco2",
    { x: LEFT_COLUMN_X, row: 2 },
    "device.monitorB8.menu.field.showWithEtco2",
    plainChoices(SHOW_WITH_ETCO2),
  ),
  choiceControl(
    "list",
    "fio2Level",
    { x: LEFT_COLUMN_X, row: 3 },
    "device.monitorB8.menu.field.fio2Level",
    [],
    { notice: true },
  ),
  choiceControl(
    "list",
    "n2oLevel",
    { x: LEFT_COLUMN_X, row: 4 },
    "device.monitorB8.menu.field.n2oLevel",
    [],
    { notice: true },
  ),
]);

function valuesOf(settings: MonitorB8SetupProfile): PanelValues {
  return valuesOfEntries([
    ["scale", indexIn(CO2_SCALES_MAX_MMHG, settings.co2.scaleMaxMmHg)],
    ["co2SweepSpeed", indexIn(CO2_SWEEP_SPEEDS, settings.co2.sweepSpeedMmPerS)],
    ["showWithEtco2", 0],
  ]);
}

function apply(settings: MonitorB8SetupProfile, change: ValueChange): ValueOutcome {
  const { value } = change;
  switch (change.control) {
    case "scale": {
      const scaleMaxMmHg = CO2_SCALES_MAX_MMHG.at(value);
      return scaleMaxMmHg === undefined
        ? changed(settings)
        : changed({ ...settings, co2: { ...settings.co2, scaleMaxMmHg } });
    }
    case "co2SweepSpeed": {
      const sweepSpeedMmPerS = CO2_SWEEP_SPEEDS.at(value);
      return sweepSpeedMmPerS === undefined
        ? changed(settings)
        : changed({ ...settings, co2: { ...settings.co2, sweepSpeedMmPerS } });
    }
    case "showWithEtco2":
      return value === SHOW_FIO2_INDEX ? noticeOnly(settings) : changed(settings);
    default:
      return changed(settings);
  }
}

/**
 * The `Airway Gas` menu (B8-CO2-014, B8-CO2-015): the submenu tab `CO2` with the tabs `Setup` and
 * `Alarms` (B8-ALM-184). `Show with EtCO2` `FiO2`, `FiO2 level` and `N2O level` show
 * the Not Implemented notice.
 */
export function co2MenuFor(scene: MenuScene): MenuDefinition {
  return menuOf({
    id: "co2",
    titleKey: "device.monitorB8.menu.title.co2",
    submenus: [submenuOf("co2", "device.monitorB8.menu.tab.co2", [SETUP_TAB, co2AlarmsTab(scene)])],
    valuesOf: withAlarmValues(valuesOf),
    apply: withAlarmApply(apply),
    adapt: co2MenuFor,
  });
}

/** The `Airway Gas` menu before the first scene. */
export const CO2_MENU: MenuDefinition = co2MenuFor(IDLE_MENU_SCENE);
