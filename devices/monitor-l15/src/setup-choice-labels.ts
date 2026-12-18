import type { SchemaChoice, SetupLabelLookups } from "@openresus/device-sdk";
import type { TranslationKey } from "@openresus/i18n";

/**
 * Option labels are keyed by a family (`seconds`, `joules`, ...) and then the
 * value, so the same number can mean seconds in one field and joules in another.
 * The family is a convention of the settings form, not device behaviour.
 * The values themselves come from the Zod schema.
 */
const OPTION_LABELS: ReadonlyMap<string, TranslationKey> = new Map([
  ["seconds.5", "device.monitorL15.setup.choice.seconds.5"],
  ["seconds.10", "device.monitorL15.setup.choice.seconds.10"],
  ["seconds.15", "device.monitorL15.setup.choice.seconds.15"],
  ["seconds.30", "device.monitorL15.setup.choice.seconds.30"],
  ["seconds.45", "device.monitorL15.setup.choice.seconds.45"],
  ["seconds.60", "device.monitorL15.setup.choice.seconds.60"],
  ["seconds.90", "device.monitorL15.setup.choice.seconds.90"],
  ["seconds.120", "device.monitorL15.setup.choice.seconds.120"],
  ["seconds.180", "device.monitorL15.setup.choice.seconds.180"],
  ["seconds.1800", "device.monitorL15.setup.choice.seconds.1800"],
  ["hertz.50", "device.monitorL15.setup.choice.hertz.50"],
  ["hertz.60", "device.monitorL15.setup.choice.hertz.60"],
  ["joules.2", "device.monitorL15.setup.choice.joules.2"],
  ["joules.3", "device.monitorL15.setup.choice.joules.3"],
  ["joules.4", "device.monitorL15.setup.choice.joules.4"],
  ["joules.5", "device.monitorL15.setup.choice.joules.5"],
  ["joules.6", "device.monitorL15.setup.choice.joules.6"],
  ["joules.7", "device.monitorL15.setup.choice.joules.7"],
  ["joules.8", "device.monitorL15.setup.choice.joules.8"],
  ["joules.9", "device.monitorL15.setup.choice.joules.9"],
  ["joules.10", "device.monitorL15.setup.choice.joules.10"],
  ["joules.15", "device.monitorL15.setup.choice.joules.15"],
  ["joules.20", "device.monitorL15.setup.choice.joules.20"],
  ["joules.30", "device.monitorL15.setup.choice.joules.30"],
  ["joules.50", "device.monitorL15.setup.choice.joules.50"],
  ["joules.70", "device.monitorL15.setup.choice.joules.70"],
  ["joules.100", "device.monitorL15.setup.choice.joules.100"],
  ["joules.125", "device.monitorL15.setup.choice.joules.125"],
  ["joules.150", "device.monitorL15.setup.choice.joules.150"],
  ["joules.175", "device.monitorL15.setup.choice.joules.175"],
  ["joules.200", "device.monitorL15.setup.choice.joules.200"],
  ["joules.225", "device.monitorL15.setup.choice.joules.225"],
  ["joules.250", "device.monitorL15.setup.choice.joules.250"],
  ["joules.275", "device.monitorL15.setup.choice.joules.275"],
  ["joules.300", "device.monitorL15.setup.choice.joules.300"],
  ["joules.325", "device.monitorL15.setup.choice.joules.325"],
  ["joules.360", "device.monitorL15.setup.choice.joules.360"],
  ["mmHg.80", "device.monitorL15.setup.choice.mmHg.80"],
  ["mmHg.100", "device.monitorL15.setup.choice.mmHg.100"],
  ["mmHg.120", "device.monitorL15.setup.choice.mmHg.120"],
  ["mmHg.140", "device.monitorL15.setup.choice.mmHg.140"],
  ["mmHg.160", "device.monitorL15.setup.choice.mmHg.160"],
  ["mmHg.180", "device.monitorL15.setup.choice.mmHg.180"],
  ["minutes.2", "device.monitorL15.setup.choice.minutes.2"],
  ["minutes.3", "device.monitorL15.setup.choice.minutes.3"],
  ["minutes.5", "device.monitorL15.setup.choice.minutes.5"],
  ["minutes.10", "device.monitorL15.setup.choice.minutes.10"],
  ["minutes.15", "device.monitorL15.setup.choice.minutes.15"],
  ["minutes.30", "device.monitorL15.setup.choice.minutes.30"],
  ["minutes.60", "device.monitorL15.setup.choice.minutes.60"],
  ["off.off", "device.monitorL15.setup.choice.off.off"],
  ["clockMode.realTime", "device.monitorL15.setup.choice.clockMode.realTime"],
  ["clockMode.elapsed", "device.monitorL15.setup.choice.clockMode.elapsed"],
  ["language.en", "device.monitorL15.setup.choice.language.en"],
  ["language.cs", "device.monitorL15.setup.choice.language.cs"],
  ["language.uk", "device.monitorL15.setup.choice.language.uk"],
  ["manualAccess.manualDirect", "device.monitorL15.setup.choice.manualAccess.manualDirect"],
  ["manualAccess.aedDirect", "device.monitorL15.setup.choice.manualAccess.aedDirect"],
  ["manualAccess.aedConfirmOnce", "device.monitorL15.setup.choice.manualAccess.aedConfirmOnce"],
  ["manualAccess.aedConfirmAlways", "device.monitorL15.setup.choice.manualAccess.aedConfirmAlways"],
  ["manualAccess.aedPasscodeOnce", "device.monitorL15.setup.choice.manualAccess.aedPasscodeOnce"],
  [
    "manualAccess.aedPasscodeAlways",
    "device.monitorL15.setup.choice.manualAccess.aedPasscodeAlways",
  ],
  ["manualAccess.aedRestricted", "device.monitorL15.setup.choice.manualAccess.aedRestricted"],
  ["autoAnalyze.afterFirstShock", "device.monitorL15.setup.choice.autoAnalyze.afterFirstShock"],
  ["pulseCheck.always", "device.monitorL15.setup.choice.pulseCheck.always"],
  ["pulseCheck.afterSecondNsa", "device.monitorL15.setup.choice.pulseCheck.afterSecondNsa"],
  ["pulseCheck.afterEveryNsa", "device.monitorL15.setup.choice.pulseCheck.afterEveryNsa"],
  ["pulseCheck.never", "device.monitorL15.setup.choice.pulseCheck.never"],
  ["initialCpr.analyzeFirst", "device.monitorL15.setup.choice.initialCpr.analyzeFirst"],
  ["initialCpr.cprFirst", "device.monitorL15.setup.choice.initialCpr.cprFirst"],
  ["channel.paddles", "device.monitorL15.setup.choice.channel.paddles"],
  ["channel.none", "device.monitorL15.setup.choice.channel.none"],
  ["channel.cascade", "device.monitorL15.setup.choice.channel.cascade"],
  ["channel.spo2", "device.monitorL15.setup.choice.channel.spo2"],
  ["channel.co2", "device.monitorL15.setup.choice.channel.co2"],
  ["channel.p1", "device.monitorL15.setup.choice.channel.p1"],
  ["channel.p2", "device.monitorL15.setup.choice.channel.p2"],
  ["channel.trend", "device.monitorL15.setup.choice.channel.trend"],
  ["channel.I", "device.monitorL15.setup.choice.channel.I"],
  ["channel.II", "device.monitorL15.setup.choice.channel.II"],
  ["channel.III", "device.monitorL15.setup.choice.channel.III"],
  ["channel.aVR", "device.monitorL15.setup.choice.channel.aVR"],
  ["channel.aVL", "device.monitorL15.setup.choice.channel.aVL"],
  ["channel.aVF", "device.monitorL15.setup.choice.channel.aVF"],
  ["channel.V1", "device.monitorL15.setup.choice.channel.V1"],
  ["channel.V2", "device.monitorL15.setup.choice.channel.V2"],
  ["channel.V3", "device.monitorL15.setup.choice.channel.V3"],
  ["channel.V4", "device.monitorL15.setup.choice.channel.V4"],
  ["channel.V5", "device.monitorL15.setup.choice.channel.V5"],
  ["channel.V6", "device.monitorL15.setup.choice.channel.V6"],
  ["co2Units.mmHg", "device.monitorL15.setup.choice.co2Units.mmHg"],
  ["co2Units.kPa", "device.monitorL15.setup.choice.co2Units.kPa"],
  ["co2Units.volPercent", "device.monitorL15.setup.choice.co2Units.volPercent"],
  ["temperatureUnit.celsius", "device.monitorL15.setup.choice.temperatureUnit.celsius"],
  ["temperatureUnit.fahrenheit", "device.monitorL15.setup.choice.temperatureUnit.fahrenheit"],
  ["channelCount.3", "device.monitorL15.setup.choice.channelCount.3"],
  ["channelCount.4", "device.monitorL15.setup.choice.channelCount.4"],
  ["arrangement.standard", "device.monitorL15.setup.choice.arrangement.standard"],
  ["arrangement.cabrera", "device.monitorL15.setup.choice.arrangement.cabrera"],
  ["summaryFormat.short", "device.monitorL15.setup.choice.summaryFormat.short"],
  ["summaryFormat.medium", "device.monitorL15.setup.choice.summaryFormat.medium"],
  ["summaryFormat.long", "device.monitorL15.setup.choice.summaryFormat.long"],
  ["ecgMode.monitor", "device.monitorL15.setup.choice.ecgMode.monitor"],
  ["ecgMode.diagnostic", "device.monitorL15.setup.choice.ecgMode.diagnostic"],
  ["report.twelveLead", "device.monitorL15.setup.choice.report.twelveLead"],
  ["report.eventSummary", "device.monitorL15.setup.choice.report.eventSummary"],
  ["report.vitalSigns", "device.monitorL15.setup.choice.report.vitalSigns"],
  ["report.snapshot", "device.monitorL15.setup.choice.report.snapshot"],
  ["pacingMode.demand", "device.monitorL15.setup.choice.pacingMode.demand"],
  ["pacingMode.nonDemand", "device.monitorL15.setup.choice.pacingMode.nonDemand"],
  ["selfTest.pass", "device.monitorL15.setup.choice.selfTest.pass"],
  ["selfTest.fail", "device.monitorL15.setup.choice.selfTest.fail"],
  ["startMode.instant", "device.monitorL15.setup.choice.startMode.instant"],
  ["startMode.realistic", "device.monitorL15.setup.choice.startMode.realistic"],
  ["eventKey.generic", "device.monitorL15.menu.events.event.generic"],
  ["eventKey.oxygen", "device.monitorL15.menu.events.event.oxygen"],
  ["eventKey.ivAccess", "device.monitorL15.menu.events.event.ivAccess"],
  ["eventKey.nitroglycerin", "device.monitorL15.menu.events.event.nitroglycerin"],
  ["eventKey.morphine", "device.monitorL15.menu.events.event.morphine"],
  ["eventKey.cancelLast", "device.monitorL15.menu.events.event.cancelLast"],
  ["eventKey.intubation", "device.monitorL15.menu.events.event.intubation"],
  ["eventKey.cpr", "device.monitorL15.menu.events.event.cpr"],
  ["eventKey.epinephrine", "device.monitorL15.menu.events.event.epinephrine"],
  ["eventKey.atropine", "device.monitorL15.menu.events.event.atropine"],
  ["eventKey.lidocaine", "device.monitorL15.menu.events.event.lidocaine"],
  ["eventKey.asa", "device.monitorL15.menu.events.event.asa"],
  ["eventKey.heparin", "device.monitorL15.menu.events.event.heparin"],
  ["eventKey.thrombolytic", "device.monitorL15.menu.events.event.thrombolytic"],
  ["eventKey.glucose", "device.monitorL15.menu.events.event.glucose"],
  ["eventKey.naloxone", "device.monitorL15.menu.events.event.naloxone"],
  ["eventKey.transport", "device.monitorL15.menu.events.event.transport"],
  ["eventKey.adenosine", "device.monitorL15.menu.events.event.adenosine"],
  ["eventKey.vasopressin", "device.monitorL15.menu.events.event.vasopressin"],
  ["eventKey.amiodarone", "device.monitorL15.menu.events.event.amiodarone"],
  ["eventKey.dopamine", "device.monitorL15.menu.events.event.dopamine"],
  ["eventKey.bicarb", "device.monitorL15.menu.events.event.bicarb"],
]);

