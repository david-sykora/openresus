import type { SetupFieldRow } from "./setup-field-row.js";

/** Leaves of the group alarms up to the systolic NIBP row: the status indicator (D3-SET-035) and the limit rows HR, PR, SpO2 (with its desaturation limit) and NIBP-Sys (05-alarms, D3-SET-200 to D3-SET-204); a limit row is several leaves with one requirement. */
export const LIMIT_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "alarms.noBatteryStatusIndicator",
    requirementId: "D3-SET-035",
    labelKey: "device.monitorD3.setup.alarms.noBatteryStatusIndicator",
  },
  {
    path: "alarms.hr.enabled",
    requirementId: "D3-SET-200",
    labelKey: "device.monitorD3.setup.alarms.hr.enabled",
  },
  {
    path: "alarms.hr.level",
    requirementId: "D3-SET-200",
    labelKey: "device.monitorD3.setup.alarms.hr.level",
  },
  {
    path: "alarms.hr.adu.high",
    requirementId: "D3-SET-200",
    labelKey: "device.monitorD3.setup.alarms.hr.adu.high",
  },
  {
    path: "alarms.hr.adu.low",
    requirementId: "D3-SET-200",
    labelKey: "device.monitorD3.setup.alarms.hr.adu.low",
  },
  {
    path: "alarms.hr.ped.high",
    requirementId: "D3-SET-200",
    labelKey: "device.monitorD3.setup.alarms.hr.ped.high",
  },
  {
    path: "alarms.hr.ped.low",
    requirementId: "D3-SET-200",
    labelKey: "device.monitorD3.setup.alarms.hr.ped.low",
  },
  {
    path: "alarms.pr.enabled",
    requirementId: "D3-SET-201",
    labelKey: "device.monitorD3.setup.alarms.pr.enabled",
  },
  {
    path: "alarms.pr.level",
    requirementId: "D3-SET-201",
    labelKey: "device.monitorD3.setup.alarms.pr.level",
  },
  {
    path: "alarms.pr.adu.high",
    requirementId: "D3-SET-201",
    labelKey: "device.monitorD3.setup.alarms.pr.adu.high",
  },
  {
    path: "alarms.pr.adu.low",
    requirementId: "D3-SET-201",
    labelKey: "device.monitorD3.setup.alarms.pr.adu.low",
  },
  {
    path: "alarms.pr.ped.high",
    requirementId: "D3-SET-201",
    labelKey: "device.monitorD3.setup.alarms.pr.ped.high",
  },
  {
    path: "alarms.pr.ped.low",
    requirementId: "D3-SET-201",
    labelKey: "device.monitorD3.setup.alarms.pr.ped.low",
  },
  {
    path: "alarms.spo2.enabled",
    requirementId: "D3-SET-202",
    labelKey: "device.monitorD3.setup.alarms.spo2.enabled",
  },
  {
    path: "alarms.spo2.level",
    requirementId: "D3-SET-202",
    labelKey: "device.monitorD3.setup.alarms.spo2.level",
  },
  {
    path: "alarms.spo2.adu.high",
    requirementId: "D3-SET-202",
    labelKey: "device.monitorD3.setup.alarms.spo2.adu.high",
  },
  {
    path: "alarms.spo2.adu.low",
    requirementId: "D3-SET-202",
    labelKey: "device.monitorD3.setup.alarms.spo2.adu.low",
  },
  {
    path: "alarms.spo2.ped.high",
    requirementId: "D3-SET-202",
    labelKey: "device.monitorD3.setup.alarms.spo2.ped.high",
  },
  {
    path: "alarms.spo2.ped.low",
    requirementId: "D3-SET-202",
    labelKey: "device.monitorD3.setup.alarms.spo2.ped.low",
  },
  {
    path: "alarms.spo2Desat.adu",
    requirementId: "D3-SET-203",
    labelKey: "device.monitorD3.setup.alarms.spo2Desat.adu",
  },
  {
    path: "alarms.spo2Desat.ped",
    requirementId: "D3-SET-203",
    labelKey: "device.monitorD3.setup.alarms.spo2Desat.ped",
  },
  {
    path: "alarms.nibpSys.enabled",
    requirementId: "D3-SET-204",
    labelKey: "device.monitorD3.setup.alarms.nibpSys.enabled",
  },
  {
    path: "alarms.nibpSys.level",
    requirementId: "D3-SET-204",
    labelKey: "device.monitorD3.setup.alarms.nibpSys.level",
  },
  {
    path: "alarms.nibpSys.adu.high",
    requirementId: "D3-SET-204",
    labelKey: "device.monitorD3.setup.alarms.nibpSys.adu.high",
  },
  {
    path: "alarms.nibpSys.adu.low",
    requirementId: "D3-SET-204",
    labelKey: "device.monitorD3.setup.alarms.nibpSys.adu.low",
  },
  {
    path: "alarms.nibpSys.ped.high",
    requirementId: "D3-SET-204",
    labelKey: "device.monitorD3.setup.alarms.nibpSys.ped.high",
  },
  {
    path: "alarms.nibpSys.ped.low",
    requirementId: "D3-SET-204",
    labelKey: "device.monitorD3.setup.alarms.nibpSys.ped.low",
  },
];
