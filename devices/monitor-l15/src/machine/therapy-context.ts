/**
 * What the therapy region remembers (13-statechart, `therapy`, "Context"). The selected energy and the shock counter are
 * part of the persisted settings of the top level (TOP01, TOP02); everything
 * here belongs to the running device and starts again at power on.
 */

/** Where the Manual mode goes when the disarm sequence ends (`afterDisarm`, OQ-179). */
export type AfterDisarm = "idle" | "energySelect" | "connectCable";

/** Where the AED protocol was entered from (`enteredFrom`, TH002, TH012, TH063). */
export type EnteredFrom = "start" | "advisory" | "manual";

/** Why the CPR interval of the AED mode runs (`cprReason`, TH005, TH043, TH044, TH128). */
export type CprReason = "afterShock" | "afterNoShock" | "initial" | "preShock";

/** A prompt of the pulse check (SC-034, L15-AED-053). */
export type PulsePrompt = "checkForPulse" | "ifNoPulseStartCpr" | "ifNoPulsePushAnalyze";

/** Where the AED protocol goes when the pulse check prompts are over (`aed.pulseCheck`, TH130). */
export type AfterPulse = "cprStart" | "pushAnalyze";

/** The button of the confirmation dialog that is selected (SC-035). */
export type DialogButtonId = "yes" | "no";

/** The confirmation dialog `Enter Manual Mode?` is open (`aed.manualConfirm`, SC-035). */
export interface ConfirmDialogState {
  readonly kind: "confirm";
  /** `no` when the dialog opens (TH052). */
  readonly selected: DialogButtonId;
}

/** The passcode dialog is open (`aed.manualPasscode`, SC-036, SC-037). */
export interface PasscodeDialogState {
  readonly kind: "passcode";
  /** The digits accepted so far, shown as dots. */
  readonly accepted: readonly number[];
  /** The value of the active digit. */
  readonly digit: number;
  /** The attempt, 1 to 3 (`passcode.attempt`). */
  readonly attempt: number;
  /** `Incorrect--Try again` shows: the last code was wrong and no digit of the new attempt is accepted yet (SC-037, OQ-146). */
  readonly incorrect: boolean;
}

/**
 * A dialog of the Manual access that shows over the AED panel or the home screen. The AED states
 * run underneath, so their timers keep running (TH052, TH053, OQ-042); the dialog is not a state
 * of the AED protocol for that reason.
 */
export type ManualDialog = ConfirmDialogState | PasscodeDialogState;

