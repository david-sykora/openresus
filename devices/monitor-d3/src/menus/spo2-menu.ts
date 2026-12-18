import { PLETH_SWEEPS, SENSITIVITIES } from "../monitoring/spo2-settings.js";
import { QRS_VOLUME_ITEM } from "./ecg-others-menu.js";
import { submenuItem } from "./menu-items.js";
import { PARA_ALARM_PR_MENU, PARA_ALARM_SPO2_MENU } from "./para-alarm-menu.js";
import { spo2SettingsEvent } from "./settings-events.js";
import { PR_SETUP_MENU, SPO2_SETUP_MENU } from "./shell-menus.js";

import type { PlethSweep, Sensitivity } from "../monitoring/spo2-settings.js";
import type { DropDownItem, MenuDefinition } from "./menu-types.js";

/**
 * The menus `SpO2 Setup` and `PR Setup` of 04 as menu definitions (D3-SPO-020 to D3-SPO-023). Every
 * choice applies at once and the menu stays open; a change goes through the one event that replaces
 * the trainee settings (D3-PWR-091).
 */

/** Whether a word is one of the pleth sweep speeds. */
function isPlethSweep(value: string | number): value is PlethSweep {
  return PLETH_SWEEPS.some((sweep) => sweep === value);
}

/** Whether a word is one of the sensitivities. */
function isSensitivity(value: string | number): value is Sensitivity {
  return SENSITIVITIES.some((level) => level === value);
}

/** `Sweep` of the pleth (D3-SPO-010): `12.5 mm/s`, `25 mm/s`; applies at once. */
const SWEEP_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "sweep",
  column: 0,
  row: 0,
  label: "device.monitorD3.menu.spo2Setup.sweep",
  choices: [
    { value: 12.5, label: "device.monitorD3.setup.choices.sweep.12p5" },
    { value: 25, label: "device.monitorD3.setup.choices.sweep.25" },
  ],
  current: (view) => view.settings.spo2.sweepMmPerS,
  apply: (view, value) =>
    spo2SettingsEvent(
      view,
      isPlethSweep(value) ? { ...view.settings.spo2, sweepMmPerS: value } : view.settings.spo2,
    ),
};

/** `Sensitivity` (D3-SPO-021): `High`, `Med`, `Low`; applies from the next sample. */
const SENSITIVITY_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "sensitivity",
  column: 0,
  row: 1,
  label: "device.monitorD3.menu.spo2Setup.sensitivity",
  choices: [
    { value: "high", label: "device.monitorD3.setup.choices.level.high" },
    { value: "med", label: "device.monitorD3.setup.choices.level.med" },
    { value: "low", label: "device.monitorD3.setup.choices.level.low" },
  ],
  current: (view) => view.settings.spo2.sensitivity,
  apply: (view, value) =>
    spo2SettingsEvent(
      view,
      isSensitivity(value) ? { ...view.settings.spo2, sensitivity: value } : view.settings.spo2,
    ),
};

/** `NIBP Simul` (D3-SPO-022): `On`, `Off`; the alarm system reads it. */
const NIBP_SIMUL_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "nibpSimul",
  column: 0,
  row: 2,
  label: "device.monitorD3.menu.spo2Setup.nibpSimul",
  choices: [
    { value: "on", label: "device.monitorD3.menu.common.on" },
    { value: "off", label: "device.monitorD3.menu.common.off" },
  ],
  current: (view) => (view.settings.spo2.nibpSimul ? "on" : "off"),
  apply: (view, value) =>
    spo2SettingsEvent(view, { ...view.settings.spo2, nibpSimul: value === "on" }),
};

/** `SpO2 Setup` (D3-SPO-020): the three drop-downs on the left, `Para. Alarm >>` on the right, `Exit`. */
export const SPO2_SETUP_DEFINITION: MenuDefinition = {
  id: SPO2_SETUP_MENU,
  titleKey: "device.monitorD3.menu.spo2Setup.title",
  footer: "exit",
  order: "rows",
  items: [
    SWEEP_ITEM,
    SENSITIVITY_ITEM,
    NIBP_SIMUL_ITEM,
    submenuItem(
      "paraAlarm",
      1,
      0,
      "device.monitorD3.menu.spo2Setup.paraAlarm",
      PARA_ALARM_SPO2_MENU,
    ),
  ],
};

/** `PR Setup` (D3-SPO-023): `Para. Alarm >>` and `QRS Volume` (the setting of the ECG `Others` panel, D3-ECG-070), `Exit`. */
export const PR_SETUP_DEFINITION: MenuDefinition = {
  id: PR_SETUP_MENU,
  titleKey: "device.monitorD3.menu.prSetup.title",
  footer: "exit",
  order: "columns",
  items: [
    submenuItem("paraAlarm", 0, 0, "device.monitorD3.menu.prSetup.paraAlarm", PARA_ALARM_PR_MENU),
    { ...QRS_VOLUME_ITEM, label: "device.monitorD3.menu.prSetup.qrsVolume" },
  ],
};
