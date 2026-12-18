import type { SetupFieldRow } from "./setup-field-row.js";

/** Leaves of the groups manual and aed (03-power-and-setup, 06-aed, 07-manual-therapy, 08-sync). */
export const THERAPY_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "manual.therapyAccess",
    requirementId: "D3-SET-030",
    labelKey: "device.monitorD3.setup.manual.therapyAccess",
  },
  {
    path: "manual.therapyPassword",
    requirementId: "D3-SET-031",
    labelKey: "device.monitorD3.setup.manual.therapyPassword",
  },
  {
    path: "manual.defaultEnergyAdu",
    requirementId: "D3-SET-450",
    labelKey: "device.monitorD3.setup.manual.defaultEnergyAdu",
  },
  {
    path: "manual.defaultEnergyPed",
    requirementId: "D3-SET-451",
    labelKey: "device.monitorD3.setup.manual.defaultEnergyPed",
  },
  {
    path: "manual.autoDisarmS",
    requirementId: "D3-SET-452",
    labelKey: "device.monitorD3.setup.manual.autoDisarmS",
  },
  {
    path: "manual.monitorPara",
    requirementId: "D3-SET-453",
    labelKey: "device.monitorD3.setup.manual.monitorPara",
  },
  {
    path: "manual.chargeToneVolume",
    requirementId: "D3-SET-454",
    labelKey: "device.monitorD3.setup.manual.chargeToneVolume",
  },
  {
    path: "manual.impedanceIndicator",
    requirementId: "D3-SET-455",
    labelKey: "device.monitorD3.setup.manual.impedanceIndicator",
  },
  {
    path: "manual.maxEnergy",
    requirementId: "D3-SET-456",
    labelKey: "device.monitorD3.setup.manual.maxEnergy",
  },
  {
    path: "manual.syncAfterShock",
    requirementId: "D3-SET-490",
    labelKey: "device.monitorD3.setup.manual.syncAfterShock",
  },
  {
    path: "manual.remoteSync",
    requirementId: "D3-SET-491",
    labelKey: "device.monitorD3.setup.manual.remoteSync",
  },
  {
    path: "aed.shockSeries",
    requirementId: "D3-SET-400",
    labelKey: "device.monitorD3.setup.aed.shockSeries",
  },
  {
    path: "aed.energyAdu1",
    requirementId: "D3-SET-401",
    labelKey: "device.monitorD3.setup.aed.energyAdu1",
  },
  {
    path: "aed.energyAdu2",
    requirementId: "D3-SET-402",
    labelKey: "device.monitorD3.setup.aed.energyAdu2",
  },
  {
    path: "aed.energyAdu3",
    requirementId: "D3-SET-403",
    labelKey: "device.monitorD3.setup.aed.energyAdu3",
  },
  {
    path: "aed.energyPed1",
    requirementId: "D3-SET-404",
    labelKey: "device.monitorD3.setup.aed.energyPed1",
  },
  {
    path: "aed.energyPed2",
    requirementId: "D3-SET-405",
    labelKey: "device.monitorD3.setup.aed.energyPed2",
  },
  {
    path: "aed.energyPed3",
    requirementId: "D3-SET-406",
    labelKey: "device.monitorD3.setup.aed.energyPed3",
  },
  {
    path: "aed.autoDisarmS",
    requirementId: "D3-SET-407",
    labelKey: "device.monitorD3.setup.aed.autoDisarmS",
  },
  {
    path: "aed.cprTimeS",
    requirementId: "D3-SET-408",
    labelKey: "device.monitorD3.setup.aed.cprTimeS",
  },
  {
    path: "aed.nsaAction",
    requirementId: "D3-SET-409",
    labelKey: "device.monitorD3.setup.aed.nsaAction",
  },
  {
    path: "aed.voicePrompts",
    requirementId: "D3-SET-410",
    labelKey: "device.monitorD3.setup.aed.voicePrompts",
  },
  {
    path: "aed.voiceVolume",
    requirementId: "D3-SET-411",
    labelKey: "device.monitorD3.setup.aed.voiceVolume",
  },
  {
    path: "aed.voicePromptIntervalS",
    requirementId: "D3-SET-412",
    labelKey: "device.monitorD3.setup.aed.voicePromptIntervalS",
  },
  {
    path: "aed.initialCprTimeS",
    requirementId: "D3-SET-413",
    labelKey: "device.monitorD3.setup.aed.initialCprTimeS",
  },
];