/** The transient context of the therapy states. */
export interface TherapyContext {
  /** Clock time in milliseconds when the charge began; `undefined` while not charging or charged. */
  readonly chargeStartedAtMs: number | undefined;
  /** The energy charged to, in joules (the energy selected when CHARGE was pressed). */
  readonly chargeTargetJ: number;
  /** The charge time in milliseconds (L15-MAN-012, L15-MAN-013). */
  readonly chargeDurationMs: number;
  /** Clock time in milliseconds when the charge was complete; the SHOCK LED and the triangle flash from then. */
  readonly chargedAtMs: number | undefined;
  /** Clock time in milliseconds when the current Manual state was entered; the flashing pictures start then. */
  readonly panelSinceMs: number;
  /** Where the disarm sequence leads. */
  readonly afterDisarm: AfterDisarm;
  /** Clock time in milliseconds of the last discharge; `undefined` before the first one. Channel 1 is redrawn from the left edge then. */
  readonly shockAtMs: number | undefined;
  /** Clock times in milliseconds of the shocks delivered since power on; the ECG samplers draw the shock artefact at them. */
  readonly shockTimesMs: readonly number[];
  /** Clock time in milliseconds until which the battery tiles are grey and the energy tile is empty (L15-MAN-027). */
  readonly greyUntilMs: number | undefined;
  /** Where the AED protocol was entered from; LEAD returns to advisory monitoring only when this is `advisory` (TH063). */
  readonly enteredFrom: EnteredFrom;
  /** The time of the analysis still to run, in milliseconds; the motion pause keeps it (L15-AED-014). */
  readonly analysisRemainingMs: number;
  /** Clock time in milliseconds when the running segment of the analysis began. */
  readonly analysisSegmentAtMs: number;
  /** Motion is ignored until the decision: the 10 s pause of the motion prompt ran out (TH032). */
  readonly motionIgnored: boolean;
  /** Why the CPR interval runs; `undefined` outside a CPR interval. */
  readonly cprReason: CprReason | undefined;
  /** Clock time in milliseconds at which the CPR time of the setup is over, before the rounding (L15-AED-023). */
  readonly cprNominalEndMs: number | undefined;
  /** Clock time in milliseconds at which the interval ends, rounded to the end of a compression cycle; the countdown shows the time to it. */
  readonly cprEndAtMs: number | undefined;
  /** The dialog of the Manual access that is open; `undefined` when none is (TH052, TH053). */
  readonly dialog: ManualDialog | undefined;
  /** A confirmation or passcode was accepted since power on; the `...Once` settings ask no more (TH056, TH060, OQ-183). */
  readonly manualAccessConfirmed: boolean;
  /** The initial CPR (CPR first) has not started yet: it starts when the pads are on (TH005, TH123). */
  readonly initialCprPending: boolean;
  /** A charge runs without a display or a tone and is complete when the CPR countdown ends (TH125, TH128, OQ-048). */
  readonly silentCharge: boolean;
  /** The charged panel is entered from a silent charge: `Shock advised.` is said first (TH126, TH127, TH129). */
  readonly announceShock: boolean;
  /** The first analysis was `No shock advised` and the initial CPR runs before the panel shows (TH124). */
  readonly noShockAfterCpr: boolean;
  /** The number of analysis decisions since power on; the first one is special for the initial CPR and the pulse check. */
  readonly analysesDecided: number;
  /** The shocks delivered in the current stack of stacked shocks (TH131, L15-AED-054). */
  readonly stackCount: number;
  /** The pulse check prompts apply to the CPR interval that follows the last decision (L15-AED-053, OQ-309). */
  readonly pulsePromptsApply: boolean;
  /** The pulse check prompts still to show, the one showing first (`aed.pulseCheck`). */
  readonly pulsePrompts: readonly PulsePrompt[];
  /** Where the protocol goes after the pulse check prompts. */
  readonly afterPulse: AfterPulse;
  /** Sync mode is on (`syncOn`, L15-SYN-001); a flag over the Manual states, off in the AED mode. */
  readonly syncOn: boolean;
  /** Clock time in milliseconds when SHOCK was pressed in Sync mode; only a QRS that begins at or after it counts (TH107). */
  readonly syncShockPressedAtMs: number | undefined;
  /** Clock time in milliseconds when the last QRS was sensed in Sync mode; the SYNC LED goes off from then (TH103). */
  readonly syncSensedAtMs: number | undefined;
  /** Session times in milliseconds of the R peaks the sense triangles stand at, oldest first (L15-SYN-003). */
  readonly senseMarkersMs: readonly number[];
  /** `Cannot Charge` shows because Sync is on and channel 1 has no ECG source (TH105, OQ-134), not because of the cable. */
  readonly cannotChargeNoSource: boolean;
}

/**
 * The therapy fields of the AED protocol that are gone when the protocol is left for the Manual
 * mode (TH051) or for advisory monitoring (TH063): no charge, no dialog and no pending prompt of
 * the protocol survives, so that a later analysis starts clean.
 */
export const LEAVING_AED: Partial<TherapyContext> = {
  chargeStartedAtMs: undefined,
  chargedAtMs: undefined,
  dialog: undefined,
  silentCharge: false,
  announceShock: false,
  noShockAfterCpr: false,
  initialCprPending: false,
  pulsePromptsApply: false,
  pulsePrompts: [],
  stackCount: 0,
  cprReason: undefined,
  cprNominalEndMs: undefined,
  cprEndAtMs: undefined,
};

/**
 * The therapy context of a device that has just been switched on or off.
 *
 * @returns A context with no charge and no shock.
 */
export function initialTherapy(): TherapyContext {
  return {
    chargeStartedAtMs: undefined,
    chargeTargetJ: 0,
    chargeDurationMs: 0,
    chargedAtMs: undefined,
    panelSinceMs: 0,
    afterDisarm: "idle",
    shockAtMs: undefined,
    shockTimesMs: [],
    greyUntilMs: undefined,
    enteredFrom: "start",
    analysisRemainingMs: 0,
    analysisSegmentAtMs: 0,
    motionIgnored: false,
    cprReason: undefined,
    cprNominalEndMs: undefined,
    cprEndAtMs: undefined,
    dialog: undefined,
    manualAccessConfirmed: false,
    initialCprPending: false,
    silentCharge: false,
    announceShock: false,
    noShockAfterCpr: false,
    analysesDecided: 0,
    stackCount: 0,
    pulsePromptsApply: false,
    pulsePrompts: [],
    afterPulse: "pushAnalyze",
    syncOn: false,
    syncShockPressedAtMs: undefined,
    syncSensedAtMs: undefined,
    senseMarkersMs: [],
    cannotChargeNoSource: false,
  };
}
