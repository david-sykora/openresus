import type { PatientSnapshot } from "@openresus/protocol";
import type { EcgLead } from "@openresus/waveforms";

import { pickAutoGain } from "./ecg-gain.js";
import { drawnLeadOf, isChoiceValid, isLeadValid } from "./ecg-leads.js";
import { withTrace } from "./ecg-trace.js";
import { displayedRateOf, HR_HOLD_MS, HR_NO_QRS_MS, heartRateOf, withBeat } from "./heart-rate.js";

import type { PatientCategory } from "../machine/trainee-settings.js";
import type { AutoGain } from "./ecg-gain.js";
import type { EcgSourceInput } from "./ecg-leads.js";
import type { Ecg1Choice, EcgSettings } from "./ecg-settings.js";
import type { Trace } from "./ecg-trace.js";

/** `Learning ECG` shows this long from the last trigger (D3-ECG-051). */
export const LEARNING_MS = 15_000;

/** The heart shows this long at each QRS that drives the HR (D3-ECG-045). */
export const HEART_MS = 200;

/** The settings the channel reacts to when they change: its triggers (D3-ECG-050). */
interface Observed {
  readonly ecg1: Ecg1Choice;
  readonly category: PatientCategory;
  readonly paced: boolean;
  readonly arrhythmia: boolean;
}

/** The ECG channel (04, "ECG"): the source state EC, the HR, the relearn and the traces of the two rows. */
export interface EcgChannel {
  /** ECG1 was valid at the last look (the states `valid` and `invalid` of 04). */
  readonly valid1: boolean;
  /** What the triggers compare with; `undefined` before the first look. */
  readonly observed: Observed | undefined;
  /** The times of the last QRS complexes while ECG1 is valid, 13 at most (D3-ECG-041). */
  readonly beats: readonly number[];
  /** The time of the last QRS while ECG1 is valid. */
  readonly lastQrsAt: number | undefined;
  /** The HR shown, or `undefined` for no value (D3-ECG-043). */
  readonly hr: number | undefined;
  /** The whole second of the clock the HR was drawn for (D3-ECG-041: redrawn each second). */
  readonly hrSecond: number | undefined;
  /** The time the HR got its present value after no value; the alarm system reads it. */
  readonly hrSince: number | undefined;
  /** The HR shows no value until this time (`timer.hrHold`, D3-ECG-052). */
  readonly holdUntil: number | undefined;
  /** `Learning ECG` shows until this time (`timer.relearn`, D3-ECG-051). */
  readonly learningUntil: number | undefined;
  /** The time of the last trigger: the prompt started then (D3-MSG-004). */
  readonly learningSince: number | undefined;
  /** The heart is drawn until this time (D3-ECG-045). */
  readonly heartUntil: number | undefined;
  /** `Learning ECG` shows now (the prompt of D3-MSG-004); set at every look and wake. */
  readonly learning: boolean;
  /** The heart is drawn now (D3-ECG-045); set at every look, QRS and wake. */
  readonly heart: boolean;
  /** The history of ECG1 and of ECG2 (D3-ECG-027). */
  readonly trace1: Trace;
  readonly trace2: Trace;
  /** What `Auto` picked for each row (D3-ECG-024). */
  readonly auto1: AutoGain | undefined;
  readonly auto2: AutoGain | undefined;
}

/** The channel at a switch-on: nothing seen (D3-ECG-050). */
export const FRESH_ECG: EcgChannel = {
  valid1: false,
  observed: undefined,
  beats: [],
  lastQrsAt: undefined,
  hr: undefined,
  hrSecond: undefined,
  hrSince: undefined,
  holdUntil: undefined,
  learningUntil: undefined,
  learningSince: undefined,
  heartUntil: undefined,
  learning: false,
  heart: false,
  trace1: [],
  trace2: [],
  auto1: undefined,
  auto2: undefined,
};

/** What the channel reads at a look (D3-ECG-001, D3-ECG-020): the sources, the settings and the rows. */
export interface EcgLook {
  readonly sources: EcgSourceInput;
  readonly settings: EcgSettings;
  readonly category: PatientCategory;
  readonly patient: PatientSnapshot | undefined;
  /** The height of the ECG1 row and of the ECG2 row (`undefined` while no row shows ECG2) in px; `Auto` needs it. */
  readonly rowHeights: readonly [number, number | undefined];
}

