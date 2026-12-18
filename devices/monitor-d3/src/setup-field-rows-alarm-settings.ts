import type { SetupFieldRow } from "./setup-field-row.js";

/** The other leaves of the group alarms (05-alarms, D3-SET-211 to D3-SET-222) and the group sounds (D3-SET-300). */
export const ALARM_SETTING_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "alarms.pauseTime",
    requirementId: "D3-SET-211",
    labelKey: "device.monitorD3.setup.alarms.pauseTime",
  },
  {
    path: "alarms.audioOff",
    requirementId: "D3-SET-212",
    labelKey: "device.monitorD3.setup.alarms.audioOff",
  },
  {
    path: "alarms.volume",
    requirementId: "D3-SET-213",
    labelKey: "device.monitorD3.setup.alarms.volume",
  },
  {
    path: "alarms.reminderTone",
    requirementId: "D3-SET-214",
    labelKey: "device.monitorD3.setup.alarms.reminderTone",
  },
  {
    path: "alarms.reminderVolume",
    requirementId: "D3-SET-215",
    labelKey: "device.monitorD3.setup.alarms.reminderVolume",
  },
  {
    path: "alarms.latching",
    requirementId: "D3-SET-216",
    labelKey: "device.monitorD3.setup.alarms.latching",
  },
  {
    path: "alarms.showLimits",
    requirementId: "D3-SET-217",
    labelKey: "device.monitorD3.setup.alarms.showLimits",
  },
  {
    path: "alarms.ecgLeadOffLevel",
    requirementId: "D3-SET-218",
    labelKey: "device.monitorD3.setup.alarms.ecgLeadOffLevel",
  },
  {
    path: "alarms.spo2SensorOffLevel",
    requirementId: "D3-SET-219",
    labelKey: "device.monitorD3.setup.alarms.spo2SensorOffLevel",
  },
  {
    path: "alarms.toneIntervalHighS",
    requirementId: "D3-SET-220",
    labelKey: "device.monitorD3.setup.alarms.toneIntervalHighS",
  },
  {
    path: "alarms.toneIntervalMediumS",
    requirementId: "D3-SET-221",
    labelKey: "device.monitorD3.setup.alarms.toneIntervalMediumS",
  },
  {
    path: "alarms.toneIntervalLowS",
    requirementId: "D3-SET-222",
    labelKey: "device.monitorD3.setup.alarms.toneIntervalLowS",
  },
  {
    path: "sounds.keyVolume",
    requirementId: "D3-SET-300",
    labelKey: "device.monitorD3.setup.sounds.keyVolume",
  },
];
