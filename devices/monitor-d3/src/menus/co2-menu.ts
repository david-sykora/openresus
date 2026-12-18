import {
  APNEA_TIMES,
  CO2_OPERATING_MODES,
  CO2_SWEEPS,
  scalesOf,
} from "../monitoring/co2-settings.js";
import { CO2_OTHERS_MENU } from "./co2-others-menu.js";
import { submenuItem } from "./menu-items.js";
import { PARA_ALARM_CO2_MENU } from "./para-alarm-menu.js";
import { co2SettingsEvent } from "./settings-events.js";
import { CO2_SETUP_MENU } from "./shell-menus.js";

import type { ApneaTime, Co2OperatingMode, Co2Sweep, Co2Unit } from "../monitoring/co2-settings.js";
import type { DropDownItem, MenuChoice, MenuDefinition } from "./menu-types.js";

/**
 * The menu `CO2 Setup` of 04 as a menu definition (D3-CO2-014): `Sweep`, `Scale`, `Operating Mode`
 * and `Apnea Time` on the left, `Para. Alarm >>` and `Others >>` on the right, `Exit` across the
 * bottom. A choice applies at once and the menu stays open; a change goes through the one event
 * that replaces the trainee settings (D3-PWR-091).
 *
 * The scale list depends on the unit, which only the setup profile sets (D3-CO2-012): the panel
 * engine keeps the list of a field in its definition, so the kPa unit opens the definition
 * {@link CO2_SETUP_KPA_DEFINITION} (the same menu with the kPa list).
 */

/** The id of `CO2 Setup` with the kPa scale list (the same panel as {@link CO2_SETUP_MENU}). */
export const CO2_SETUP_KPA_MENU = "co2SetupKpa";

/** The id of the `CO2 Setup` panel for the unit of the profile in force (D3-CO2-011, D3-CO2-012). */
export function co2SetupMenuOf(unit: Co2Unit): string {
  return unit === "kPa" ? CO2_SETUP_KPA_MENU : CO2_SETUP_MENU;
}

/** Whether a word is one of the capnogram sweep speeds. */
function isCo2Sweep(value: string | number): value is Co2Sweep {
  return CO2_SWEEPS.some((sweep) => sweep === value);
}

/** Whether a word is one of the operating modes. */
function isOperatingMode(value: string | number): value is Co2OperatingMode {
  return CO2_OPERATING_MODES.some((mode) => mode === value);
}

/** Whether a word is one of the apnea times. */
function isApneaTime(value: string | number): value is ApneaTime {
  return APNEA_TIMES.some((time) => time === value);
}

/** `Sweep` of the capnogram (D3-CO2-010): `6.25`, `12.5`, `25 mm/s`; applies at once. */
const SWEEP_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "sweep",
  column: 0,
  row: 0,
  label: "device.monitorD3.menu.co2Setup.sweep",
  choices: [
    { value: 6.25, label: "device.monitorD3.setup.choices.sweep.6p25" },
    { value: 12.5, label: "device.monitorD3.setup.choices.sweep.12p5" },
    { value: 25, label: "device.monitorD3.setup.choices.sweep.25" },
  ],
  current: (view) => view.settings.co2.sweepMmPerS,
  apply: (view, value) =>
    co2SettingsEvent(
      view,
      isCo2Sweep(value) ? { ...view.settings.co2, sweepMmPerS: value } : view.settings.co2,
    ),
};

const SCALE_CHOICES_MMHG: readonly MenuChoice[] = [
  { value: 15, label: "device.monitorD3.setup.choices.scale.15" },
  { value: 20, label: "device.monitorD3.setup.choices.scale.20" },
  { value: 25, label: "device.monitorD3.setup.choices.scale.25" },
  { value: 40, label: "device.monitorD3.setup.choices.scale.40" },
  { value: 50, label: "device.monitorD3.setup.choices.scale.50" },
  { value: 60, label: "device.monitorD3.setup.choices.scale.60" },
  { value: 80, label: "device.monitorD3.setup.choices.scale.80" },
];

