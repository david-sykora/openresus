import { withLeadSet } from "../monitoring/ecg-settings.js";
import { noticeLeaf, runItem, submenuItem } from "./menu-items.js";
import { PARA_ALARM_ECG_MENU } from "./para-alarm-menu.js";
import { ECG_SETUP_MENU } from "./shell-menus.js";

import type { LeadSetting } from "../ecg-lead-table.js";
import type { MonitorD3Event } from "../machine/events.js";
import type { EcgSettings, EcgSweep } from "../monitoring/ecg-settings.js";
import type { DropDownItem, MenuDefinition, MenuView } from "./menu-types.js";

/**
 * The ECG menus of 04 as menu definitions (D3-ECG-090 to D3-ECG-104): `ECG Setup` with `Arrhythmia`,
 * `Arrh. Threshold` and the ECG `Others` panel. Every choice applies at once and the menu stays
 * open (D3-ECG-101); a change goes through the one event that replaces the trainee settings
 * (D3-PWR-091).
 */

/** The ids of the ECG panels (the id of `ECG Setup` is the one of the shell, `ecgSetup`). */
export const ARRHYTHMIA_MENU = "arrhythmia";
export const ARRH_THRESHOLD_MENU = "arrhThreshold";
export const ECG_OTHERS_MENU = "ecgOthers";

/** The sweep speeds of the ECG rows in the order of the list (D3-ECG-026). */
const SWEEPS: readonly EcgSweep[] = [6.25, 12.5, 25, 50];

/** The event that replaces the ECG settings of the trainee settings. */
export function ecgSettingsEvent(view: MenuView, ecg: EcgSettings): MonitorD3Event {
  return { type: "trainee.settingsChanged", settings: { ...view.settings, ecg } };
}

/** Whether a word is one of the sweep speeds. */
function isSweep(value: string | number): value is EcgSweep {
  return SWEEPS.some((sweep) => sweep === value);
}

/** Whether a word is one of the lead sets. */
function isLeadSetting(value: string | number): value is LeadSetting {
  return value === "threeLead" || value === "fiveLead";
}

/** `Sweep` (D3-ECG-026, D3-ECG-101): the four speeds; a choice applies at once. */
const SWEEP_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "sweep",
  column: 0,
  row: 0,
  label: "device.monitorD3.menu.ecgSetup.sweep",
  choices: [
    { value: 6.25, label: "device.monitorD3.setup.choices.sweep.6p25" },
    { value: 12.5, label: "device.monitorD3.setup.choices.sweep.12p5" },
    { value: 25, label: "device.monitorD3.setup.choices.sweep.25" },
    { value: 50, label: "device.monitorD3.setup.choices.sweep.50" },
  ],
  current: (view) => view.settings.ecg.sweepMmPerS,
  apply: (view, value) =>
    ecgSettingsEvent(
      view,
      isSweep(value) ? { ...view.settings.ecg, sweepMmPerS: value } : view.settings.ecg,
    ),
};

/** `Cascade` (D3-ECG-102): `Off`; choosing `On` shows the notice and the value stays `Off`. */
const CASCADE_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "cascade",
  column: 0,
  row: 1,
  label: "device.monitorD3.menu.ecgSetup.cascade",
  choices: [
    { value: "off", label: "device.monitorD3.menu.common.off" },
    { value: "on", label: "device.monitorD3.menu.common.on" },
  ],
  current: () => "off",
  apply: (view, value) =>
    value === "on" ? { type: "notice.show" } : ecgSettingsEvent(view, view.settings.ecg),
};

/** `Lead Set` (D3-ECG-002, D3-ECG-012): `3-Lead`, `5-Lead`; a choice applies at once. */
const LEAD_SET_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "leadSet",
  column: 0,
  row: 2,
  label: "device.monitorD3.menu.ecgSetup.leadSet",
  choices: [
    { value: "threeLead", label: "device.monitorD3.setup.choices.leadSet.threeLead" },
    { value: "fiveLead", label: "device.monitorD3.setup.choices.leadSet.fiveLead" },
  ],
  current: (view) => view.settings.ecg.leadSet,
  apply: (view, value) =>
    ecgSettingsEvent(
      view,
      isLeadSetting(value) ? withLeadSet(view.settings.ecg, value) : view.settings.ecg,
    ),
};

/** `ECG Setup` (D3-ECG-100, D3-ECG-101): the drop-downs and `Arrhythmia >>` on the left, `Para. Alarm >>` and `Others >>` on the right. */
export const ECG_SETUP_DEFINITION: MenuDefinition = {
  id: ECG_SETUP_MENU,
  titleKey: "device.monitorD3.menu.ecgSetup.title",
  footer: "exit",
  order: "rows",
  items: [
    SWEEP_ITEM,
    CASCADE_ITEM,
    LEAD_SET_ITEM,
    submenuItem("arrhythmia", 0, 3, "device.monitorD3.menu.ecgSetup.arrhythmia", ARRHYTHMIA_MENU),
    submenuItem("paraAlarm", 1, 0, "device.monitorD3.menu.ecgSetup.paraAlarm", PARA_ALARM_ECG_MENU),
    submenuItem("others", 1, 1, "device.monitorD3.menu.ecgSetup.others", ECG_OTHERS_MENU),
  ],
};

/** `Arrhythmia` (D3-ECG-090 to D3-ECG-092): the switch, `Relearn Arrh.` (the panel stays open), `Arrh. Alarm >>` (notice) and `Arrh. Threshold >>`. */
export const ARRHYTHMIA_DEFINITION: MenuDefinition = {
  id: ARRHYTHMIA_MENU,
  titleKey: "device.monitorD3.menu.arrhythmia.title",
  footer: "previousExit",
  order: "columns",
  items: [
    {
      kind: "dropdown",
      id: "arrhythmia",
      column: 0,
      row: 0,
      label: "device.monitorD3.menu.arrhythmia.arrhythmia",
      choices: [
        { value: "on", label: "device.monitorD3.menu.common.on" },
        { value: "off", label: "device.monitorD3.menu.common.off" },
      ],
      current: (view) => (view.settings.ecg.arrhythmia ? "on" : "off"),
      apply: (view, value) =>
        ecgSettingsEvent(view, { ...view.settings.ecg, arrhythmia: value === "on" }),
    },
    runItem("relearn", 0, 1, "device.monitorD3.menu.arrhythmia.relearn", () => ({
      events: [{ type: "ecg.relearn" }],
      then: "stay",
    })),
    noticeLeaf("arrhAlarm", 0, 2, "device.monitorD3.menu.arrhythmia.arrhAlarm"),
    submenuItem(
      "arrhThreshold",
      0,
      3,
      "device.monitorD3.menu.arrhythmia.arrhThreshold",
      ARRH_THRESHOLD_MENU,
    ),
  ],
};
