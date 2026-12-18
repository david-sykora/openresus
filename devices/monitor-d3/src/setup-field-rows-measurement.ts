import type { SetupFieldRow } from "./setup-field-row.js";

/** Leaves of the groups general, display, ecg, spo2, nibp and co2, in the order of the configuration tables (03-power-and-setup, 04-monitoring). */
export const MEASUREMENT_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "general.language",
    requirementId: "D3-SET-010",
    labelKey: "device.monitorD3.setup.general.language",
  },
  {
    path: "general.patientCategory",
    requirementId: "D3-SET-011",
    labelKey: "device.monitorD3.setup.general.patientCategory",
  },
  {
    path: "general.profileName",
    requirementId: "D3-SET-012",
    labelKey: "device.monitorD3.setup.general.profileName",
  },
  {
    path: "general.dateFormat",
    requirementId: "D3-SET-013",
    labelKey: "device.monitorD3.setup.general.dateFormat",
  },
  {
    path: "display.highContrast",
    requirementId: "D3-SET-020",
    labelKey: "device.monitorD3.setup.display.highContrast",
  },
  {
    path: "display.brightness",
    requirementId: "D3-SET-021",
    labelKey: "device.monitorD3.setup.display.brightness",
  },
  {
    path: "display.wave2ThreeLead",
    requirementId: "D3-SET-160",
    labelKey: "device.monitorD3.setup.display.wave2ThreeLead",
  },
  {
    path: "display.wave3ThreeLead",
    requirementId: "D3-SET-161",
    labelKey: "device.monitorD3.setup.display.wave3ThreeLead",
  },
  {
    path: "display.wave2FiveLead",
    requirementId: "D3-SET-162",
    labelKey: "device.monitorD3.setup.display.wave2FiveLead",
  },
  {
    path: "display.wave3FiveLead",
    requirementId: "D3-SET-163",
    labelKey: "device.monitorD3.setup.display.wave3FiveLead",
  },
  {
    path: "ecg.leadSet",
    requirementId: "D3-SET-100",
    labelKey: "device.monitorD3.setup.ecg.leadSet",
  },
  {
    path: "ecg.ecg1Lead",
    requirementId: "D3-SET-101",
    labelKey: "device.monitorD3.setup.ecg.ecg1Lead",
  },
  {
    path: "ecg.ecg2Lead",
    requirementId: "D3-SET-102",
    labelKey: "device.monitorD3.setup.ecg.ecg2Lead",
  },
  { path: "ecg.gain", requirementId: "D3-SET-103", labelKey: "device.monitorD3.setup.ecg.gain" },
  {
    path: "ecg.sweepMmPerS",
    requirementId: "D3-SET-104",
    labelKey: "device.monitorD3.setup.ecg.sweepMmPerS",
  },
  {
    path: "ecg.bandwidth",
    requirementId: "D3-SET-105",
    labelKey: "device.monitorD3.setup.ecg.bandwidth",
  },
  {
    path: "ecg.notchHz",
    requirementId: "D3-SET-106",
    labelKey: "device.monitorD3.setup.ecg.notchHz",
  },
  {
    path: "ecg.qrsVolume",
    requirementId: "D3-SET-107",
    labelKey: "device.monitorD3.setup.ecg.qrsVolume",
  },
  { path: "ecg.paced", requirementId: "D3-SET-108", labelKey: "device.monitorD3.setup.ecg.paced" },
  {
    path: "ecg.arrhythmia",
    requirementId: "D3-SET-109",
    labelKey: "device.monitorD3.setup.ecg.arrhythmia",
  },
  {
    path: "ecg.asystoleDelayS",
    requirementId: "D3-SET-110",
    labelKey: "device.monitorD3.setup.ecg.asystoleDelayS",
  },
  {
    path: "ecg.vtachRateBpm",
    requirementId: "D3-SET-111",
    labelKey: "device.monitorD3.setup.ecg.vtachRateBpm",
  },
  {
    path: "ecg.vbrdRateBpm",
    requirementId: "D3-SET-112",
    labelKey: "device.monitorD3.setup.ecg.vbrdRateBpm",
  },
  {
    path: "ecg.extremeTachyAduBpm",
    requirementId: "D3-SET-113",
    labelKey: "device.monitorD3.setup.ecg.extremeTachyAduBpm",
  },
  {
    path: "ecg.extremeTachyPedBpm",
    requirementId: "D3-SET-114",
    labelKey: "device.monitorD3.setup.ecg.extremeTachyPedBpm",
  },
  {
    path: "ecg.extremeBradyAduBpm",
    requirementId: "D3-SET-115",
    labelKey: "device.monitorD3.setup.ecg.extremeBradyAduBpm",
  },
  {
    path: "ecg.extremeBradyPedBpm",
    requirementId: "D3-SET-116",
    labelKey: "device.monitorD3.setup.ecg.extremeBradyPedBpm",
  },
  {
    path: "spo2.sweepMmPerS",
    requirementId: "D3-SET-130",
    labelKey: "device.monitorD3.setup.spo2.sweepMmPerS",
  },
  {
    path: "spo2.sensitivity",
    requirementId: "D3-SET-131",
    labelKey: "device.monitorD3.setup.spo2.sensitivity",
  },
  {
    path: "spo2.nibpSimul",
    requirementId: "D3-SET-132",
    labelKey: "device.monitorD3.setup.spo2.nibpSimul",
  },
  {
    path: "nibp.interval",
    requirementId: "D3-SET-140",
    labelKey: "device.monitorD3.setup.nibp.interval",
  },
  { path: "co2.unit", requirementId: "D3-SET-150", labelKey: "device.monitorD3.setup.co2.unit" },
  {
    path: "co2.sweepMmPerS",
    requirementId: "D3-SET-151",
    labelKey: "device.monitorD3.setup.co2.sweepMmPerS",
  },
  {
    path: "co2.scaleMmHg",
    requirementId: "D3-SET-152",
    labelKey: "device.monitorD3.setup.co2.scaleMmHg",
  },
  {
    path: "co2.scaleKpa",
    requirementId: "D3-SET-153",
    labelKey: "device.monitorD3.setup.co2.scaleKpa",
  },
  {
    path: "co2.apneaTimeS",
    requirementId: "D3-SET-154",
    labelKey: "device.monitorD3.setup.co2.apneaTimeS",
  },
  {
    path: "co2.waveType",
    requirementId: "D3-SET-155",
    labelKey: "device.monitorD3.setup.co2.waveType",
  },
];
