import type { SetupFieldRow } from "./setup-field-row.js";

/** Leaves of the groups general, ecg, spo2, nibp, co2 and temperature, in the order of the configuration tables (03-power-and-setup, 04-monitoring). */
export const MEASUREMENT_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "general.language",
    requirementId: "B8-SET-010",
    labelKey: "device.monitorB8.setup.field.general.language",
  },
  {
    path: "general.profileName",
    requirementId: "B8-SET-011",
    labelKey: "device.monitorB8.setup.field.general.profileName",
  },
  {
    path: "ecg.ecg1Lead",
    requirementId: "B8-SET-100",
    labelKey: "device.monitorB8.setup.field.ecg.ecg1Lead",
  },
  {
    path: "ecg.ecg2Lead",
    requirementId: "B8-SET-101",
    labelKey: "device.monitorB8.setup.field.ecg.ecg2Lead",
  },
  {
    path: "ecg.ecg3Lead",
    requirementId: "B8-SET-102",
    labelKey: "device.monitorB8.setup.field.ecg.ecg3Lead",
  },
  {
    path: "ecg.size",
    requirementId: "B8-SET-103",
    labelKey: "device.monitorB8.setup.field.ecg.size",
  },
  {
    path: "ecg.hemoSweepSpeedMmPerS",
    requirementId: "B8-SET-104",
    labelKey: "device.monitorB8.setup.field.ecg.hemoSweepSpeedMmPerS",
  },
  {
    path: "ecg.beatVolume",
    requirementId: "B8-SET-105",
    labelKey: "device.monitorB8.setup.field.ecg.beatVolume",
  },
  {
    path: "ecg.beatSource",
    requirementId: "B8-SET-106",
    labelKey: "device.monitorB8.setup.field.ecg.beatSource",
  },
  {
    path: "ecg.primaryHrSource",
    requirementId: "B8-SET-107",
    labelKey: "device.monitorB8.setup.field.ecg.primaryHrSource",
  },
  {
    path: "spo2.size",
    requirementId: "B8-SET-110",
    labelKey: "device.monitorB8.setup.field.spo2.size",
  },
  {
    path: "spo2.showPulseRate",
    requirementId: "B8-SET-111",
    labelKey: "device.monitorB8.setup.field.spo2.showPulseRate",
  },
  {
    path: "spo2.averagingS",
    requirementId: "B8-SET-112",
    labelKey: "device.monitorB8.setup.field.spo2.averagingS",
  },
  {
    path: "spo2.variableBeatToneSource",
    requirementId: "B8-SET-113",
    labelKey: "device.monitorB8.setup.field.spo2.variableBeatToneSource",
  },
  {
    path: "nibp.cycleTimeMin",
    requirementId: "B8-SET-120",
    labelKey: "device.monitorB8.setup.field.nibp.cycleTimeMin",
  },
  {
    path: "nibp.completedVolume",
    requirementId: "B8-SET-121",
    labelKey: "device.monitorB8.setup.field.nibp.completedVolume",
  },
  {
    path: "nibp.displayFormat",
    requirementId: "B8-SET-122",
    labelKey: "device.monitorB8.setup.field.nibp.displayFormat",
  },
  {
    path: "nibp.cuffSize",
    requirementId: "B8-SET-123",
    labelKey: "device.monitorB8.setup.field.nibp.cuffSize",
  },
  {
    path: "nibp.autoInitialInflate",
    requirementId: "B8-SET-124",
    labelKey: "device.monitorB8.setup.field.nibp.autoInitialInflate",
  },
  {
    path: "nibp.initPressureMmHg",
    requirementId: "B8-SET-125",
    labelKey: "device.monitorB8.setup.field.nibp.initPressureMmHg",
  },
  {
    path: "co2.scaleMaxMmHg",
    requirementId: "B8-SET-130",
    labelKey: "device.monitorB8.setup.field.co2.scaleMaxMmHg",
  },
  {
    path: "co2.sweepSpeedMmPerS",
    requirementId: "B8-SET-131",
    labelKey: "device.monitorB8.setup.field.co2.sweepSpeedMmPerS",
  },
  {
    path: "temperature.measurement",
    requirementId: "B8-SET-140",
    labelKey: "device.monitorB8.setup.field.temperature.measurement",
  },
  {
    path: "temperature.label",
    requirementId: "B8-SET-141",
    labelKey: "device.monitorB8.setup.field.temperature.label",
  },
];
