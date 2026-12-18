import type { EcgLeads } from "@openresus/protocol";

import { anyLimbLeadValid, shownLeadOf, validLeadsOf } from "./ecg-leads.js";
import {
  HR_AUTO_BACK_MS,
  HR_FIRST_VALUE_MS,
  HR_NO_QRS_MS,
  heartRateOf,
  withBeat,
} from "./heart-rate.js";

import type { LeadName } from "../ecg-lead-table.js";

/** The `Lead changed` message stays this long (B8-ECG-005, OQ-1147). */
export const LEAD_CHANGED_MS = 10_000;

/** The ECG channel (04, "ECG"): the lead ECG 1 shows, the HR and the source the `AUTO` setting uses. */
export interface EcgChannel {
  /** Any lead the set offers has been valid since switch-on: the lead-off texts are armed (B8-ECG-040, OQ-1443). */
  readonly armed: boolean;
  /** The lead the ECG 1 row shows; `undefined` for the flat line (B8-ECG-005). */
  readonly shown: LeadName | undefined;
  /** Since when ECG 1 shows a lead, `undefined` while it does not (B8-ECG-022). */
  readonly validSince: number | undefined;
  /** When `Lead changed` ends, `undefined` while it is not shown (B8-ECG-005). */
  readonly leadChangedUntil: number | undefined;
  /** The times of the last QRS complexes while ECG 1 is valid, 9 at most (B8-ECG-021). */
  readonly beats: readonly number[];
  /** The time of the last QRS while ECG 1 is valid. */
  readonly lastQrsAt: number | undefined;
  /** ECG 1 gives beats: valid and a QRS within the last 6 s; the heart is steady, with no flash (B8-ECG-027, OQ-1443). */
  readonly beating: boolean;
  /** The 5 s after ECG 1 became valid have passed (B8-ECG-022). */
  readonly hrReady: boolean;
  /** The heart rate from the ECG: a rate, `0` after 6 s without a QRS, or `undefined` for none. */
  readonly hr: number | undefined;
  /** `AUTO` has changed to the pulse rate and has not yet come back (B8-ECG-024, OQ-1443). */
  readonly autoPleth: boolean;
}

/** What the channel reads from the patient and the settings. */
export interface EcgInput {
  readonly leads: EcgLeads;
  /** The lead of the `ECG 1 Lead` setting. */
  readonly ecg1Lead: LeadName;
  /** The SpO2 measurement shows a pulse rate (B8-ECG-024). */
  readonly pulseRateShown: boolean;
}

/** The channel at a switch-on: nothing seen (B8-ECG-018). */
export const FRESH_ECG: EcgChannel = {
  armed: false,
  shown: undefined,
  validSince: undefined,
  leadChangedUntil: undefined,
  beats: [],
  lastQrsAt: undefined,
  beating: false,
  hrReady: false,
  hr: undefined,
  autoPleth: false,
};

/** Nothing seen of the beats: a lead that is lost or comes back starts the HR from the beginning (B8-ECG-022). */
const NO_BEATS = {
  beats: [],
  lastQrsAt: undefined,
  beating: false,
  hrReady: false,
  hr: undefined,
} as const satisfies Partial<EcgChannel>;

/** When `Lead changed` ends: 10 s after a switch between two leads, otherwise as it was (B8-ECG-005). */
function leadChangedUntil(
  state: EcgChannel,
  shown: LeadName | undefined,
  nowMs: number,
): number | undefined {
  const switched = state.shown !== undefined && shown !== undefined && shown !== state.shown;
  const until = switched ? nowMs + LEAD_CHANGED_MS : state.leadChangedUntil;
  return shown === undefined || until === undefined || nowMs >= until ? undefined : until;
}

/** The lead ECG 1 shows and the message about a switch, which only a change between two shown leads makes (B8-ECG-005, OQ-1442). */
function withLead(state: EcgChannel, shown: LeadName | undefined, nowMs: number): EcgChannel {
  const until = leadChangedUntil(state, shown, nowMs);
  if (shown === state.shown) {
    return { ...state, leadChangedUntil: until };
  }
  const gained = state.shown === undefined;
  const lost = shown === undefined;
  return {
    ...state,
    shown,
    leadChangedUntil: until,
    validSince: gained ? nowMs : lost ? undefined : state.validSince,
    ...(lost || gained ? NO_BEATS : {}),
  };
}

