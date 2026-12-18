import type { SetupFieldRow } from "./setup-field-row.js";

/** The remaining leaves of the group alarms and the groups sounds, twelveLead and simulation, in the order of the configuration tables (05-alarms, 12-messages-and-sounds, 10-twelve-lead, 03-power-and-setup). */
export const OTHER_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "alarms.apneaLimitS",
    requirementId: "B8-SET-211",
    labelKey: "device.monitorB8.setup.field.alarms.apneaLimitS",
  },
  {
    path: "alarms.priority.tachy",
    requirementId: "B8-SET-212",
    labelKey: "device.monitorB8.setup.field.alarms.priority.tachy",
  },
  {
    path: "alarms.priority.brady",
    requirementId: "B8-SET-213",
    labelKey: "device.monitorB8.setup.field.alarms.priority.brady",
  },
  {
    path: "alarms.priority.vTach",
    requirementId: "B8-SET-214",
    labelKey: "device.monitorB8.setup.field.alarms.priority.vTach",
  },
  {
    path: "alarms.priority.leadsOff",
    requirementId: "B8-SET-215",
    labelKey: "device.monitorB8.setup.field.alarms.priority.leadsOff",
  },
  {
    path: "alarms.priority.spo2High",
    requirementId: "B8-SET-216",
    labelKey: "device.monitorB8.setup.field.alarms.priority.spo2High",
  },
  {
    path: "alarms.priority.spo2Low",
    requirementId: "B8-SET-217",
    labelKey: "device.monitorB8.setup.field.alarms.priority.spo2Low",
  },
  {
    path: "alarms.priority.spo2ProbeOff",
    requirementId: "B8-SET-218",
    labelKey: "device.monitorB8.setup.field.alarms.priority.spo2ProbeOff",
  },
  {
    path: "alarms.priority.nibp",
    requirementId: "B8-SET-219",
    labelKey: "device.monitorB8.setup.field.alarms.priority.nibp",
  },
  {
    path: "alarms.priority.co2",
    requirementId: "B8-SET-220",
    labelKey: "device.monitorB8.setup.field.alarms.priority.co2",
  },
  {
    path: "alarms.priority.rrCo2",
    requirementId: "B8-SET-221",
    labelKey: "device.monitorB8.setup.field.alarms.priority.rrCo2",
  },
  {
    path: "alarms.priority.apneaCo2",
    requirementId: "B8-SET-222",
    labelKey: "device.monitorB8.setup.field.alarms.priority.apneaCo2",
  },
  {
    path: "alarms.priority.temperature",
    requirementId: "B8-SET-223",
    labelKey: "device.monitorB8.setup.field.alarms.priority.temperature",
  },
  {
    path: "alarms.volumeHighMedium",
    requirementId: "B8-SET-224",
    labelKey: "device.monitorB8.setup.field.alarms.volumeHighMedium",
  },
  {
    path: "alarms.volumeLow",
    requirementId: "B8-SET-225",
    labelKey: "device.monitorB8.setup.field.alarms.volumeLow",
  },
  {
    path: "alarms.lightPercent",
    requirementId: "B8-SET-226",
    labelKey: "device.monitorB8.setup.field.alarms.lightPercent",
  },
  {
    path: "alarms.audioOffGroup",
    requirementId: "B8-SET-227",
    labelKey: "device.monitorB8.setup.field.alarms.audioOffGroup",
  },
  {
    path: "alarms.pauseExtendedMin",
    requirementId: "B8-SET-228",
    labelKey: "device.monitorB8.setup.field.alarms.pauseExtendedMin",
  },
  {
    path: "alarms.latching",
    requirementId: "B8-SET-229",
    labelKey: "device.monitorB8.setup.field.alarms.latching",
  },
  {
    path: "alarms.techDeactivation",
    requirementId: "B8-SET-230",
    labelKey: "device.monitorB8.setup.field.alarms.techDeactivation",
  },
  {
    path: "alarms.lowToneRepeat",
    requirementId: "B8-SET-231",
    labelKey: "device.monitorB8.setup.field.alarms.lowToneRepeat",
  },
  {
    path: "sounds.touchVolume",
    requirementId: "B8-SET-300",
    labelKey: "device.monitorB8.setup.field.sounds.touchVolume",
  },
  {
    path: "sounds.alarmToneSet",
    requirementId: "B8-SET-301",
    labelKey: "device.monitorB8.setup.field.sounds.alarmToneSet",
  },
  {
    path: "sounds.reminderVolume",
    requirementId: "B8-SET-303",
    labelKey: "device.monitorB8.setup.field.sounds.reminderVolume",
  },
  {
    path: "twelveLead.patientDataRequired",
    requirementId: "B8-SET-350",
    labelKey: "device.monitorB8.setup.field.twelveLead.patientDataRequired",
  },
  {
    path: "simulation.mains",
    requirementId: "B8-SET-020",
    labelKey: "device.monitorB8.setup.field.simulation.mains",
  },
  {
    path: "simulation.startMode",
    requirementId: "B8-SET-021",
    labelKey: "device.monitorB8.setup.field.simulation.startMode",
  },
];
