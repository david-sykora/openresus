import type { PacingOverlay } from "@openresus/waveforms";

import { PACER_START_VALUES } from "../fixed-settings.js";

/** The modes of the pacer (C3-PAC-029): FIX, DEMAND and the OVERDRIVE function, which is DEMAND with a wider frequency. */
export type PacerMode = "fix" | "demand" | "overdrive";

/** The modes in the order of the mode selection. */
export const PACER_MODES: readonly PacerMode[] = ["fix", "demand", "overdrive"];

/**
 * The part `therapy` of the region `pacer` (09-pacing "States"): inactive (0 mA), pulses running,
 * pads off the patient, stopped by `Pause pacing?`, the FIX prompt open after a loss of the ECG,
 * and stopped after that prompt closed without `Yes`.
 */
export type PacerTherapy =
  "inactive" | "running" | "circuitOpen" | "paused" | "ecgPrompt" | "ecgPaused";

/** The part `panel`: what the pacer panel shows; `hidden` while the device is not in pacer mode. */
export type PacerPanel =
  "hidden" | "placement" | "basic" | "editIntensity" | "editFrequency" | "modeSelect";

/** The key that asked for a defibrillation mode while the pacer is active (PA36). */
export type DefibTarget = "aed" | "analyse" | "manual" | "charge";

/** A prompt with the answers `Yes` and `No`; `fixInfo` is the FIX prompt after `DEMAND` was chosen without lead II (PA19). */
export interface PlainPrompt {
  readonly kind: "pause" | "continue" | "off" | "fixInfo";
}

/** `Switch off pacer?` after a defibrillation key, with the answers `OK` and `Cancel` (PA36). */
export interface DefibPrompt {
  readonly kind: "defib";
  readonly target: DefibTarget;
}

/** The open pacer prompt of the panel part; the FIX prompt after a loss of the ECG is the therapy state `ecgPrompt`. */
export type PacerPrompt = PlainPrompt | DefibPrompt;

/** A delivered pulse with the capture the patient had when it was delivered (C3-PAC-038). */
export interface PacerPulse {
  readonly atMs: number;
  readonly captured: boolean;
}

/** What `pacingChanged` reports (C3-PAC-096 to C3-PAC-099); `stopped` is `paused: true` with `pauseKind: "stopped"`. */
export interface PacerReport {
  readonly on: boolean;
  readonly currentMa: number;
  readonly rateBpm: number;
  readonly mode: "demand" | "nonDemand";
  readonly overdrive: boolean;
  readonly stopped: boolean;
}

/**
 * What the pacer panel shows, read by the labels, the instruction line and the selectors. The
 * panel of the pacer mode stays as it was while the manual panel switches in (OQ-807).
 */
export interface PacerMenuView {
  readonly panel: PacerPanel;
  readonly therapy: PacerTherapy;
  /** The answers of the open prompt, wherever it is shown: the panel in pacer mode, the message line in monitoring mode. */
  readonly promptForm: "yesNo" | "okCancel" | undefined;
  /** The prompt of the panel, `undefined` while none is open or the FIX prompt of `ecgPrompt` is. */
  readonly prompt: PacerPrompt["kind"] | undefined;
  readonly mode: PacerMode;
  readonly intensityMa: number;
  readonly frequency: number;
  /** `Pacer off` stands in the instruction line (3 s). */
  readonly note: boolean;
  /** The pads are plugged into the device; without them the inactive panel reads `Connect pacer cable` (C3-PAC-064). */
  readonly cableConnected: boolean;
  /** `OVR` can be chosen from DEMAND: lead II is valid and the HR is numeric (C3-PAC-033). */
  readonly overdriveAllowed: boolean;
}