const SCALE_CHOICES_KPA: readonly MenuChoice[] = [
  { value: 2, label: "device.monitorD3.setup.choices.scale.kpa2" },
  { value: 2.5, label: "device.monitorD3.setup.choices.scale.kpa2p5" },
  { value: 3.5, label: "device.monitorD3.setup.choices.scale.kpa3p5" },
  { value: 5, label: "device.monitorD3.setup.choices.scale.kpa5" },
  { value: 7, label: "device.monitorD3.setup.choices.scale.kpa7" },
  { value: 8, label: "device.monitorD3.setup.choices.scale.kpa8" },
  { value: 10, label: "device.monitorD3.setup.choices.scale.kpa10" },
];

/** `Scale` (D3-CO2-011): the list of the unit; applies at once. */
function scaleItem(unit: Co2Unit): DropDownItem {
  const scales = scalesOf(unit);
  return {
    kind: "dropdown",
    id: "scale",
    column: 0,
    row: 1,
    label: "device.monitorD3.menu.co2Setup.scale",
    choices: unit === "kPa" ? SCALE_CHOICES_KPA : SCALE_CHOICES_MMHG,
    current: (view) => view.settings.co2.scale,
    apply: (view, value) =>
      co2SettingsEvent(
        view,
        scales.some((scale) => scale === value) && typeof value === "number"
          ? { ...view.settings.co2, scale: value }
          : view.settings.co2,
      ),
  };
}

/** `Operating Mode` (D3-CO2-015): `Measure`, `Standby`; `Measure` runs the start-up again. */
const OPERATING_MODE_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "operatingMode",
  column: 0,
  row: 2,
  label: "device.monitorD3.menu.co2Setup.operatingMode",
  choices: [
    { value: "measure", label: "device.monitorD3.menu.co2Setup.measure" },
    { value: "standby", label: "device.monitorD3.menu.co2Setup.standby" },
  ],
  current: (view) => view.settings.co2.operatingMode,
  apply: (view, value) =>
    co2SettingsEvent(
      view,
      isOperatingMode(value) ? { ...view.settings.co2, operatingMode: value } : view.settings.co2,
    ),
};

/** `Apnea Time` (D3-CO2-016): `10 s` to `40 s` in steps of 5 s. */
const APNEA_TIME_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "apneaTime",
  column: 0,
  row: 3,
  label: "device.monitorD3.menu.co2Setup.apneaTime",
  choices: [
    { value: 10, label: "device.monitorD3.setup.choices.seconds.10" },
    { value: 15, label: "device.monitorD3.setup.choices.seconds.15" },
    { value: 20, label: "device.monitorD3.setup.choices.seconds.20" },
    { value: 25, label: "device.monitorD3.setup.choices.seconds.25" },
    { value: 30, label: "device.monitorD3.setup.choices.seconds.30" },
    { value: 35, label: "device.monitorD3.setup.choices.seconds.35" },
    { value: 40, label: "device.monitorD3.setup.choices.seconds.40" },
  ],
  current: (view) => view.settings.co2.apneaTimeS,
  apply: (view, value) =>
    co2SettingsEvent(
      view,
      isApneaTime(value) ? { ...view.settings.co2, apneaTimeS: value } : view.settings.co2,
    ),
};

/** `CO2 Setup` of a unit (D3-CO2-014). */
function co2SetupDefinition(id: string, unit: Co2Unit): MenuDefinition {
  return {
    id,
    titleKey: "device.monitorD3.menu.co2Setup.title",
    footer: "exit",
    order: "rows",
    items: [
      SWEEP_ITEM,
      scaleItem(unit),
      OPERATING_MODE_ITEM,
      APNEA_TIME_ITEM,
      submenuItem(
        "paraAlarm",
        1,
        0,
        "device.monitorD3.menu.co2Setup.paraAlarm",
        PARA_ALARM_CO2_MENU,
      ),
      submenuItem("others", 1, 1, "device.monitorD3.menu.co2Setup.others", CO2_OTHERS_MENU),
    ],
  };
}

/** `CO2 Setup` with the mmHg scale list. */
export const CO2_SETUP_DEFINITION: MenuDefinition = co2SetupDefinition(CO2_SETUP_MENU, "mmHg");

/** `CO2 Setup` with the kPa scale list. */
export const CO2_SETUP_KPA_DEFINITION: MenuDefinition = co2SetupDefinition(
  CO2_SETUP_KPA_MENU,
  "kPa",
);
