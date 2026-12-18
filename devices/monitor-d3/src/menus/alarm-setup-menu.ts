import {
  withEcgLeadOffLevel,
  withSpo2SensorOffLevel,
  minimumVolumeOf,
  MAX_ALARM_VOLUME,
} from "../alarm/alarm-settings-update.js";
import { ARRH_THRESHOLD_MENU } from "./ecg-setup-menu.js";
import { ALARM_SETUP_MENU } from "./main-menu.js";
import { noticeLeaf, submenuItem } from "./menu-items.js";
import { PARA_ALARM_MENU } from "./para-alarm-menu.js";
import { alarmSettingsEvent } from "./settings-events.js";

import type { AlarmLevel } from "../alarm/alarm-catalogue.js";
import type { DropDownItem, MenuDefinition, NumericItem } from "./menu-types.js";

/** Whether a choice of the lead-off level lists is one of the three levels. */
function isLevel(value: string | number): value is AlarmLevel {
  return value === "high" || value === "medium" || value === "low";
}

const LEVEL_CHOICES: DropDownItem["choices"] = [
  { value: "high", label: "device.monitorD3.setup.choices.level.high" },
  { value: "medium", label: "device.monitorD3.setup.choices.level.med" },
  { value: "low", label: "device.monitorD3.setup.choices.level.low" },
];

/**
 * `Alm Volume` (D3-ALM-150, D3-ALM-152): the session alarm volume, 1 to 10 with `alarms.audioOff`
 * `Disabled` and 0 to 10 with `Enabled`; each detent applies it, which plays no preview (D3-ALM-151);
 * greyed while the alarms are off.
 */
const VOLUME_ITEM: NumericItem = {
  kind: "numeric",
  id: "almVolume",
  column: 0,
  row: 0,
  label: "device.monitorD3.menu.alarmSetup.almVolume",
  min: 0,
  max: MAX_ALARM_VOLUME,
  step: 1,
  applyAtEachDetent: true,
  disabled: (view) => view.alarmsOff,
  bounds: (view) => ({ min: minimumVolumeOf(view.settings.alarms), max: MAX_ALARM_VOLUME }),
  current: (view) => view.settings.alarms.volume,
  apply: (_view, value) => ({ type: "alarm.volumeSet", volume: value }),
};

/** `ECGLeadOff Lev.` (D3-ALM-181): `High`, `Med`, `Low`; the session level of `ECG Lead Off`. */
const ECG_LEAD_OFF_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "ecgLeadOffLevel",
  column: 0,
  row: 1,
  label: "device.monitorD3.menu.alarmSetup.ecgLeadOffLev",
  choices: LEVEL_CHOICES,
  current: (view) => view.settings.alarms.ecgLeadOffLevel,
  apply: (view, value) =>
    alarmSettingsEvent(
      view,
      isLevel(value) ? withEcgLeadOffLevel(view.settings.alarms, value) : view.settings.alarms,
    ),
};

/** `SpO2SensorOff Lev.` (D3-ALM-181): `High`, `Med`, `Low`; the session level of `SpO2 Sensor Off`. */
const SPO2_SENSOR_OFF_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "spo2SensorOffLevel",
  column: 0,
  row: 2,
  label: "device.monitorD3.menu.alarmSetup.spo2SensorOffLev",
  choices: LEVEL_CHOICES,
  current: (view) => view.settings.alarms.spo2SensorOffLevel,
  apply: (view, value) =>
    alarmSettingsEvent(
      view,
      isLevel(value) ? withSpo2SensorOffLevel(view.settings.alarms, value) : view.settings.alarms,
    ),
};

/**
 * `Alarm Setup` (D3-ALM-180 to D3-ALM-183, OQ-2229): the three fields down the left column, `Para.
 * Alarm >>`, `Arrh. Alarm >>` (the notice) and `Arrh. Threshold >>` down the right one, `Previous
 * Menu` and `Exit`; the knob goes down the left column, then down the right one.
 */
export const ALARM_SETUP_DEFINITION: MenuDefinition = {
  id: ALARM_SETUP_MENU,
  titleKey: "device.monitorD3.menu.alarmSetup.title",
  footer: "previousExit",
  order: "columns",
  items: [
    VOLUME_ITEM,
    ECG_LEAD_OFF_ITEM,
    SPO2_SENSOR_OFF_ITEM,
    submenuItem("paraAlarm", 1, 0, "device.monitorD3.menu.alarmSetup.paraAlarm", PARA_ALARM_MENU),
    noticeLeaf("arrhAlarm", 1, 1, "device.monitorD3.menu.alarmSetup.arrhAlarm"),
    submenuItem(
      "arrhThreshold",
      1,
      2,
      "device.monitorD3.menu.alarmSetup.arrhThreshold",
      ARRH_THRESHOLD_MENU,
    ),
  ],
};
