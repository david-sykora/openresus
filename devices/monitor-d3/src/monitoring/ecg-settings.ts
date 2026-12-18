import type { MonitorD3Mode, MonitorD3SetupProfile } from "@openresus/protocol";

import { leadsOfSetting } from "../ecg-lead-table.js";

import type { LeadName, LeadSetting } from "../ecg-lead-table.js";

/** The choices of ECG1: a cable lead or the pads (D3-ECG-005). */
export type Ecg1Choice = LeadName | "pads";

/** The gains of an ECG row (D3-ECG-021). */
export type EcgGain = MonitorD3SetupProfile["ecg"]["gain"];

/** The sweep speeds of the ECG rows in mm/s (D3-ECG-026). */
export type EcgSweep = MonitorD3SetupProfile["ecg"]["sweepMmPerS"];

/** The filter of the cable leads (D3-ECG-030). */
export type EcgFilter = "monitor" | "therapy" | "diagnostic";

/** The filters in the order of the knob (D3-ECG-030). */
export const ECG_FILTERS: readonly EcgFilter[] = ["monitor", "therapy", "diagnostic"];

/** The gains in the order of the `gain` key (D3-ECG-021, D3-ECG-022). */
export const GAIN_ORDER: readonly EcgGain[] = ["x0.25", "x0.5", "x1", "x2", "x4", "auto"];

/** The settings of `Arrh. Threshold` that feed the derived alarms (D3-ECG-094, D3-SET-110 to D3-SET-116). */
export interface ArrhThresholds {
  readonly asystoleDelayS: number;
  readonly vtachRateBpm: number;
  readonly vbrdRateBpm: number;
  readonly extremeTachyAduBpm: number;
  readonly extremeTachyPedBpm: number;
  readonly extremeBradyAduBpm: number;
  readonly extremeBradyPedBpm: number;
}

/**
 * Everything the trainee changes in the ECG menus and with the keys `lead` and `gain` (D3-PWR-091):
 * it lives in the trainee settings and starts from the profile at every switch-on (D3-SET-100 to
 * D3-SET-116).
 */
export interface EcgSettings {
  /** `Lead Set` (D3-SET-100). */
  readonly leadSet: LeadSetting;
  /** ECG1 (D3-SET-101): a cable lead or the pads. */
  readonly ecg1: Ecg1Choice;
  /** The ECG1 choice before the Pacer or AED mode took it; `undefined` outside them (D3-ECG-009). */
  readonly ecg1Saved: Ecg1Choice | undefined;
  /** The lead of ECG2 (D3-SET-102); it exists with `fiveLead` only. */
  readonly ecg2: LeadName;
  /** The gain of ECG1 (D3-SET-103). */
  readonly gain1: EcgGain;
  /** The gain of ECG2; `X 1` at switch-on (D3-ECG-023). */
  readonly gain2: EcgGain;
  /** `Sweep` (D3-SET-104). */
  readonly sweepMmPerS: EcgSweep;
  /** The filter of the cable leads (D3-SET-105). */
  readonly filter: EcgFilter;
  /** `Notch Filter` with `Diagnostic` (D3-ECG-034). */
  readonly notchOn: boolean;
  /** `QRS Volume` (D3-SET-107). */
  readonly qrsVolume: number;
  /** `Paced` (D3-SET-108). */
  readonly paced: boolean;
  /** `Arrhythmia` (D3-SET-109). */
  readonly arrhythmia: boolean;
  /** The threshold items that feed derived alarms (D3-SET-110 to D3-SET-116). */
  readonly thresholds: ArrhThresholds;
}

/**
 * The ECG settings at a switch-on (D3-SET-100 to D3-SET-116, D3-ECG-023).
 *
 * @param profile - The setup profile in force.
 * @returns The settings.
 */