/** Which label family a field uses. Absent for controls that have no closed choices. */
const FAMILY_BY_PATH: ReadonlyMap<string, string> = new Map([
  ["general.menuTimeoutS", "seconds"],
  ["general.lineFilterHz", "hertz"],
  ["general.clockMode", "clockMode"],
  ["general.language", "language"],
  ["manual.internalPaddlesDefaultEnergyJ", "joules"],
  ["manual.padsDefaultEnergyJ", "joules"],
  ["manual.energyProtocolJ", "joules"],
  ["manual.manualAccess", "manualAccess"],
  ["aed.energyProtocolJ", "joules"],
  ["aed.autoAnalyze", "autoAnalyze"],
  ["aed.pulseCheck", "pulseCheck"],
  ["aed.cprTimeAfterShockS", "seconds"],
  ["aed.cprTimeAfterNoShockS", "seconds"],
  ["aed.initialCpr", "initialCpr"],
  ["aed.initialCprTimeS", "seconds"],
  ["aed.preShockCprS", "seconds"],
  ["monitoring.channel1Default", "channel"],
  ["monitoring.channel2", "channel"],
  ["monitoring.channel3", "channel"],
  ["monitoring.co2Units", "co2Units"],
  ["monitoring.nibpInitialPressureMmHg", "mmHg"],
  ["monitoring.nibpIntervalMin", "minutes"],
  ["monitoring.temperatureUnit", "temperatureUnit"],
  ["twelveLead.format.channelCount", "channelCount"],
  ["twelveLead.format.arrangement", "arrangement"],
  ["events.eventKeys", "eventKey"],
  ["eventSummary.format", "summaryFormat"],
  ["printer.ecgMode", "ecgMode"],
  ["transmission.defaultReport", "report"],
  ["pacing.mode", "pacingMode"],
  ["simulation.selfTestResult", "selfTest"],
  ["simulation.startMode", "startMode"],
]);