/** Everything the region `pacer` remembers for a mission (13-statechart, region `pacer`). */
export interface PacerState {
  readonly intensityMa: number;
  readonly frequency: number;
  readonly mode: PacerMode;
  /** The placement picture was shown in this power cycle (C3-PAC-003, OQ-720). */
  readonly placementShown: boolean;
  readonly therapy: PacerTherapy;
  readonly panel: PacerPanel;
  readonly prompt: PacerPrompt | undefined;
  /** The value at the start of the open selection, for the event log (PA09, C3-PAC-075). */
  readonly selectionStart: number | undefined;
  /** The time of the last input of the open selection; it restarts `timer.pacerSelect` (PA04 to PA09). */
  readonly selectStampMs: number | undefined;
  /** The start of the pulses after a start, a resume or a return of the pads (C3-PAC-037). */
  readonly startedAtMs: number | undefined;
  readonly lastPulseAtMs: number | undefined;
  /** The latest QRS sensed in DEMAND or OVERDRIVE (PA14). */
  readonly lastSensedAtMs: number | undefined;
  /** No pulse was delivered since the start: the first-pulse rule applies (C3-PAC-037). */
  readonly firstPending: boolean;
  /** Since when the pulses are stopped by a pause or a loss of the ECG, for `Pacer pause <n>` (C3-PAC-052). */
  readonly stoppedAtMs: number | undefined;
  /** `Pacer off` stands in the instruction line or message line (PA27, PA44, PA56). */
  readonly note: boolean;
  readonly pulses: readonly PacerPulse[];
  /** The large lozenge is drawn until this time (C3-PAC-044). */
  readonly lozengeUntilMs: number | undefined;
  /** An extra `STIM` flash without a pulse started at this time (C3-PAC-043). */
  readonly extraFlashAtMs: number | undefined;
  /** The latest report sent to the server while the pacer is active; `undefined` while it is inactive (C3-PAC-096). */
  readonly reported: PacerReport | undefined;
  /** The pacing overlay of the waveform engine for the drawing and the sensing (C3-PAC-038). */
  readonly overlay: PacingOverlay | undefined;
  /** The panel as it was at the Manual key, drawn until the manual panel is in (OQ-807). */
  readonly frozen: PacerMenuView | undefined;
}

/**
 * The pacer part of a switch-on: DEMAND, 0 mA, 70 /min, the placement picture not yet shown, the
 * pacer inactive and the panel hidden (C3-PAC-002, C3-PAC-079, C3-PWR-008, C3-SET-115).
 *
 * @returns The fresh state.
 */
export function freshPacer(): PacerState {
  return {
    intensityMa: PACER_START_VALUES.currentMa,
    frequency: PACER_START_VALUES.rateBpm,
    mode: PACER_START_VALUES.mode,
    placementShown: false,
    therapy: "inactive",
    panel: "hidden",
    prompt: undefined,
    selectionStart: undefined,
    selectStampMs: undefined,
    startedAtMs: undefined,
    lastPulseAtMs: undefined,
    lastSensedAtMs: undefined,
    firstPending: false,
    stoppedAtMs: undefined,
    note: false,
    pulses: [],
    lozengeUntilMs: undefined,
    extraFlashAtMs: undefined,
    reported: undefined,
    overlay: undefined,
    frozen: undefined,
  };
}

/**
 * The pacer is active: its intensity is above 0 mA and it is not switched off (running, circuit
 * open, paused, FIX prompt or ECG-loss paused; C3-PAC-097, OQ-733).
 *
 * @param state - The state of the region.
 * @returns `true` while the pacer is active.
 */
export function isPacerActive(state: PacerState): boolean {
  return state.therapy !== "inactive";
}

/**
 * The active pacer does not stimulate: circuit open, paused, FIX prompt or ECG-loss paused
 * (`pauseKind: "stopped"`, C3-PAC-099). DEMAND inhibition is not a stop.
 *
 * @param therapy - The therapy state.
 * @returns `true` while no pulse is delivered because of the state.
 */
export function isStopped(therapy: PacerTherapy): boolean {
  return therapy !== "inactive" && therapy !== "running";
}

/**
 * A pacer prompt is open: the prompt of the panel part or the FIX prompt. It takes the keys first
 * (13-statechart "Input routing", order 7).
 *
 * @param state - The state of the region.
 * @returns `true` while a prompt is open.
 */
export function isPromptOpen(state: PacerState): boolean {
  return state.prompt !== undefined || state.therapy === "ecgPrompt";
}

/**
 * The pacer owns the jog dial, or swallows it: a selected field, the mode selection and the
 * placement picture (13-statechart "Jog-dial routing", orders 1 and 4; C3-PAC-093).
 *
 * @param state - The state of the region.
 * @returns `true` when the jog dial does not navigate the fields.
 */
export function holdsJog(state: PacerState): boolean {
  return (
    state.panel === "placement" ||
    state.panel === "editIntensity" ||
    state.panel === "editFrequency" ||
    state.panel === "modeSelect"
  );
}

/**
 * The pacer blocks the Not Implemented notice: a pacer prompt is open or the placement picture is
 * shown, and the keys without a function have no effect then (C3-PAC-094, C3-OPT-016, 13-statechart
 * `noticeAllowed`; the part `notice` of the region `messages` shows the notice).
 *
 * @param state - The state of the region.
 * @returns `true` while the keys without a function must stay without effect.
 */
export function blocksNotice(state: PacerState): boolean {
  return isPromptOpen(state) || state.panel === "placement";
}