export function initialEcgSettings(profile: MonitorD3SetupProfile): EcgSettings {
  const { ecg } = profile;
  return {
    leadSet: ecg.leadSet,
    ecg1: ecg.ecg1Lead,
    ecg1Saved: undefined,
    ecg2: ecg.ecg2Lead,
    gain1: ecg.gain,
    gain2: "x1",
    sweepMmPerS: ecg.sweepMmPerS,
    filter: ecg.bandwidth,
    notchOn: true,
    qrsVolume: ecg.qrsVolume,
    paced: ecg.paced,
    arrhythmia: ecg.arrhythmia,
    thresholds: {
      asystoleDelayS: ecg.asystoleDelayS,
      vtachRateBpm: ecg.vtachRateBpm,
      vbrdRateBpm: ecg.vbrdRateBpm,
      extremeTachyAduBpm: ecg.extremeTachyAduBpm,
      extremeTachyPedBpm: ecg.extremeTachyPedBpm,
      extremeBradyAduBpm: ecg.extremeBradyAduBpm,
      extremeBradyPedBpm: ecg.extremeBradyPedBpm,
    },
  };
}

/**
 * The choices of ECG1 in the order of the `lead` key (D3-ECG-005, D3-ECG-006): the cable leads of
 * the `Lead Set`, then `Pads`; Pacer mode offers the cable leads only; AED mode offers none.
 *
 * @param leadSet - The `Lead Set`.
 * @param mode - The mode of the device.
 * @returns The choices.
 */
export function ecg1ChoicesOf(leadSet: LeadSetting, mode: MonitorD3Mode): readonly Ecg1Choice[] {
  const leads = leadsOfSetting(leadSet);
  switch (mode) {
    case "aed":
      return [];
    case "pacer":
      return leads;
    case "monitor":
    case "manual":
      return [...leads, "pads"];
  }
}

/** The leads ECG2 may take: the cable leads of the set except the ECG1 lead (D3-ECG-010). */
export function ecg2ChoicesOf(settings: EcgSettings): readonly LeadName[] {
  return leadsOfSetting(settings.leadSet).filter((lead) => lead !== settings.ecg1);
}

/** The lead ECG1 takes when its lead is not offered any more (D3-ECG-012). */
const FALLBACK_LEAD: LeadName = "II";

/** The first lead of the set that ECG1 does not show (D3-ECG-011, D3-ECG-012). */
function firstFreeLead(leadSet: LeadSetting, taken: Ecg1Choice): LeadName {
  return leadsOfSetting(leadSet).find((lead) => lead !== taken) ?? "I";
}

/**
 * Sets ECG1 (D3-ECG-008, D3-ECG-011): when ECG1 takes the lead of ECG2 the two swap; when the former
 * choice was `Pads`, ECG2 takes the first cable lead that ECG1 does not use.
 *
 * @param settings - The settings in force.
 * @param choice - The new ECG1 choice.
 * @returns The new settings; the same object when nothing changes.
 */
export function withEcg1(settings: EcgSettings, choice: Ecg1Choice): EcgSettings {
  if (choice === settings.ecg1) {
    return settings;
  }
  if (choice !== settings.ecg2) {
    return { ...settings, ecg1: choice };
  }
  const former = settings.ecg1;
  return {
    ...settings,
    ecg1: choice,
    ecg2: former === "pads" ? firstFreeLead(settings.leadSet, choice) : former,
  };
}

/**
 * The next choice of the `lead` key (D3-ECG-007): the next of D3-ECG-005 in the order of D3-ECG-006,
 * the first after the last; a choice that is not in the list (Pacer mode with `Pads` cannot happen) starts at the first.
 *
 * @param settings - The settings in force.
 * @param mode - The mode of the device.
 * @returns The new settings; the same object in AED mode.
 */
export function withNextLead(settings: EcgSettings, mode: MonitorD3Mode): EcgSettings {
  const choices = ecg1ChoicesOf(settings.leadSet, mode);
  const [first] = choices;
  if (first === undefined) {
    return settings;
  }
  const index = choices.indexOf(settings.ecg1);
  return withEcg1(settings, choices.at((index + 1) % choices.length) ?? first);
}

/**
 * Sets ECG2 (D3-ECG-010): a cable lead other than the ECG1 lead; with `threeLead` ECG2 does not exist.
 *
 * @param settings - The settings in force.
 * @param lead - The new lead.
 * @returns The new settings; the same object when the lead is not offered.
 */
