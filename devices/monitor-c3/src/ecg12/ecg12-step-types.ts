import type { ReportId } from "@openresus/protocol";

import type { SoftkeySlot } from "../menus/softkey-menu.js";
import type { Ecg12Destination, Ecg12Sex, Ecg12State } from "./ecg12-model.js";

/** The timers of the region (13-statechart, "Timers"). */
export type Ecg12TimerName = "ecg12Ready" | "ecg12Analysis";

/** A softkey goes down (`press.soft1`..`press.soft7`). */
export interface Ecg12SoftkeyEvent {
  readonly kind: "softkey";
  readonly slot: SoftkeySlot;
}

/** One detent of the jog dial (clockwise is `+1`). */
export interface Ecg12JogRotateEvent {
  readonly kind: "jogRotate";
  readonly delta: 1 | -1;
}

/** The jog dial is pressed. */
export interface Ecg12JogPressEvent {
  readonly kind: "jogPress";
}

/** Back goes down (`press.back`). */
export interface Ecg12BackEvent {
  readonly kind: "back";
}

/** Monitor or Home is let go after a short press (`release.monitor`, `release.home`, DG22). */
export interface Ecg12CloseEvent {
  readonly kind: "close";
}

/** AED, Analyse, Manual, Charge or Pacer goes down: the 12-lead ECG closes and the key acts again (DG23). */
export interface Ecg12ModeKeyEvent {
  readonly kind: "modeKey";
}

/** The pacer became active while the 12-lead ECG is open (`pacer.start`, DG25). */
export interface Ecg12PacerStartEvent {
  readonly kind: "pacerStart";
}

/** A timer of the region fired. */
export interface Ecg12TimerEvent {
  readonly kind: "timer";
  readonly name: Ecg12TimerName;
}

/** What happened to the region `ecg12` (10 "Transitions"). */
export type Ecg12Event =
  | Ecg12SoftkeyEvent
  | Ecg12JogRotateEvent
  | Ecg12JogPressEvent
  | Ecg12BackEvent
  | Ecg12CloseEvent
  | Ecg12ModeKeyEvent
  | Ecg12PacerStartEvent
  | Ecg12TimerEvent;

/** What a step looks at besides the state of the region. */
export interface Ecg12Input {
  /** The session clock time in whole milliseconds (`sessionTimeOf(clock)`). */
  readonly nowMs: number;
  /** The guard `pacerActive`: the intensity is above 0 mA (DG02). */
  readonly pacerActive: boolean;
  /** Draws the id of the record from the device `Rng`; a step calls it once, at DG17. */
  readonly newReportId: () => ReportId;
  /** The destinations of the profile in the order of the dialog (C3-SET-156). */
  readonly destinations: readonly Ecg12Destination[];
  /** The name of the default destination, or `null` for the first row (C3-SET-158). */
  readonly defaultDestination: string | null;
  /** The guard `transmissionRunning`: the region `ecg12Send` is `connecting` or `sending` (C3-TX-011). */
  readonly transmissionRunning: boolean;
}

/** A timer starts (or restarts) with a delay, or stops without one. */
export interface Ecg12TimerEffect {
  readonly kind: "timer";
  readonly name: Ecg12TimerName;
  readonly delayMs: number | undefined;
}

/** The Not Implemented notice is asked for (DG19). */
export interface Ecg12NoticeEffect {
  readonly kind: "notice";
}

/** `Pacer active - D-ECG not available` is shown for 3 s, restarted by a new press (DG02, DG25). */
export interface Ecg12RefusalEffect {
  readonly kind: "refusal";
}

/** The event that caused the step is raised again for the other regions (DG23). */
export interface Ecg12ReraiseEffect {
  readonly kind: "reraise";
}

/** `Start` saved the window that starts at `windowStartMs` (DG09). */
export interface Ecg12WindowSavedEffect {
  readonly kind: "windowSaved";
  readonly windowStartMs: number;
}

/** The analysis ended: the record is made and sent (DG17). */
export interface Ecg12RecordEffect {
  readonly kind: "record";
  readonly reportId: ReportId;
  /** Session time at the end of the analysis. */
  readonly at: number;
  readonly ageYears: number;
  readonly ageDefaulted: boolean;
  readonly sex: Ecg12Sex;
  readonly sexDefaulted: boolean;
}

/** `Print` asks the host to open the shared 12-lead view for the record (DG18). */
export interface Ecg12OpenViewEffect {
  readonly kind: "openView";
  readonly reportId: ReportId;
}

/** `Send` is refused: the message `D-ECG transmission has failed` shows (DG29, C3-TX-012). */
export interface Ecg12SendFailureEffect {
  readonly kind: "sendFailure";
}

/** A destination was confirmed: the transmission starts (DG31, `send.start`). */
export interface Ecg12SendStartEffect {
  readonly kind: "sendStart";
  readonly destination: Ecg12Destination;
}

/** What a step asks the machine to do, in order. */
export type Ecg12Effect =
  | Ecg12SendFailureEffect
  | Ecg12SendStartEffect
  | Ecg12TimerEffect
  | Ecg12NoticeEffect
  | Ecg12RefusalEffect
  | Ecg12ReraiseEffect
  | Ecg12WindowSavedEffect
  | Ecg12RecordEffect
  | Ecg12OpenViewEffect;

/** The result of a step: the new state and the effects. */
export interface Ecg12Step {
  readonly state: Ecg12State;
  readonly effects: readonly Ecg12Effect[];
}
