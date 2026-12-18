import type { ReportId } from "@openresus/protocol";

import type { RecordTwelveLeadEffect } from "./twelve-lead-effects.js";
import type { TwelveLeadKeyId, ViewFacts } from "./twelve-lead-keys.js";
import type { OpenedFrom, SettingsField, TwelveLeadModel } from "./twelve-lead-state.js";

/** The key `12 Lead Analysis` of the ECG menu or `12 Lead,` `Analysis` of `Procedures` was released (B8-L12-003, B8-L12-004). */
export interface OpenViewEvent {
  readonly kind: "open";
  readonly from: OpenedFrom;
}

/** A key of the view or of one of its panels acts. */
export interface KeyViewEvent {
  readonly kind: "key";
  readonly key: TwelveLeadKeyId;
}

/** A row of `Saved Reports` is selected (B8-L12-023). */
export interface RowViewEvent {
  readonly kind: "row";
  readonly row: number;
}

/** A field of the settings panel acts: the list opens or the age is edited (B8-SCR-083). */
export interface FieldViewEvent {
  readonly kind: "field";
  readonly field: SettingsField;
}

/** A touch on a triangle of the age spinner (B8-SCR-085). */
export interface StepViewEvent {
  readonly kind: "step";
  readonly delta: -1 | 1;
}

/** A touch on a row of the open `Gender` list (B8-SCR-087). */
export interface ListRowViewEvent {
  readonly kind: "listRow";
  readonly row: number;
}

/** A touch outside the open list (B8-SCR-087). */
export interface ListDismissViewEvent {
  readonly kind: "listDismiss";
}

/** A knob detent while the list is open or the age is edited (B8-CTL-036). */
export interface DetentViewEvent {
  readonly kind: "detent";
  readonly delta: -1 | 1;
}

/** A knob press while the list is open or the age is edited (B8-CTL-036). */
export interface PressViewEvent {
  readonly kind: "press";
}

/** Any touch leaves the edit state (B8-SCR-085). */
export interface LeaveEditViewEvent {
  readonly kind: "leaveEdit";
}

/** A new patient snapshot: the lead set may have become complete or incomplete (B8-L12-013). */
export interface LeadsViewEvent {
  readonly kind: "leads";
}

/** The 10 s of the collecting period are over (B8-L12-013). */
export interface ReadyViewEvent {
  readonly kind: "ready";
}

/** The 0.8 s of the analysis are over (B8-L12-015, B8-L12-016). */
export interface AnalysisEndViewEvent {
  readonly kind: "analysisEnd";
}

/** The events of the settings panel that are not keys: the list `Gender`, the spinner `Age` and the knob in them. */
export type SettingsViewEvent =
  | FieldViewEvent
  | StepViewEvent
  | ListRowViewEvent
  | ListDismissViewEvent
  | DetentViewEvent
  | PressViewEvent
  | LeaveEditViewEvent;

/** What the view is asked to do; the machine turns its events and the input of the focus targets into these. */
export type ViewEvent =
  | OpenViewEvent
  | KeyViewEvent
  | RowViewEvent
  | SettingsViewEvent
  | LeadsViewEvent
  | ReadyViewEvent
  | AnalysisEndViewEvent;

/** What a step reads besides the model: the clock, the cable, the setting and the source of the record ids. */
export interface StepEnv extends ViewFacts {
  /** The session clock in milliseconds. */
  readonly nowMs: number;
  /** The local time of that moment in milliseconds, for the time of a record (B8-L12-023). */
  readonly localMs: number;
  /** A new record id from the injected random source (TL-01). */
  readonly newReportId: () => ReportId;
}

/** The timers of the view (10, "States"): the end of the collecting period and the end of the analysis. */
export type ViewTimer = "ready" | "analysis";

/** Starts the timer; one that runs with the same name is replaced. */
export interface StartTimerEffect {
  readonly kind: "startTimer";
  readonly timer: ViewTimer;
  readonly delayMs: number;
}

/** Cancels the timer. */
export interface CancelTimerEffect {
  readonly kind: "cancelTimer";
  readonly timer: ViewTimer;
}

/** The analysis ended: keep the record and report it (B8-L12-016, B8-L12-030). */
export interface RecordViewEffect {
  readonly kind: "record";
  readonly effect: RecordTwelveLeadEffect;
}

/** Ask the host to open the shared 12-lead view for a record (TL-12). */
export interface OpenSharedViewEffect {
  readonly kind: "openShared";
  readonly reportId: ReportId;
}

/** The Not Implemented notice (B8-L12-022). */
export interface NoticeViewEffect {
  readonly kind: "notice";
}

/** The view closed: open the menu it came from (B8-L12-026). */
export interface MenuViewEffect {
  readonly kind: "menu";
  readonly menu: OpenedFrom;
}

/** What the machine does for a step besides keeping the model. */
export type ViewEffect =
  | StartTimerEffect
  | CancelTimerEffect
  | RecordViewEffect
  | OpenSharedViewEffect
  | NoticeViewEffect
  | MenuViewEffect;

/** The result of a step: the new model, the effects in order and the focus to move to. */
export interface ViewStep {
  readonly model: TwelveLeadModel;
  readonly effects: readonly ViewEffect[];
  /** The focus id to move to; `undefined` keeps the focus where it is. */
  readonly focus: string | undefined;
}
