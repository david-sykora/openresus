import type { SetupFieldRow } from "./setup-field-row.js";

/** Factory-table leaves from General through Pacing. */
export const EARLY_FIELD_ROWS: readonly SetupFieldRow[] = [
  {
    path: "general.menuTimeoutS",
    requirementId: "L15-SET-011",
    labelKey: "device.monitorL15.setup.field.general.menuTimeoutS",
    hintKey: "device.monitorL15.setup.hint.general.menuTimeoutS",
  },
  {
    path: "general.lineFilterHz",
    requirementId: "L15-SET-012",
    labelKey: "device.monitorL15.setup.field.general.lineFilterHz",
    hintKey: "device.monitorL15.setup.hint.general.lineFilterHz",
  },
  {
    path: "general.clockMode",
    requirementId: "L15-SET-013",
    labelKey: "device.monitorL15.setup.field.general.clockMode",
  },
  {
    path: "general.language",
    requirementId: "L15-SET-014",
    labelKey: "device.monitorL15.setup.field.general.language",
  },
  {
    path: "general.siteNumber",
    requirementId: "L15-SET-015",
    labelKey: "device.monitorL15.setup.field.general.siteNumber",
    hintKey: "device.monitorL15.setup.hint.general.siteNumber",
  },
  {
    path: "general.deviceId",
    requirementId: "L15-SET-016",
    labelKey: "device.monitorL15.setup.field.general.deviceId",
    hintKey: "device.monitorL15.setup.hint.general.deviceId",
  },
  {
    path: "general.autoLog",
    requirementId: "L15-SET-017",
    labelKey: "device.monitorL15.setup.field.general.autoLog",
  },
  {
    path: "general.trendSummaryInEventSummary",
    requirementId: "L15-SET-018",
    labelKey: "device.monitorL15.setup.field.general.trendSummaryInEventSummary",
  },
  {
    path: "manual.internalPaddlesDefaultEnergyJ",
    requirementId: "L15-SET-026",
    labelKey: "device.monitorL15.setup.field.manual.internalPaddlesDefaultEnergyJ",
    hintKey: "device.monitorL15.setup.hint.manual.internalPaddlesDefaultEnergyJ",
  },
  {
    path: "manual.syncAfterShock",
    requirementId: "L15-SET-020",
    labelKey: "device.monitorL15.setup.field.manual.syncAfterShock",
  },
  {
    path: "manual.padsDefaultEnergyJ",
    requirementId: "L15-SET-021",
    labelKey: "device.monitorL15.setup.field.manual.padsDefaultEnergyJ",
    hintKey: "device.monitorL15.setup.hint.manual.padsDefaultEnergyJ",
  },
  {
    path: "manual.energyProtocolJ",
    requirementId: "L15-SET-022",
    labelKey: "device.monitorL15.setup.field.manual.energyProtocolJ",
    hintKey: "device.monitorL15.setup.hint.manual.energyProtocolJ",
  },
  {
    path: "manual.voicePrompts",
    requirementId: "L15-SET-023",
    labelKey: "device.monitorL15.setup.field.manual.voicePrompts",
  },
  {
    path: "manual.shockTone",
    requirementId: "L15-SET-024",
    labelKey: "device.monitorL15.setup.field.manual.shockTone",
  },
  {
    path: "manual.manualAccess",
    requirementId: "L15-SET-025",
    labelKey: "device.monitorL15.setup.field.manual.manualAccess",
  },
  {
    path: "aed.passcode",
    requirementId: "L15-SET-030",
    labelKey: "device.monitorL15.setup.field.aed.passcode",
    hintKey: "device.monitorL15.setup.hint.aed.passcode",
  },
  {
    path: "aed.energyProtocolJ",
    requirementId: "L15-SET-031",
    labelKey: "device.monitorL15.setup.field.aed.energyProtocolJ",
    hintKey: "device.monitorL15.setup.hint.aed.energyProtocolJ",
  },
  {
    path: "aed.autoAnalyze",
    requirementId: "L15-SET-032",
    labelKey: "device.monitorL15.setup.field.aed.autoAnalyze",
  },
  {
    path: "aed.motionDetection",
    requirementId: "L15-SET-033",
    labelKey: "device.monitorL15.setup.field.aed.motionDetection",
  },
  {
    path: "aed.pulseCheck",
    requirementId: "L15-SET-034",
    labelKey: "device.monitorL15.setup.field.aed.pulseCheck",
  },
  {
    path: "aed.stackedShocks",
    requirementId: "L15-SET-035",
    labelKey: "device.monitorL15.setup.field.aed.stackedShocks",
  },
  {
    path: "aed.cprTimeAfterShockS",
    requirementId: "L15-SET-036",
    labelKey: "device.monitorL15.setup.field.aed.cprTimeAfterShockS",
  },
  {
    path: "aed.cprTimeAfterNoShockS",
    requirementId: "L15-SET-037",
    labelKey: "device.monitorL15.setup.field.aed.cprTimeAfterNoShockS",
  },
  {
    path: "aed.initialCpr",
    requirementId: "L15-SET-038",
    labelKey: "device.monitorL15.setup.field.aed.initialCpr",
  },
  {
    path: "aed.initialCprTimeS",
    requirementId: "L15-SET-039",
    labelKey: "device.monitorL15.setup.field.aed.initialCprTimeS",
  },
  {
    path: "aed.preShockCprS",
    requirementId: "L15-SET-040",
    labelKey: "device.monitorL15.setup.field.aed.preShockCprS",
  },
  {
    path: "metronome.metronome",
    requirementId: "L15-SET-050",
    labelKey: "device.monitorL15.setup.field.metronome.metronome",
  },
  {
    path: "metronome.adultNoAirwayRatio",
    requirementId: "L15-SET-051",
    labelKey: "device.monitorL15.setup.field.metronome.adultNoAirwayRatio",
  },
  {
    path: "metronome.adultAirwayRatio",
    requirementId: "L15-SET-052",
    labelKey: "device.monitorL15.setup.field.metronome.adultAirwayRatio",
  },
  {
    path: "metronome.youthNoAirwayRatio",
    requirementId: "L15-SET-053",
    labelKey: "device.monitorL15.setup.field.metronome.youthNoAirwayRatio",
  },
  {
    path: "metronome.youthAirwayRatio",
    requirementId: "L15-SET-054",
    labelKey: "device.monitorL15.setup.field.metronome.youthAirwayRatio",
  },
  {
    path: "pacing.ratePpm",
    requirementId: "L15-SET-060",
    labelKey: "device.monitorL15.setup.field.pacing.ratePpm",
  },
  {
    path: "pacing.currentMa",
    requirementId: "L15-SET-061",
    labelKey: "device.monitorL15.setup.field.pacing.currentMa",
  },
  {
    path: "pacing.mode",
    requirementId: "L15-SET-062",
    labelKey: "device.monitorL15.setup.field.pacing.mode",
  },
  {
    path: "pacing.internalPacerDetection",
    requirementId: "L15-SET-063",
    labelKey: "device.monitorL15.setup.field.pacing.internalPacerDetection",
  },
];