/** Sets the two flags the screen reads from the times they stand for. */
function withFlags(state: EcgChannel, nowMs: number): EcgChannel {
  return { ...state, learning: isLearning(state, nowMs), heart: isHeartOn(state, nowMs) };
}

/**
 * Starts a relearn (D3-ECG-050 to D3-ECG-052): `Learning ECG` shows for 15 s from now and a new
 * trigger restarts the 15 s; a relearn with a hold also blanks the HR for 8 s from now.
 *
 * @param state - The channel.
 * @param nowMs - The time of the trigger.
 * @param hold - The trigger is a change of the ECG1 lead or source or the source becoming valid.
 * @returns The new channel.
 */
export function relearn(state: EcgChannel, nowMs: number, hold: boolean): EcgChannel {
  return withFlags(
    {
      ...state,
      learningSince: nowMs,
      learningUntil: nowMs + LEARNING_MS,
      holdUntil: hold ? nowMs + HR_HOLD_MS : state.holdUntil,
      hr: hold ? undefined : state.hr,
      hrSecond: hold ? undefined : state.hrSecond,
    },
    nowMs,
  );
}

/** What a change of the observed settings triggers: a relearn, and whether it holds the HR. */
interface SettingsTriggers {
  readonly any: boolean;
  readonly hold: boolean;
}

/** The triggers of a change of the observed settings (D3-ECG-050): `hold` for an ECG1 lead or source change. */
function settingsTriggers(before: Observed | undefined, now: Observed): SettingsTriggers {
  if (before === undefined) {
    return { any: false, hold: false };
  }
  const hold = before.ecg1 !== now.ecg1;
  const other =
    before.category !== now.category ||
    before.paced !== now.paced ||
    (!before.arrhythmia && now.arrhythmia);
  return { any: hold || other, hold };
}

/** The lead each row draws now: `undefined` for the dashed line (D3-ECG-027, D3-ECG-060). */
function drawnLeads(look: EcgLook): readonly [EcgLead | undefined, EcgLead | undefined] {
  const { settings, sources } = look;
  const first = isChoiceValid(settings.ecg1, sources) ? drawnLeadOf(settings.ecg1) : undefined;
  const secondValid = settings.leadSet === "fiveLead" && isLeadValid(sources.leads, settings.ecg2);
  return [first, secondValid ? drawnLeadOf(settings.ecg2) : undefined];
}

/** Evaluates `Auto` again when its lead, rhythm or row height changed (D3-ECG-024). */
function autoOf(
  current: AutoGain | undefined,
  gain: string,
  lead: EcgLead | undefined,
  rowHeight: number | undefined,
  look: EcgLook,
  nowMs: number,
): AutoGain | undefined {
  if (gain !== "auto" || rowHeight === undefined) {
    return current;
  }
  const picked = pickAutoGain(look.patient, lead, rowHeight, nowMs);
  return current?.key === picked.key ? current : picked;
}

/** The HR for the second the clock is in (D3-ECG-041 to D3-ECG-043). */
function withRate(state: EcgChannel, pediatric: boolean, nowMs: number): EcgChannel {
  const quiet = state.lastQrsAt === undefined || nowMs >= state.lastQrsAt + HR_NO_QRS_MS;
  const held = state.holdUntil !== undefined && nowMs < state.holdUntil;
  if (!state.valid1 || quiet || held) {
    return { ...state, hr: undefined, hrSecond: undefined, hrSince: undefined };
  }
  const second = Math.floor(nowMs / 1000);
  if (state.hr !== undefined && state.hrSecond === second) {
    return state;
  }
  const hr = displayedRateOf(heartRateOf(state.beats), pediatric);
  return {
    ...state,
    hr,
    hrSecond: second,
    hrSince: hr === undefined ? undefined : (state.hrSince ?? nowMs),
  };
}

/**
 * Brings the channel up to date with the sources, the settings and the time (EC05 to EC10): ECG1
 * becoming valid or invalid, the triggers of a relearn (D3-ECG-050), the HR for the second, the end
 * of the hold, the end of the 4 s without a QRS, the heart and the histories of the two rows.
 *
 * @param state - The channel.
 * @param look - The sources, the settings and the row heights.
 * @param nowMs - The time of the clock.
 * @returns The new channel.
 */