/** Fields whose `off` value shares the word Off, not the family's other labels. */
const OFF_LABEL_PATHS: ReadonlySet<string> = new Set([
  "aed.preShockCprS",
  "aed.autoAnalyze",
  "aed.initialCpr",
  "monitoring.nibpIntervalMin",
]);

/**
 * Translation key of one closed choice. `undefined` when the field has no
 * choice labels (a toggle, a number, a text, a list).
 *
 * @param path - Dot path of the field.
 * @param value - A value from `schemaChoiceValues`.
 * @returns The catalogue key, or `undefined` when this field has no choice labels.
 */
export function setupOptionLabelKey(path: string, value: SchemaChoice): TranslationKey | undefined {
  const family = value === "off" && OFF_LABEL_PATHS.has(path) ? "off" : FAMILY_BY_PATH.get(path);
  if (family === undefined) {
    return undefined;
  }
  return OPTION_LABELS.get(`${family}.${String(value)}`);
}

/** Group names of the setup form, keyed by the first path segment of a field. */
const GROUP_LABELS: ReadonlyMap<string, TranslationKey> = new Map([
  ["general", "device.monitorL15.setup.group.general"],
  ["manual", "device.monitorL15.setup.group.manual"],
  ["aed", "device.monitorL15.setup.group.aed"],
  ["metronome", "device.monitorL15.setup.group.metronome"],
  ["pacing", "device.monitorL15.setup.group.pacing"],
  ["monitoring", "device.monitorL15.setup.group.monitoring"],
  ["twelveLead", "device.monitorL15.setup.group.twelveLead"],
  ["events", "device.monitorL15.setup.group.events"],
  ["alarms", "device.monitorL15.setup.group.alarms"],
  ["eventSummary", "device.monitorL15.setup.group.eventSummary"],
  ["printer", "device.monitorL15.setup.group.printer"],
  ["transmission", "device.monitorL15.setup.group.transmission"],
  ["co2", "device.monitorL15.setup.group.co2"],
  ["simulation", "device.monitorL15.setup.group.simulation"],
]);

