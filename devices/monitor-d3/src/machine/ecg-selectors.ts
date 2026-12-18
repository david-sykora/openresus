import { thresholdsInForce } from "../monitoring/arrhythmia-settings.js";
import { alarmSwitchesOf } from "../monitoring/beat-tone.js";
import { ecgConditionsOf } from "../monitoring/ecg-conditions.js";
import { categoryOf } from "./context-holder.js";
import { sourcesOf } from "./ecg-look.js";

import type { PromptEntry } from "../messages/prompt-area.js";
import type { ThresholdsInForce } from "../monitoring/arrhythmia-settings.js";
import type { AlarmSwitches } from "../monitoring/beat-tone.js";
import type { EcgChannel } from "../monitoring/ecg-channel.js";
import type { LeadOffMessage } from "../monitoring/ecg-leads.js";
import type { EcgSettings } from "../monitoring/ecg-settings.js";
import type { ContextHolder } from "./context-holder.js";

/** The ECG settings in force (D3-PWR-091): what the menus and the keys changed since switch-on. */
export function ecgSettingsOf(snapshot: ContextHolder): EcgSettings {
  return snapshot.context.traineeSettings.ecg;
}

/** The ECG channel: the HR, the relearn and the histories of the rows. */
export function ecgChannelOf(snapshot: ContextHolder): EcgChannel {
  return snapshot.context.monitoring.ecg;
}

/**
 * What the alarm system needs from the ECG. The selector raises no alarm.
 */
export interface EcgFacts {
  /** The displayed HR, or `undefined` for no value (D3-ECG-043). */
  readonly hr: number | undefined;
  /** The session time at which the HR got its present value after no value; `undefined` while it has none. */
  readonly hrValidSince: number | undefined;
  /** The ECG1 source is valid (EC05, EC06). */
  readonly ecg1Valid: boolean;
  /** The active lead-off condition with the key of its message (D3-ECG-060 to D3-ECG-062), or `undefined`. */
  readonly leadOff: LeadOffMessage | undefined;
  /** `Pads/Paddles Off` is active (D3-ECG-063). */
  readonly padsOff: boolean;
  /** `Paced` (D3-ECG-082): which pacer arrhythmia alarms may be raised. */
  readonly paced: boolean;
  /** `Arrhythmia`: the non-lethal arrhythmia alarms are allowed (D3-ECG-091). */
  readonly arrhythmia: boolean;
  /** The thresholds of D3-SET-110 to D3-SET-116 for the category in force. */
  readonly thresholds: ThresholdsInForce;
  /** The alarm switches that choose the beat tone. */
  readonly alarmSwitches: AlarmSwitches;
}

/**
 * The ECG facts of the machine state: pure selectors for the alarm system.
 *
 * @param snapshot - The state of the machine.
 * @returns The facts.
 */
export function ecgFactsOf(snapshot: ContextHolder): EcgFacts {
  const channel = ecgChannelOf(snapshot);
  const settings = ecgSettingsOf(snapshot);
  const { context } = snapshot;
  const conditions = ecgConditionsOf(sourcesOf(context.patient, context.therapyCable), settings);
  return {
    hr: channel.hr,
    hrValidSince: channel.hrSince,
    ecg1Valid: channel.valid1,
    leadOff: conditions.leadOff,
    padsOff: conditions.padsOff,
    paced: settings.paced,
    arrhythmia: settings.arrhythmia,
    thresholds: thresholdsInForce(settings, categoryOf(snapshot)),
    alarmSwitches: alarmSwitchesOf(context.traineeSettings.alarms),
  };
}

/**
 * The prompts of 04 that the ECG owns (D3-ECG-051, D3-MSG-004): `Learning ECG` for 15 s from the
 * last trigger of a relearn.
 *
 * @param snapshot - The state of the machine.
 * @returns The prompt entries that apply now.
 */
export function ecgPromptsOf(snapshot: ContextHolder): readonly PromptEntry[] {
  const channel = ecgChannelOf(snapshot);
  return channel.learning && channel.learningSince !== undefined
    ? [{ key: "learningEcg", startedAt: channel.learningSince }]
    : [];
}

/** The `PVCs` line of the ECG block while `Arrhythmia` is on (D3-ECG-040, D3-ECG-046). */
export interface PvcsContent {
  /** The count, or `undefined` for no value. */
  readonly value: number | undefined;
}

/** What the ECG block shows besides its shell (D3-ECG-040). */
export interface EcgBlockContent {
  /** The HR, or `undefined` for no value. */
  readonly hr: number | undefined;
  /** The heart is drawn (D3-ECG-045). */
  readonly heart: boolean;
  /** The `PVCs` line, or `undefined` while `Arrhythmia` is off. */
  readonly pvcs: PvcsContent | undefined;
}

/**
 * The content of the ECG block (D3-ECG-040 to D3-ECG-046): the HR with its heart, and while
 * `Arrhythmia` is on the line `PVCs`: no value with `Pads`, `0` with a valid cable lead (the
 * platform's rhythms carry no premature beats), no value with an invalid cable lead.
 *
 * @param snapshot - The state of the machine.
 * @returns The content.
 */
export function ecgBlockContentOf(snapshot: ContextHolder): EcgBlockContent {
  const channel = ecgChannelOf(snapshot);
  const settings = ecgSettingsOf(snapshot);
  const counts = settings.ecg1 !== "pads" && channel.valid1;
  return {
    hr: channel.hr,
    heart: channel.heart,
    pvcs: settings.arrhythmia ? { value: counts ? 0 : undefined } : undefined,
  };
}
