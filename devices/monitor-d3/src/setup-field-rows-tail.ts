import type { SetupFieldRow } from "./setup-field-row.js";

/** Leaves of the groups pacer, cpr and simulation (09-pacing, 07-manual-therapy, 03-power-and-setup). */
export const TAIL_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "pacer.rate",
    requirementId: "D3-SET-500",
    labelKey: "device.monitorD3.setup.pacer.rate",
  },
  {
    path: "pacer.output",
    requirementId: "D3-SET-501",
    labelKey: "device.monitorD3.setup.pacer.output",
  },
  {
    path: "pacer.outputStep",
    requirementId: "D3-SET-502",
    labelKey: "device.monitorD3.setup.pacer.outputStep",
  },
  {
    path: "pacer.defaultMode",
    requirementId: "D3-SET-503",
    labelKey: "device.monitorD3.setup.pacer.defaultMode",
  },
  {
    path: "pacer.pulseWidth",
    requirementId: "D3-SET-504",
    labelKey: "device.monitorD3.setup.pacer.pulseWidth",
  },
  {
    path: "cpr.metronome",
    requirementId: "D3-SET-457",
    labelKey: "device.monitorD3.setup.cpr.metronome",
  },
  {
    path: "cpr.modeAdu",
    requirementId: "D3-SET-458",
    labelKey: "device.monitorD3.setup.cpr.modeAdu",
  },
  {
    path: "cpr.modePed",
    requirementId: "D3-SET-459",
    labelKey: "device.monitorD3.setup.cpr.modePed",
  },
  {
    path: "simulation.battery1",
    requirementId: "D3-SET-040",
    labelKey: "device.monitorD3.setup.simulation.battery1",
  },
  {
    path: "simulation.mains",
    requirementId: "D3-SET-041",
    labelKey: "device.monitorD3.setup.simulation.mains",
  },
  {
    path: "simulation.therapyCable",
    requirementId: "D3-SET-042",
    labelKey: "device.monitorD3.setup.simulation.therapyCable",
  },
  {
    path: "simulation.padImpedanceOhm",
    requirementId: "D3-SET-460",
    labelKey: "device.monitorD3.setup.simulation.padImpedanceOhm",
  },
];
