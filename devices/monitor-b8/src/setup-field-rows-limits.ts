import type { SetupFieldRow } from "./setup-field-row.js";

/** The alarm limit objects of the group alarms (05-alarms, B8-SET-200 to B8-SET-210): each is three leaves (`enabled`, `high`, `low`) with one requirement. */
export const LIMIT_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "alarms.hr.enabled",
    requirementId: "B8-SET-200",
    labelKey: "device.monitorB8.setup.field.alarms.hr.enabled",
  },
  {
    path: "alarms.hr.high",
    requirementId: "B8-SET-200",
    labelKey: "device.monitorB8.setup.field.alarms.hr.high",
  },
  {
    path: "alarms.hr.low",
    requirementId: "B8-SET-200",
    labelKey: "device.monitorB8.setup.field.alarms.hr.low",
  },
  {
    path: "alarms.hrCritical.enabled",
    requirementId: "B8-SET-201",
    labelKey: "device.monitorB8.setup.field.alarms.hrCritical.enabled",
  },
  {
    path: "alarms.hrCritical.high",
    requirementId: "B8-SET-201",
    labelKey: "device.monitorB8.setup.field.alarms.hrCritical.high",
  },
  {
    path: "alarms.hrCritical.low",
    requirementId: "B8-SET-201",
    labelKey: "device.monitorB8.setup.field.alarms.hrCritical.low",
  },
  {
    path: "alarms.spo2.enabled",
    requirementId: "B8-SET-202",
    labelKey: "device.monitorB8.setup.field.alarms.spo2.enabled",
  },
  {
    path: "alarms.spo2.high",
    requirementId: "B8-SET-202",
    labelKey: "device.monitorB8.setup.field.alarms.spo2.high",
  },
  {
    path: "alarms.spo2.low",
    requirementId: "B8-SET-202",
    labelKey: "device.monitorB8.setup.field.alarms.spo2.low",
  },
  {
    path: "alarms.spo2Critical.enabled",
    requirementId: "B8-SET-203",
    labelKey: "device.monitorB8.setup.field.alarms.spo2Critical.enabled",
  },
  {
    path: "alarms.spo2Critical.high",
    requirementId: "B8-SET-203",
    labelKey: "device.monitorB8.setup.field.alarms.spo2Critical.high",
  },
  {
    path: "alarms.spo2Critical.low",
    requirementId: "B8-SET-203",
    labelKey: "device.monitorB8.setup.field.alarms.spo2Critical.low",
  },
  {
    path: "alarms.prSpo2.enabled",
    requirementId: "B8-SET-204",
    labelKey: "device.monitorB8.setup.field.alarms.prSpo2.enabled",
  },
  {
    path: "alarms.prSpo2.high",
    requirementId: "B8-SET-204",
    labelKey: "device.monitorB8.setup.field.alarms.prSpo2.high",
  },
  {
    path: "alarms.prSpo2.low",
    requirementId: "B8-SET-204",
    labelKey: "device.monitorB8.setup.field.alarms.prSpo2.low",
  },
  {
    path: "alarms.nibpSys.enabled",
    requirementId: "B8-SET-205",
    labelKey: "device.monitorB8.setup.field.alarms.nibpSys.enabled",
  },
  {
    path: "alarms.nibpSys.high",
    requirementId: "B8-SET-205",
    labelKey: "device.monitorB8.setup.field.alarms.nibpSys.high",
  },
  {
    path: "alarms.nibpSys.low",
    requirementId: "B8-SET-205",
    labelKey: "device.monitorB8.setup.field.alarms.nibpSys.low",
  },
  {
    path: "alarms.nibpMean.enabled",
    requirementId: "B8-SET-206",
    labelKey: "device.monitorB8.setup.field.alarms.nibpMean.enabled",
  },
  {
    path: "alarms.nibpMean.high",
    requirementId: "B8-SET-206",
    labelKey: "device.monitorB8.setup.field.alarms.nibpMean.high",
  },
  {
    path: "alarms.nibpMean.low",
    requirementId: "B8-SET-206",
    labelKey: "device.monitorB8.setup.field.alarms.nibpMean.low",
  },
  {
    path: "alarms.nibpDia.enabled",
    requirementId: "B8-SET-207",
    labelKey: "device.monitorB8.setup.field.alarms.nibpDia.enabled",
  },
  {
    path: "alarms.nibpDia.high",
    requirementId: "B8-SET-207",
    labelKey: "device.monitorB8.setup.field.alarms.nibpDia.high",
  },
  {
    path: "alarms.nibpDia.low",
    requirementId: "B8-SET-207",
    labelKey: "device.monitorB8.setup.field.alarms.nibpDia.low",
  },
  {
    path: "alarms.etco2.enabled",
    requirementId: "B8-SET-208",
    labelKey: "device.monitorB8.setup.field.alarms.etco2.enabled",
  },
  {
    path: "alarms.etco2.high",
    requirementId: "B8-SET-208",
    labelKey: "device.monitorB8.setup.field.alarms.etco2.high",
  },
  {
    path: "alarms.etco2.low",
    requirementId: "B8-SET-208",
    labelKey: "device.monitorB8.setup.field.alarms.etco2.low",
  },
  {
    path: "alarms.rrCo2.enabled",
    requirementId: "B8-SET-209",
    labelKey: "device.monitorB8.setup.field.alarms.rrCo2.enabled",
  },
  {
    path: "alarms.rrCo2.high",
    requirementId: "B8-SET-209",
    labelKey: "device.monitorB8.setup.field.alarms.rrCo2.high",
  },
  {
    path: "alarms.rrCo2.low",
    requirementId: "B8-SET-209",
    labelKey: "device.monitorB8.setup.field.alarms.rrCo2.low",
  },
  {
    path: "alarms.t1.enabled",
    requirementId: "B8-SET-210",
    labelKey: "device.monitorB8.setup.field.alarms.t1.enabled",
  },
  {
    path: "alarms.t1.high",
    requirementId: "B8-SET-210",
    labelKey: "device.monitorB8.setup.field.alarms.t1.high",
  },
  {
    path: "alarms.t1.low",
    requirementId: "B8-SET-210",
    labelKey: "device.monitorB8.setup.field.alarms.t1.low",
  },
];