export function withEcg2(settings: EcgSettings, lead: LeadName): EcgSettings {
  return ecg2ChoicesOf(settings).includes(lead) && settings.leadSet === "fiveLead"
    ? { ...settings, ecg2: lead }
    : settings;
}

/**
 * Sets the `Lead Set` (D3-ECG-012): an ECG1 lead the new set does not offer becomes `II`, an ECG2
 * lead it does not offer becomes the first free lead of the set.
 *
 * @param settings - The settings in force.
 * @param leadSet - The new `Lead Set`.
 * @returns The new settings.
 */
export function withLeadSet(settings: EcgSettings, leadSet: LeadSetting): EcgSettings {
  const offered = leadsOfSetting(leadSet);
  const ecg1 =
    settings.ecg1 === "pads" || offered.includes(settings.ecg1) ? settings.ecg1 : FALLBACK_LEAD;
  const keepsEcg2 = offered.includes(settings.ecg2) && settings.ecg2 !== ecg1;
  return {
    ...settings,
    leadSet,
    ecg1,
    ecg2: keepsEcg2 ? settings.ecg2 : firstFreeLead(leadSet, ecg1),
  };
}

/**
 * The next gain of the `gain` key (D3-ECG-022): `Auto` after `X 4`, `X 0.25` after `Auto`.
 *
 * @param gain - The gain in force.
 * @returns The next gain.
 */
export function nextGainOf(gain: EcgGain): EcgGain {
  const index = GAIN_ORDER.indexOf(gain);
  return GAIN_ORDER.at((index + 1) % GAIN_ORDER.length) ?? "x1";
}

/**
 * Sets the filter of the cable leads (D3-ECG-030, D3-ECG-034): the notch is on each time
 * `Diagnostic` is chosen.
 *
 * @param settings - The settings in force.
 * @param filter - The new filter.
 * @returns The new settings.
 */
export function withFilter(settings: EcgSettings, filter: EcgFilter): EcgSettings {
  return {
    ...settings,
    filter,
    notchOn: filter === "diagnostic" && settings.filter !== "diagnostic" ? true : settings.notchOn,
  };
}

/**
 * The filter the label shows (D3-ECG-030, D3-ECG-031): `Therapy` with `Pads`, else the cable setting.
 *
 * @param settings - The settings in force.
 * @returns The filter of ECG1.
 */
export function filterOf(settings: EcgSettings): EcgFilter {
  return settings.ecg1 === "pads" ? "therapy" : settings.filter;
}

/**
 * Whether the notch label shows (D3-ECG-033, D3-ECG-034): always with `Monitor` and `Therapy`, with
 * `Diagnostic` only while the notch is on.
 *
 * @param settings - The settings in force.
 * @returns `true` while the label shows.
 */
export function notchShown(settings: EcgSettings): boolean {
  return filterOf(settings) !== "diagnostic" || settings.notchOn;
}

/**
 * The ECG settings on entering a mode (D3-ECG-009, EC03, EC04): Manual Defib sets `Pads`; Pacer
 * sets lead II of the cable and remembers the choice; AED sets `Pads` and remembers the choice;
 * Monitor keeps the choice.
 *
 * @param settings - The settings in force.
 * @param mode - The mode entered.
 * @returns The new settings.
 */
export function enteringMode(settings: EcgSettings, mode: MonitorD3Mode): EcgSettings {
  switch (mode) {
    case "monitor":
      return settings;
    case "manual":
      return withEcg1(settings, "pads");
    case "pacer":
      return { ...withEcg1(settings, "II"), ecg1Saved: settings.ecg1 };
    case "aed":
      return { ...withEcg1(settings, "pads"), ecg1Saved: settings.ecg1 };
  }
}

/**
 * The ECG settings on leaving a mode (D3-ECG-009): leaving Pacer and AED restores the choice in
 * force before the entry.
 *
 * @param settings - The settings in force.
 * @param mode - The mode left.
 * @returns The new settings.
 */
export function leavingMode(settings: EcgSettings, mode: MonitorD3Mode): EcgSettings {
  if ((mode !== "pacer" && mode !== "aed") || settings.ecg1Saved === undefined) {
    return settings;
  }
  return { ...withEcg1(settings, settings.ecg1Saved), ecg1Saved: undefined };
}
