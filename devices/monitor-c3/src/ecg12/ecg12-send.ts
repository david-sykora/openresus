import {
  ECG12_CONNECT_MS,
  ECG12_FLASH_HALF_PERIOD_MS,
  ECG12_RESULT_SYMBOL_MS,
  ECG12_SEND_MS,
} from "./ecg12-constants.js";

import type { Ecg12Destination } from "./ecg12-model.js";

/** The states of the region `ecg12Send` (C3-TX-007..C3-TX-009). */
export type Ecg12SendPhase = "idle" | "connecting" | "sending" | "succeeded";

/** The timers of the transmission (C3-TX-007..C3-TX-009, C3-TX-008). */
export type Ecg12SendTimerName = "ecg12Connect" | "ecg12Send" | "ecg12Result" | "ecg12Flash";

/** What the region `ecg12Send` remembers. */
export interface Ecg12SendState {
  readonly phase: Ecg12SendPhase;
  /** The confirmed destination; `undefined` while `idle`. */
  readonly destination: Ecg12Destination | undefined;
  /** The flashing symbol is drawn in this half period (C3-TX-008, OQ-854). */
  readonly flashOn: boolean;
}

/** The region before any transmission. */
export const FRESH_ECG12_SEND: Ecg12SendState = {
  phase: "idle",
  destination: undefined,
  flashOn: true,
};

/** A destination was confirmed in the dialog (DG33). */
export interface Ecg12SendStartEvent {
  readonly kind: "start";
  readonly destination: Ecg12Destination;
}

/** A timer of the transmission fired (DG34..DG36, flash). */
export interface Ecg12SendTimerEvent {
  readonly kind: "timer";
  readonly name: Ecg12SendTimerName;
}

/** An input of the region `ecg12Send`; a switch-off ends the region with `on` and the next switch-on starts it fresh (DG37). */
export type Ecg12SendEvent = Ecg12SendStartEvent | Ecg12SendTimerEvent;

/** A timer of the transmission starts (with a delay) or stops (without one). */
export interface Ecg12SendTimerEffect {
  readonly kind: "timer";
  readonly name: Ecg12SendTimerName;
  readonly delayMs: number | undefined;
}

/** The message `D-ECG transmission was successful` shows (DG35). */
export interface Ecg12SendMessageEffect {
  readonly kind: "message";
}

/** `reportTransmitted` goes to the server (DG35, C3-TX-010). */
export interface Ecg12SendReportEffect {
  readonly kind: "report";
  readonly site: string;
}

/** What a step of the region asks the machine to do. */
export type Ecg12SendEffect = Ecg12SendTimerEffect | Ecg12SendMessageEffect | Ecg12SendReportEffect;

/** The result of a step of the region. */
export interface Ecg12SendStep {
  readonly state: Ecg12SendState;
  readonly effects: readonly Ecg12SendEffect[];
}

const FLASH: Ecg12SendEffect = {
  kind: "timer",
  name: "ecg12Flash",
  delayMs: ECG12_FLASH_HALF_PERIOD_MS,
};

/**
 * Whether a transmission is running: the guard `transmissionRunning` (C3-TX-011).
 *
 * @param state - The region `ecg12Send`.
 * @returns `true` while connecting or sending.
 */
export function isTransmissionRunning(state: Ecg12SendState): boolean {
  return state.phase === "connecting" || state.phase === "sending";
}

function begin(destination: Ecg12Destination): Ecg12SendStep {
  return {
    state: { phase: "connecting", destination, flashOn: true },
    effects: [
      { kind: "timer", name: "ecg12Result", delayMs: undefined },
      { kind: "timer", name: "ecg12Connect", delayMs: ECG12_CONNECT_MS },
      FLASH,
    ],
  };
}

function onTimer(state: Ecg12SendState, name: Ecg12SendTimerName): Ecg12SendStep {
  switch (name) {
    case "ecg12Connect":
      return state.phase === "connecting"
        ? {
            state: { ...state, phase: "sending", flashOn: true },
            effects: [{ kind: "timer", name: "ecg12Send", delayMs: ECG12_SEND_MS }, FLASH],
          }
        : { state, effects: [] };
    case "ecg12Send":
      return state.phase === "sending" && state.destination !== undefined
        ? {
            state: { ...state, phase: "succeeded", flashOn: true },
            effects: [
              { kind: "timer", name: "ecg12Flash", delayMs: undefined },
              { kind: "message" },
              { kind: "report", site: state.destination.name },
              { kind: "timer", name: "ecg12Result", delayMs: ECG12_RESULT_SYMBOL_MS },
            ],
          }
        : { state, effects: [] };
    case "ecg12Result":
      return state.phase === "succeeded"
        ? { state: FRESH_ECG12_SEND, effects: [] }
        : { state, effects: [] };
    case "ecg12Flash":
      return isTransmissionRunning(state)
        ? { state: { ...state, flashOn: !state.flashOn }, effects: [FLASH] }
        : { state, effects: [] };
  }
}

/**
 * One step of the region `ecg12Send` (13-statechart, DG33..DG37).
 *
 * @param state - The region now.
 * @param event - The start or a timer.
 * @returns The new state and the effects, in order.
 */
export function stepEcg12Send(state: Ecg12SendState, event: Ecg12SendEvent): Ecg12SendStep {
  switch (event.kind) {
    case "start":
      return begin(event.destination);
    case "timer":
      return onTimer(state, event.name);
  }
}
