import type { MonitorC3Mode, MonitorC3SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import {
  addMessageEffect,
  removeMessageEffect,
  startTimerEffect,
  stopTimerEffect,
} from "./channel-effects.js";
import { ecgFieldsOf, isCurveValid, isPadsLead, leadOfCurve } from "./ecg-curves.js";
import { hasValidChestLead, hasValidLimbLead } from "./ecg-leads.js";
import { acquiredSource, stateAfter, validityOf } from "./ecg-source.js";
import { HR_FIRST_MS } from "./heart-rate.js";
import { LEAD_OFF_DELAY_MS, leadOffTextsOf, sameLeadOffText } from "./lead-off-texts.js";

import type { ChannelEffect, ChannelStep } from "./channel-effects.js";
import type { EcgChannel, SignalTracker } from "./channel-state.js";
import type { SourceEvent } from "./ecg-source.js";
import type { LeadOffText } from "./lead-off-texts.js";

/** What the ECG channel looks at besides its own state. */
export interface EcgInput {
  readonly patient: PatientSnapshot | undefined;
  readonly mode: MonitorC3Mode;
  readonly setup: MonitorC3SetupProfile;
  /** The injected clock now, in milliseconds. */
  readonly nowMs: number;
  /** The pacer is active, in any mode: lead II is preferred (C3-PAC-008, OQ-742). */
  readonly pacerActive: boolean;
}

/** The result of a step of the ECG channel. */
export type EcgStep = ChannelStep<EcgChannel>;

/** Lead II is preferred in pacer mode and while the pacer is active (C3-ECG-003, C3-PAC-008, OQ-742). */
function prefersLeadIi(input: EcgInput): boolean {
  return input.mode === "pacer" || input.pacerActive;
}

/** The auto lead takes a source, loses it or changes it (EC01 to EC06, EC26 to EC28). */
function stepSource(state: EcgChannel, input: EcgInput, change: SourceEvent): EcgStep {
  const validity =
    input.patient === undefined ? { de: false, ii: false } : validityOf(input.patient.attachments);
  const preferIi = prefersLeadIi(input);
  if (state.auto === "none" || state.auto === "lost") {
    const source = acquiredSource(validity, preferIi);
    return source === undefined
      ? { state, effects: [] }
      : {
          state: { ...state, auto: source, label: source },
          effects: [{ kind: "raise", event: "ecg.sourceSensed" }],
        };
  }
  const next = stateAfter(state.auto, validity, change, preferIi);
  if (next === state.auto) {
    return { state, effects: [] };
  }
  return next === "lost"
    ? { state: { ...state, auto: "lost" }, effects: [{ kind: "raise", event: "ecg.sourceLost" }] }
    : { state: { ...state, auto: next, label: next }, effects: [] };
}

/** The HR follows the validity of the lead of the upper curve field (EC16, EC18). */
function stepUpper(state: EcgChannel, input: EcgInput): EcgStep {
  const valid = isCurveValid(state, "curve1", input.mode, input.patient);
  if (valid === state.upperValid) {
    return { state, effects: [] };
  }
  const cleared = { ...state, upperValid: valid, beats: [], hr: undefined };
  return valid
    ? {
        state: { ...cleared, hrState: "pending" },
        effects: [startTimerEffect("hrFirst", HR_FIRST_MS), stopTimerEffect("hrNoBeat")],
      }
    : {
        state: { ...cleared, hrState: "none" },
        effects: [stopTimerEffect("hrFirst"), stopTimerEffect("hrNoBeat")],
      };
}

function trackerAfter(tracker: SignalTracker, valid: boolean, nowMs: number): SignalTracker {
  if (valid) {
    return { lostSince: undefined, off: false };
  }
  return tracker.off || tracker.lostSince !== undefined
    ? tracker
    : { lostSince: nowMs, off: false };
}

/**
 * A curve without a valid lead shows the no-signal line 1 s later; the trace starts again at the
 * left edge when the lead is valid (EC07, EC08, OQ-678).
 */
function stepSignals(state: EcgChannel, input: EcgInput): EcgChannel {
  return ecgFieldsOf(input.mode).reduce((current, field) => {
    const valid = isCurveValid(current, field, input.mode, input.patient);
    const before = entryOf(current.signal, field);
    const tracker = trackerAfter(before, valid, input.nowMs);
    const resumes = valid && before.off;
    return {
      ...current,
      signal: { ...current.signal, [field]: tracker },
      traceFrom: resumes ? { ...current.traceFrom, [field]: input.nowMs } : current.traceFrom,
    };
  }, state);
}

/**
 * A curve that stops showing the pads lead (the auto lead names lead II again, another lead is
 * chosen, the mode changes) gives a spike only to the pulses from that moment on: the pulses that
 * were delivered while it showed `DE` or `DEauto` never get one (C3-PAC-048).
 */
function stepSpikes(state: EcgChannel, input: EcgInput): EcgChannel {
  return ecgFieldsOf(input.mode).reduce((current, field) => {
    const before = entryOf(current.spikes, field);
    const pads = isPadsLead(leadOfCurve(current.leads, field, input.mode), current.label);
    return pads === before.pads
      ? current
      : {
          ...current,
          spikes: {
            ...current.spikes,
            [field]: { pads, from: before.pads ? input.nowMs : before.from },
          },
        };
  }, state);
}

function includes(texts: readonly LeadOffText[], text: LeadOffText): boolean {
  return texts.some((entry) => sameLeadOffText(entry, text));
}

function messageOf(text: LeadOffText): ChannelEffect {
  return addMessageEffect(
    text.key,
    text.key === "ecgElectrodeLoose" ? { x: text.electrode } : undefined,
  );
}

/**
 * The texts follow the cables: a text whose condition ended goes in the same frame, a new one
 * comes 1 s after it was first missing, each text on its own time (C3-ECG-019, OQ-587, OQ-679).
 */
function stepTexts(state: EcgChannel, input: EcgInput): EcgStep {
  const attachments = input.patient?.attachments;
  if (attachments === undefined) {
    return { state, effects: [] };
  }
  const limbSeen = state.limbSeen || hasValidLimbLead(attachments);
  const chestSeen = state.chestSeen || hasValidChestLead(attachments);
  const wanted = leadOffTextsOf(
    attachments,
    { limbSeen, chestSeen },
    input.setup.ecg.electrodeCode,
  );
  const gone = state.texts.filter((text) => !includes(wanted, text));
  const shown = state.texts.filter((text) => includes(wanted, text));
  const missing = wanted.filter((text) => !includes(shown, text));
  const pending = missing.map((text) => ({
    ...text,
    since: state.textsPending.find((entry) => sameLeadOffText(entry, text))?.since ?? input.nowMs,
  }));
  return {
    state: {
      ...state,
      limbSeen,
      chestSeen,
      texts: shown,
      textsPending: pending,
    },
    effects: gone.map((text) => removeMessageEffect(text.key)),
  };
}

/** The earliest moment something waits for: a signal to be lost for good, a text to appear. */
function nextDeadline(state: EcgChannel): number | undefined {
  const deadlines = [
    ...ecgFieldsOf("monitoring").flatMap((field) => {
      const { lostSince, off } = entryOf(state.signal, field);
      return lostSince === undefined || off ? [] : [lostSince + LEAD_OFF_DELAY_MS];
    }),
    ...state.textsPending.map((text) => text.since + LEAD_OFF_DELAY_MS),
  ];
  return deadlines.length === 0 ? undefined : Math.min(...deadlines);
}

/** Starts the lead-off timer for the earliest deadline, or stops it. */
function withTimer(step: EcgStep, nowMs: number): EcgStep {
  const deadline = nextDeadline(step.state);
  const timer =
    deadline === undefined
      ? stopTimerEffect("leadOff")
      : startTimerEffect("leadOff", Math.max(0, deadline - nowMs));
  return { state: step.state, effects: [...step.effects, timer] };
}

/**
 * The ECG channel looks at the patient again after a change: the auto lead, the validity of the
 * upper curve for the HR, the no-signal state of the curves and the lead-off texts (EC01 to EC14,
 * EC26 to EC28).
 *
 * @param state - The ECG channel.
 * @param input - The patient, mode, setup and clock.
 * @param change - What changed; `updated` is a new snapshot without an edge.
 * @returns The new state and its effects.
 */
export function reconcileEcg(state: EcgChannel, input: EcgInput, change: SourceEvent): EcgStep {
  const source = stepSource(state, input, change);
  const upper = stepUpper(source.state, input);
  const signals = stepSpikes(stepSignals(upper.state, input), input);
  const texts = stepTexts(signals, input);
  return withTimer(
    {
      state: texts.state,
      effects: [...source.effects, ...upper.effects, ...texts.effects],
    },
    input.nowMs,
  );
}

function isDue(since: number | undefined, nowMs: number): boolean {
  return since !== undefined && nowMs - since >= LEAD_OFF_DELAY_MS;
}

function trackerDue(tracker: SignalTracker, nowMs: number): SignalTracker {
  return isDue(tracker.lostSince, nowMs) ? { lostSince: tracker.lostSince, off: true } : tracker;
}

/**
 * The lead-off timer fired: the curves whose lead was not valid for 1 s show the no-signal line and
 * the texts whose condition lasted 1 s appear (EC07, EC10 to EC13).
 *
 * @param state - The ECG channel.
 * @param input - The patient, mode, setup and clock.
 * @returns The new state and its effects.
 */
export function onLeadOffTimer(state: EcgChannel, input: EcgInput): EcgStep {
  const due = state.textsPending.filter((text) => isDue(text.since, input.nowMs));
  const next: EcgChannel = {
    ...state,
    signal: {
      curve1: trackerDue(state.signal.curve1, input.nowMs),
      curve2: trackerDue(state.signal.curve2, input.nowMs),
    },
    texts: [...state.texts, ...due.map(({ key, electrode }) => ({ key, electrode }))],
    textsPending: state.textsPending.filter((text) => !due.includes(text)),
  };
  return withTimer({ state: next, effects: due.map(messageOf) }, input.nowMs);
}
