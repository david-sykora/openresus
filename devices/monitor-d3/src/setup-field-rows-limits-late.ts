import type { SetupFieldRow } from "./setup-field-row.js";

/** Leaves of the limit rows NIBP-Mean, NIBP-Dia, EtCO2, FiCO2 and awRR (05-alarms, D3-SET-205 to D3-SET-209). */
export const LATE_LIMIT_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "alarms.nibpMean.enabled",
    requirementId: "D3-SET-205",
    labelKey: "device.monitorD3.setup.alarms.nibpMean.enabled",
  },
  {
    path: "alarms.nibpMean.level",
    requirementId: "D3-SET-205",
    labelKey: "device.monitorD3.setup.alarms.nibpMean.level",
  },
  {
    path: "alarms.nibpMean.adu.high",
    requirementId: "D3-SET-205",
    labelKey: "device.monitorD3.setup.alarms.nibpMean.adu.high",
  },
  {
    path: "alarms.nibpMean.adu.low",
    requirementId: "D3-SET-205",
    labelKey: "device.monitorD3.setup.alarms.nibpMean.adu.low",
  },
  {
    path: "alarms.nibpMean.ped.high",
    requirementId: "D3-SET-205",
    labelKey: "device.monitorD3.setup.alarms.nibpMean.ped.high",
  },
  {
    path: "alarms.nibpMean.ped.low",
    requirementId: "D3-SET-205",
    labelKey: "device.monitorD3.setup.alarms.nibpMean.ped.low",
  },
  {
    path: "alarms.nibpDia.enabled",
    requirementId: "D3-SET-206",
    labelKey: "device.monitorD3.setup.alarms.nibpDia.enabled",
  },
  {
    path: "alarms.nibpDia.level",
    requirementId: "D3-SET-206",
    labelKey: "device.monitorD3.setup.alarms.nibpDia.level",
  },
  {
    path: "alarms.nibpDia.adu.high",
    requirementId: "D3-SET-206",
    labelKey: "device.monitorD3.setup.alarms.nibpDia.adu.high",
  },
  {
    path: "alarms.nibpDia.adu.low",
    requirementId: "D3-SET-206",
    labelKey: "device.monitorD3.setup.alarms.nibpDia.adu.low",
  },
  {
    path: "alarms.nibpDia.ped.high",
    requirementId: "D3-SET-206",
    labelKey: "device.monitorD3.setup.alarms.nibpDia.ped.high",
  },
  {
    path: "alarms.nibpDia.ped.low",
    requirementId: "D3-SET-206",
    labelKey: "device.monitorD3.setup.alarms.nibpDia.ped.low",
  },
  {
    path: "alarms.etco2.enabled",
    requirementId: "D3-SET-207",
    labelKey: "device.monitorD3.setup.alarms.etco2.enabled",
  },
  {
    path: "alarms.etco2.level",
    requirementId: "D3-SET-207",
    labelKey: "device.monitorD3.setup.alarms.etco2.level",
  },
  {
    path: "alarms.etco2.adu.high",
    requirementId: "D3-SET-207",
    labelKey: "device.monitorD3.setup.alarms.etco2.adu.high",
  },
  {
    path: "alarms.etco2.adu.low",
    requirementId: "D3-SET-207",
    labelKey: "device.monitorD3.setup.alarms.etco2.adu.low",
  },
  {
    path: "alarms.etco2.ped.high",
    requirementId: "D3-SET-207",
    labelKey: "device.monitorD3.setup.alarms.etco2.ped.high",
  },
  {
    path: "alarms.etco2.ped.low",
    requirementId: "D3-SET-207",
    labelKey: "device.monitorD3.setup.alarms.etco2.ped.low",
  },
  {
    path: "alarms.fico2.enabled",
    requirementId: "D3-SET-208",
    labelKey: "device.monitorD3.setup.alarms.fico2.enabled",
  },
  {
    path: "alarms.fico2.level",
    requirementId: "D3-SET-208",
    labelKey: "device.monitorD3.setup.alarms.fico2.level",
  },
  {
    path: "alarms.fico2.adu.high",
    requirementId: "D3-SET-208",
    labelKey: "device.monitorD3.setup.alarms.fico2.adu.high",
  },
  {
    path: "alarms.fico2.ped.high",
    requirementId: "D3-SET-208",
    labelKey: "device.monitorD3.setup.alarms.fico2.ped.high",
  },
  {
    path: "alarms.awrr.enabled",
    requirementId: "D3-SET-209",
    labelKey: "device.monitorD3.setup.alarms.awrr.enabled",
  },
  {
    path: "alarms.awrr.level",
    requirementId: "D3-SET-209",
    labelKey: "device.monitorD3.setup.alarms.awrr.level",
  },
  {
    path: "alarms.awrr.adu.high",
    requirementId: "D3-SET-209",
    labelKey: "device.monitorD3.setup.alarms.awrr.adu.high",
  },
  {
    path: "alarms.awrr.adu.low",
    requirementId: "D3-SET-209",
    labelKey: "device.monitorD3.setup.alarms.awrr.adu.low",
  },
  {
    path: "alarms.awrr.ped.high",
    requirementId: "D3-SET-209",
    labelKey: "device.monitorD3.setup.alarms.awrr.ped.high",
  },
  {
    path: "alarms.awrr.ped.low",
    requirementId: "D3-SET-209",
    labelKey: "device.monitorD3.setup.alarms.awrr.ped.low",
  },
];