/**
 * The first value after 5 s and the `0` after 6 s without a QRS (B8-ECG-022, B8-ECG-023). With the
 * `0` the beats are forgotten, so that the pause never counts as an R-R interval (OQ-1443).
 */
function withRate(state: EcgChannel, nowMs: number): EcgChannel {
  if (state.validSince === undefined) {
    return state;
  }
  const ready = state.hrReady || nowMs >= state.validSince + HR_FIRST_VALUE_MS;
  const quietSince = state.lastQrsAt ?? state.validSince;
  const quiet = nowMs >= quietSince + HR_NO_QRS_MS;
  const hr = ready && !state.hrReady ? heartRateOf(state.beats) : state.hr;
  return {
    ...state,
    hrReady: ready,
    beating: state.lastQrsAt !== undefined && !quiet,
    hr: ready && quiet ? 0 : hr,
    beats: quiet ? [] : state.beats,
  };
}

/** `AUTO` takes the pulse rate at once and goes back 5 s after ECG 1 is valid again (B8-ECG-024). */
function withAuto(state: EcgChannel, input: EcgInput, nowMs: number): EcgChannel {
  if (state.shown === undefined) {
    return input.pulseRateShown ? { ...state, autoPleth: true } : state;
  }
  const back = state.validSince !== undefined && nowMs >= state.validSince + HR_AUTO_BACK_MS;
  return state.autoPleth && back ? { ...state, autoPleth: false } : state;
}

/**
 * Brings the channel up to date with the patient, the settings and the time: the lead ECG 1 shows,
 * the arming of the lead-off texts, the HR edges at 5 s and 6 s and the source of `AUTO`.
 *
 * @param state - The channel.
 * @param input - The cable, the setting and the pulse rate.
 * @param nowMs - The time of the clock.
 * @returns The new channel.
 */
export function advanceEcg(state: EcgChannel, input: EcgInput, nowMs: number): EcgChannel {
  const shown = shownLeadOf(input.leads, input.ecg1Lead);
  const armed = state.armed || validLeadsOf(input.leads).length > 0;
  const led = withLead({ ...state, armed }, shown, nowMs);
  return withAuto(withRate(led, nowMs), input, nowMs);
}

/**
 * A QRS of the server rhythm: it counts while ECG 1 is valid, and the HR is redrawn once the first
 * value is due (B8-ECG-021, B8-ECG-022); the first QRS after the `0` leaves the `0` until a new
 * interval exists (B8-ECG-023).
 *
 * @param state - The channel.
 * @param atMs - The time of the QRS onset.
 * @returns The new channel; the same one while ECG 1 is not valid.
 */
export function onQrs(state: EcgChannel, atMs: number): EcgChannel {
  if (state.shown === undefined) {
    return state;
  }
  const beats = withBeat(state.beats, atMs);
  return {
    ...state,
    beats,
    lastQrsAt: atMs,
    beating: true,
    hr: state.hrReady ? (heartRateOf(beats) ?? state.hr) : state.hr,
  };
}

/**
 * Whether the lead-off texts show `Leads off` on every ECG row (B8-ECG-042): armed and no limb lead
 * valid.
 *
 * @param state - The channel.
 * @param leads - The cable and the electrodes that are off.
 * @returns `true` while `Leads off` shows.
 */
export function leadsOff(state: EcgChannel, leads: EcgLeads): boolean {
  return state.armed && !anyLimbLeadValid(leads);
}

/**
 * The next time the channel changes by itself.
 *
 * @param state - The channel.
 * @returns A time in milliseconds, or `undefined` for none.
 */
export function ecgDeadline(state: EcgChannel): number | undefined {
  const times: number[] = [];
  if (state.validSince !== undefined) {
    if (!state.hrReady) {
      times.push(state.validSince + HR_FIRST_VALUE_MS);
    }
    if (state.hr !== 0) {
      times.push((state.lastQrsAt ?? state.validSince) + HR_NO_QRS_MS);
    }
    if (state.autoPleth) {
      times.push(state.validSince + HR_AUTO_BACK_MS);
    }
  }
  if (state.leadChangedUntil !== undefined) {
    times.push(state.leadChangedUntil);
  }
  return times.length === 0 ? undefined : Math.min(...times);
}
