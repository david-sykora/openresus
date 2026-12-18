import type { SetupProfile } from "../setup-profile.js";

/**
 * What the pacer region remembers (13-statechart, `pacer`, "Context"): the values the trainee
 * sets, the pulse timing and the history of the pulses. The dialog's label and the cause of the
 * `noElectrodes` panel are kept here, and so are the sense bars and the HR dashes that the drawing reads.
 */

/** The mode of the pacer: pulses are inhibited by sensed beats (`demand`) or not (`nonDemand`). */
export type PacerMode = "demand" | "nonDemand";

/** The parameter the pacing dialog shows (L15-PAC-027). */
export type DialogLabel = "rate" | "current";

/** Why the `noElectrodes` panel shows: the pads are off the patient or the therapy cable is lost (PC21, PC26). */
export type NoElectrodesCause = "pads" | "cable";

/** A pulse the pacer delivered, with the capture the patient had at that moment. */
export interface PacerPulse {
  /** Session time of the pulse in milliseconds. */
  readonly atMs: number;
  /** `flags.pacingCaptured` of the patient snapshot when the pulse was delivered. */
  readonly captured: boolean;
}

/** The values `pacingChanged` reports, without the time: the last report that was sent (L15-PAC-016). */
export interface PacingReport {
  readonly on: boolean;
  /** The set rate, also during PAUSE. */
  readonly rateBpm: number;
  readonly currentMa: number;
  /** The effective mode. */
  readonly mode: PacerMode;
  readonly paused: boolean;
}

/** The context of the pacer region. */
export interface PacerContext {
  /** The pacer is on (`pacer.on`); the status reads it while the device is powered. */
  readonly on: boolean;
  /** The set rate in pulses per minute, 40 to 170; it keeps its last value while the pacer is off. */
  readonly rateBpm: number;
  /** The set current in milliamperes, 0 to 200; it keeps its last value while the pacer is off. */
  readonly currentMa: number;
  /** The mode the pacer starts in and returns to (L15-PAC-003, L15-SET-062). */
  readonly modeSetting: PacerMode;
  /** PAUSE is held while the pacer is on (L15-PAC-018). */
  readonly paused: boolean;
  /** The label of the pacing dialog. */
  readonly dialogLabel: DialogLabel;
  /** The cause of the `noElectrodes` panel; `undefined` while it does not show. */
  readonly cause: NoElectrodesCause | undefined;
  /** The pacing epoch in milliseconds: slot `n` is at `round(epochMs + n * escapeInterval)`. */
  readonly epochMs: number;
  /** The index of the next slot counted from the epoch. */
  readonly slotIndex: number;
  /** Clock time of the last pulse or accepted sensed beat; the refractory period counts from it. `undefined` before the first. */
  readonly lastEventMs: number | undefined;
  /** Beats up to this clock time were looked at by the demand logic; later ones are looked at at the next slot. */
  readonly checkedUntilMs: number;
  /** The pulses delivered lately, oldest first. */
  readonly pulses: readonly PacerPulse[];
  /** Clock time of the last pulse; the PACER LED is dark for 80 ms from then (L15-CTL-085). */
  readonly lastPulseAtMs: number | undefined;
  /** The last `pacingChanged` that was sent; `undefined` before the first one. */
  readonly reported: PacingReport | undefined;
  /** The R peaks of the QRS complexes that channel 1 sensed while the pacer was on, oldest first; the sense bars stand there (L15-PAC-029). */
  readonly senseMarkersMs: readonly number[];
  /** The HR area shows dashes: the last HR update came with a current above 0 (L15-PAC-017, OQ-160). */
  readonly hrDashed: boolean;
}

/**
 * The context of a pacer that is off, with the values of the setup profile (L15-SET-060 to L15-SET-062).
 *
 * @param setup - The setup profile in force.
 * @returns The pacer context at power on and after power off.
 */
export function initialPacer(setup: SetupProfile): PacerContext {
  return {
    on: false,
    rateBpm: setup.pacing.ratePpm,
    currentMa: setup.pacing.currentMa,
    modeSetting: setup.pacing.mode,
    paused: false,
    dialogLabel: "rate",
    cause: undefined,
    epochMs: 0,
    slotIndex: 1,
    lastEventMs: undefined,
    checkedUntilMs: 0,
    pulses: [],
    lastPulseAtMs: undefined,
    reported: undefined,
    senseMarkersMs: [],
    hrDashed: false,
  };
}
