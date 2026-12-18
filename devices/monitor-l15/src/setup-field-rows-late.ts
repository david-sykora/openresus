import type { SetupFieldRow } from "./setup-field-row.js";

/** Factory-table leaves from Monitoring through Simulation. */
export const LATE_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "monitoring.channel1Default",
    requirementId: "L15-SET-070",
    labelKey: "device.monitorL15.setup.field.monitoring.channel1Default",
  },
  {
    path: "monitoring.channel2",
    requirementId: "L15-SET-071",
    labelKey: "device.monitorL15.setup.field.monitoring.channel2",
  },
  {
    path: "monitoring.channel3",
    requirementId: "L15-SET-072",
    labelKey: "device.monitorL15.setup.field.monitoring.channel3",
  },
  {
    path: "monitoring.spo2Tone",
    requirementId: "L15-SET-073",
    labelKey: "device.monitorL15.setup.field.monitoring.spo2Tone",
  },
  {
    path: "monitoring.co2Units",
    requirementId: "L15-SET-074",
    labelKey: "device.monitorL15.setup.field.monitoring.co2Units",
  },
  {
    path: "monitoring.nibpInitialPressureMmHg",
    requirementId: "L15-SET-075",
    labelKey: "device.monitorL15.setup.field.monitoring.nibpInitialPressureMmHg",
  },
  {
    path: "monitoring.nibpIntervalMin",
    requirementId: "L15-SET-076",
    labelKey: "device.monitorL15.setup.field.monitoring.nibpIntervalMin",
  },
  {
    path: "monitoring.temperatureUnit",
    requirementId: "L15-SET-077",
    labelKey: "device.monitorL15.setup.field.monitoring.temperatureUnit",
  },
  {
    path: "monitoring.trends",
    requirementId: "L15-SET-078",
    labelKey: "device.monitorL15.setup.field.monitoring.trends",
  },
  {
    path: "twelveLead.autoTransmit",
    requirementId: "L15-SET-080",
    labelKey: "device.monitorL15.setup.field.twelveLead.autoTransmit",
  },
  {
    path: "twelveLead.interpretation",
    requirementId: "L15-SET-081",
    labelKey: "device.monitorL15.setup.field.twelveLead.interpretation",
  },
  {
    path: "twelveLead.format.channelCount",
    requirementId: "L15-SET-082",
    labelKey: "device.monitorL15.setup.field.twelveLead.format.channelCount",
  },
  {
    path: "twelveLead.format.arrangement",
    requirementId: "L15-SET-082",
    labelKey: "device.monitorL15.setup.field.twelveLead.format.arrangement",
  },
  {
    path: "twelveLead.autoPrint",
    requirementId: "L15-SET-083",
    labelKey: "device.monitorL15.setup.field.twelveLead.autoPrint",
  },
  {
    path: "events.eventKeys",
    requirementId: "L15-SET-090",
    labelKey: "device.monitorL15.setup.field.events.eventKeys",
  },
  {
    path: "alarms.alarmVolume",
    requirementId: "L15-SET-100",
    labelKey: "device.monitorL15.setup.field.alarms.alarmVolume",
  },
  {
    path: "alarms.alarmsAtPowerOn",
    requirementId: "L15-SET-101",
    labelKey: "device.monitorL15.setup.field.alarms.alarmsAtPowerOn",
  },
  {
    path: "alarms.vfVtAlarmAtPowerOn",
    requirementId: "L15-SET-102",
    labelKey: "device.monitorL15.setup.field.alarms.vfVtAlarmAtPowerOn",
  },
  {
    path: "eventSummary.format",
    requirementId: "L15-SET-110",
    labelKey: "device.monitorL15.setup.field.eventSummary.format",
  },
  {
    path: "printer.autoPrintOnDefibrillation",
    requirementId: "L15-SET-111",
    labelKey: "device.monitorL15.setup.field.printer.autoPrintOnDefibrillation",
  },
  {
    path: "printer.autoPrintOnPacing",
    requirementId: "L15-SET-112",
    labelKey: "device.monitorL15.setup.field.printer.autoPrintOnPacing",
  },
  {
    path: "printer.autoPrintOnCheckPatient",
    requirementId: "L15-SET-112",
    labelKey: "device.monitorL15.setup.field.printer.autoPrintOnCheckPatient",
  },
  {
    path: "printer.autoPrintOnShockAdvisory",
    requirementId: "L15-SET-112",
    labelKey: "device.monitorL15.setup.field.printer.autoPrintOnShockAdvisory",
  },
  {
    path: "printer.autoPrintOnPatientAlarms",
    requirementId: "L15-SET-112",
    labelKey: "device.monitorL15.setup.field.printer.autoPrintOnPatientAlarms",
  },
  {
    path: "printer.autoPrintOnEvents",
    requirementId: "L15-SET-112",
    labelKey: "device.monitorL15.setup.field.printer.autoPrintOnEvents",
  },
  {
    path: "printer.autoPrintOnInitialRhythm",
    requirementId: "L15-SET-112",
    labelKey: "device.monitorL15.setup.field.printer.autoPrintOnInitialRhythm",
  },
  {
    path: "printer.ecgMode",
    requirementId: "L15-SET-113",
    labelKey: "device.monitorL15.setup.field.printer.ecgMode",
  },
  {
    path: "printer.alarmWaveformsInEventSummary",
    requirementId: "L15-SET-114",
    labelKey: "device.monitorL15.setup.field.printer.alarmWaveformsInEventSummary",
  },
  {
    path: "printer.eventWaveformsInEventSummary",
    requirementId: "L15-SET-114",
    labelKey: "device.monitorL15.setup.field.printer.eventWaveformsInEventSummary",
  },
  {
    path: "printer.vitalsWaveformsInEventSummary",
    requirementId: "L15-SET-114",
    labelKey: "device.monitorL15.setup.field.printer.vitalsWaveformsInEventSummary",
  },
  {
    path: "transmission.defaultReport",
    requirementId: "L15-SET-120",
    labelKey: "device.monitorL15.setup.field.transmission.defaultReport",
  },
  {
    path: "transmission.sites",
    requirementId: "L15-SET-121",
    labelKey: "device.monitorL15.setup.field.transmission.sites",
  },
  {
    path: "transmission.defaultSite",
    requirementId: "L15-SET-122",
    labelKey: "device.monitorL15.setup.field.transmission.defaultSite",
  },
  {
    path: "transmission.wireless",
    requirementId: "L15-SET-123",
    labelKey: "device.monitorL15.setup.field.transmission.wireless",
  },
  {
    path: "co2.btpsCorrection",
    requirementId: "L15-SET-079",
    labelKey: "device.monitorL15.setup.field.co2.btpsCorrection",
    hintKey: "device.monitorL15.setup.hint.co2.btpsCorrection",
  },
  {
    path: "simulation.battery1",
    requirementId: "L15-SET-130",
    labelKey: "device.monitorL15.setup.field.simulation.battery1",
  },
  {
    path: "simulation.battery2",
    requirementId: "L15-SET-130",
    labelKey: "device.monitorL15.setup.field.simulation.battery2",
  },
  {
    path: "simulation.auxiliaryPower",
    requirementId: "L15-SET-131",
    labelKey: "device.monitorL15.setup.field.simulation.auxiliaryPower",
  },
  {
    path: "simulation.selfTestResult",
    requirementId: "L15-SET-132",
    labelKey: "device.monitorL15.setup.field.simulation.selfTestResult",
  },
  {
    path: "simulation.startMode",
    requirementId: "L15-SET-211",
    labelKey: "device.monitorL15.setup.field.simulation.startMode",
    hintKey: "device.monitorL15.setup.hint.simulation.startMode",
  },
  {
    path: "simulation.qrsVolumeAtPowerOn",
    requirementId: "L15-SET-212",
    labelKey: "device.monitorL15.setup.field.simulation.qrsVolumeAtPowerOn",
    hintKey: "device.monitorL15.setup.hint.simulation.qrsVolumeAtPowerOn",
  },
];
