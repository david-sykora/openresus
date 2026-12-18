import type { SetupFieldRow } from "./setup-field-row.js";

/** Leaves of the factory-defaults tables from System and display through NIBP, in table order (03-power-and-setup). */
export const EARLY_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "system.language",
    requirementId: "C3-SET-010",
    labelKey: "device.monitorC3.setup.field.system.language",
  },
  {
    path: "display.colours",
    requirementId: "C3-SET-023",
    labelKey: "device.monitorC3.setup.field.display.colours",
    hintKey: "device.monitorC3.setup.hint.display.colours",
  },
  {
    path: "ecg.speedMmPerS",
    requirementId: "C3-SET-040",
    labelKey: "device.monitorC3.setup.field.ecg.speedMmPerS",
  },
  {
    path: "ecg.amplitude",
    requirementId: "C3-SET-041",
    labelKey: "device.monitorC3.setup.field.ecg.amplitude",
  },
  {
    path: "ecg.qrsMarker",
    requirementId: "C3-SET-042",
    labelKey: "device.monitorC3.setup.field.ecg.qrsMarker",
  },
  {
    path: "ecg.autoCurve",
    requirementId: "C3-SET-043",
    labelKey: "device.monitorC3.setup.field.ecg.autoCurve",
    hintKey: "device.monitorC3.setup.hint.ecg.autoCurve",
  },
  {
    path: "ecg.filter20Hz",
    requirementId: "C3-SET-048",
    labelKey: "device.monitorC3.setup.field.ecg.filter20Hz",
  },
  {
    path: "ecg.electrodeCode",
    requirementId: "C3-SET-051",
    labelKey: "device.monitorC3.setup.field.ecg.electrodeCode",
    hintKey: "device.monitorC3.setup.hint.ecg.electrodeCode",
  },
  {
    path: "qrsPulseTone.enabled",
    requirementId: "C3-SET-044",
    labelKey: "device.monitorC3.setup.field.qrsPulseTone.enabled",
    hintKey: "device.monitorC3.setup.hint.qrsPulseTone.enabled",
  },
  {
    path: "qrsPulseTone.dynamic",
    requirementId: "C3-SET-045",
    labelKey: "device.monitorC3.setup.field.qrsPulseTone.dynamic",
    hintKey: "device.monitorC3.setup.hint.qrsPulseTone.dynamic",
  },
  {
    path: "qrsPulseTone.volume",
    requirementId: "C3-SET-046",
    labelKey: "device.monitorC3.setup.field.qrsPulseTone.volume",
    hintKey: "device.monitorC3.setup.hint.qrsPulseTone.volume",
  },
  {
    path: "qrsPulseTone.qrsTone",
    requirementId: "C3-SET-047",
    labelKey: "device.monitorC3.setup.field.qrsPulseTone.qrsTone",
  },
  {
    path: "qrsPulseTone.pulseTone",
    requirementId: "C3-SET-057",
    labelKey: "device.monitorC3.setup.field.qrsPulseTone.pulseTone",
  },
  {
    path: "oximetry.speedMmPerS",
    requirementId: "C3-SET-055",
    labelKey: "device.monitorC3.setup.field.oximetry.speedMmPerS",
  },
  {
    path: "oximetry.autoCurve",
    requirementId: "C3-SET-056",
    labelKey: "device.monitorC3.setup.field.oximetry.autoCurve",
    hintKey: "device.monitorC3.setup.hint.oximetry.autoCurve",
  },
  {
    path: "oximetry.averaging",
    requirementId: "C3-SET-060",
    labelKey: "device.monitorC3.setup.field.oximetry.averaging",
  },
  {
    path: "co2.speedMmPerS",
    requirementId: "C3-SET-065",
    labelKey: "device.monitorC3.setup.field.co2.speedMmPerS",
  },
  {
    path: "co2.scaleMaxMmHg",
    requirementId: "C3-SET-066",
    labelKey: "device.monitorC3.setup.field.co2.scaleMaxMmHg",
    hintKey: "device.monitorC3.setup.hint.co2.scaleMaxMmHg",
  },
  {
    path: "co2.autoCurve",
    requirementId: "C3-SET-067",
    labelKey: "device.monitorC3.setup.field.co2.autoCurve",
  },
  {
    path: "co2.unit",
    requirementId: "C3-SET-068",
    labelKey: "device.monitorC3.setup.field.co2.unit",
  },
  {
    path: "nibp.autoIntervalMin",
    requirementId: "C3-SET-070",
    labelKey: "device.monitorC3.setup.field.nibp.autoIntervalMin",
  },
  {
    path: "nibp.autoEnabled",
    requirementId: "C3-SET-071",
    labelKey: "device.monitorC3.setup.field.nibp.autoEnabled",
    hintKey: "device.monitorC3.setup.hint.nibp.autoEnabled",
  },
  {
    path: "nibp.initialPatient",
    requirementId: "C3-SET-072",
    labelKey: "device.monitorC3.setup.field.nibp.initialPatient",
  },
  {
    path: "nibp.initialPressureAdultMmHg",
    requirementId: "C3-SET-073",
    labelKey: "device.monitorC3.setup.field.nibp.initialPressureAdultMmHg",
    hintKey: "device.monitorC3.setup.hint.nibp.initialPressureAdultMmHg",
  },
  {
    path: "nibp.initialPressureChildMmHg",
    requirementId: "C3-SET-075",
    labelKey: "device.monitorC3.setup.field.nibp.initialPressureChildMmHg",
    hintKey: "device.monitorC3.setup.hint.nibp.initialPressureChildMmHg",
  },
  {
    path: "nibp.initialPressureNeonateMmHg",
    requirementId: "C3-SET-076",
    labelKey: "device.monitorC3.setup.field.nibp.initialPressureNeonateMmHg",
    hintKey: "device.monitorC3.setup.hint.nibp.initialPressureNeonateMmHg",
  },
  {
    path: "nibp.rWaveGating",
    requirementId: "C3-SET-074",
    labelKey: "device.monitorC3.setup.field.nibp.rWaveGating",
    hintKey: "device.monitorC3.setup.hint.nibp.rWaveGating",
  },
];