export function advanceEcg(state: EcgChannel, look: EcgLook, nowMs: number): EcgChannel {
  const { settings } = look;
  const valid1 = isChoiceValid(settings.ecg1, look.sources);
  const observed: Observed = {
    ecg1: settings.ecg1,
    category: look.category,
    paced: settings.paced,
    arrhythmia: settings.arrhythmia,
  };
  const triggers = settingsTriggers(state.observed, observed);
  const becameValid = valid1 && !state.valid1;
  const [lead1, lead2] = drawnLeads(look);
  const [height1, height2] = look.rowHeights;
  let next: EcgChannel = {
    ...state,
    valid1,
    observed,
    beats: valid1 ? state.beats : [],
    lastQrsAt: valid1 ? state.lastQrsAt : undefined,
    trace1: withTrace(state.trace1, lead1, nowMs),
    trace2: withTrace(state.trace2, lead2, nowMs),
    auto1: autoOf(state.auto1, settings.gain1, lead1, height1, look, nowMs),
    auto2: autoOf(state.auto2, settings.gain2, lead2, height2, look, nowMs),
    heartUntil: valid1 ? state.heartUntil : undefined,
  };
  if (triggers.any || becameValid) {
    next = relearn(next, nowMs, triggers.hold || becameValid);
  }
  return withFlags(withRate(next, look.category === "pediatric", nowMs), nowMs);
}

/** The channel after a QRS and whether the QRS drives the HR. */
export interface EcgQrsResult {
  readonly state: EcgChannel;
  readonly drives: boolean;
}

/**
 * A QRS of the server rhythm (D3-ECG-041, D3-ECG-045): while ECG1 is valid it counts for the HR and
 * draws the heart for 200 ms.
 *
 * @param state - The channel.
 * @param atMs - The time of the QRS onset.
 * @param nowMs - The time of the clock when the QRS is reported.
 * @returns The new channel and whether the QRS drives the HR (the tone of D3-ECG-071 plays for it).
 */
export function onQrs(state: EcgChannel, atMs: number, nowMs: number): EcgQrsResult {
  if (!state.valid1) {
    return { state, drives: false };
  }
  return {
    state: withFlags(
      {
        ...state,
        beats: withBeat(state.beats, atMs),
        lastQrsAt: atMs,
        heartUntil: atMs + HEART_MS,
      },
      nowMs,
    ),
    drives: true,
  };
}

/**
 * The next time the channel changes by itself (EC08 to EC10, D3-ECG-041, D3-ECG-045).
 *
 * @param state - The channel.
 * @param nowMs - The time of the clock.
 * @returns A time in milliseconds, or `undefined` for none.
 */
export function ecgDeadline(state: EcgChannel, nowMs: number): number | undefined {
  const times: number[] = [];
  const after = (time: number | undefined): void => {
    if (time !== undefined && time > nowMs) {
      times.push(time);
    }
  };
  after(state.learningUntil);
  after(state.heartUntil);
  after(state.holdUntil);
  if (state.valid1 && state.lastQrsAt !== undefined) {
    after(state.lastQrsAt + HR_NO_QRS_MS);
    times.push((Math.floor(nowMs / 1000) + 1) * 1000);
  }
  return times.length === 0 ? undefined : Math.min(...times);
}

/**
 * Whether `Learning ECG` shows (D3-ECG-051).
 *
 * @param state - The channel.
 * @param nowMs - The time of the clock.
 * @returns `true` for 15 s from the last trigger.
 */
export function isLearning(state: EcgChannel, nowMs: number): boolean {
  return state.learningUntil !== undefined && nowMs < state.learningUntil;
}

/**
 * Whether the heart is drawn (D3-ECG-045).
 *
 * @param state - The channel.
 * @param nowMs - The time of the clock.
 * @returns `true` for 200 ms from a QRS that drives the HR.
 */
export function isHeartOn(state: EcgChannel, nowMs: number): boolean {
  return state.heartUntil !== undefined && nowMs < state.heartUntil;
}