/** Results of the derived setup values, keyed by derived id and result. */
const DERIVED_RESULT_LABELS: ReadonlyMap<string, TranslationKey> = new Map([
  ["startMode.manual", "device.monitorL15.setup.derived.manual"],
  ["startMode.aed", "device.monitorL15.setup.derived.aed"],
  ["startMode.advisory", "device.monitorL15.setup.derived.advisory"],
]);

/**
 * Translation key of a group of the setup form.
 *
 * @param group - The group of a field descriptor.
 * @returns The catalogue key, or `undefined` for a group this device does not have.
 */
export function setupGroupLabelKey(group: string): TranslationKey | undefined {
  return GROUP_LABELS.get(group);
}

/**
 * Translation key of one result of a derived setup value.
 *
 * @param derivedId - Id of the derived value.
 * @param result - A result its `compute` returns.
 * @returns The catalogue key, or `undefined` when the device has no label for it.
 */
export function setupDerivedResultLabelKey(
  derivedId: string,
  result: string,
): TranslationKey | undefined {
  return DERIVED_RESULT_LABELS.get(`${derivedId}.${result}`);
}

/** The label lookups the settings form asks of MonitorL15. */
export const monitorL15SetupLabels: SetupLabelLookups = {
  option: setupOptionLabelKey,
  group: setupGroupLabelKey,
  derivedResult: setupDerivedResultLabelKey,
};
