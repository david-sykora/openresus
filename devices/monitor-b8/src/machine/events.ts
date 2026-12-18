import type {
  MonitorB8SetupProfile,
  NibpFailureKind,
  PatientSnapshot,
  SetupProfileId,
} from "@openresus/protocol";

import type { PanelEvent, PanelValueSetEvent } from "../menus/panel-events.js";
import type { MessageKey } from "../messages/message-catalogue.js";
import type {
  KeyViewEvent,
  RowViewEvent,
  SettingsViewEvent,
} from "../twelve-lead/twelve-lead-events.js";
import type { LaterTaskEvent } from "./key-events.js";

/** The on/standby button was pressed (B8-CTL-040): it acts at the press, the release does nothing. */
export interface PressPowerEvent {
  readonly type: "press.power";
}

/** A pointer went down inside the screen (B8-CTL-020); `x` and `y` are logical px of the 1280 x 1024 screen. */
export interface TouchPressEvent {
  readonly type: "touch.press";
  readonly x: number;
  readonly y: number;
}

/** The pointer came up (B8-CTL-020); `x` and `y` are logical px, outside the screen for a cancelled touch. */
export interface TouchReleaseEvent {
  readonly type: "touch.release";
  readonly x: number;
  readonly y: number;
}

/** The knob turned one detent: `1` clockwise, `-1` counter-clockwise (B8-CTL-030). */
export interface KnobRotateEvent {
  readonly type: "knob.rotate";
  readonly delta: -1 | 1;
}

/** The knob was pressed (B8-CTL-031). */
export interface KnobPressEvent {
  readonly type: "knob.press";
}

/**
 * The `Home` key of the main menu bar, or Escape on the keyboard (B8-SCR-049, B8-CTL-032): closes
 * the open menu panel and moves the focus to the patient box (B8-SCR-077, B8-SCR-089).
 */
export interface HomeKeyEvent {
  readonly type: "key.home";
}

/** Where a mains change comes from: the instructor's condition or the profile (B8-PWR-040). */
export type MainsSource = "instructor" | "profile";

/** Mains changed (PW10, PW11, PW13 to PW15). */
export interface ServerSetMainsEvent {
  readonly type: "server.setMains";
  readonly on: boolean;
  /** The instructor's condition wins over the profile from then on (B8-PWR-040). */
  readonly source: MainsSource;
}

/** The instructor applied a setup profile (PW17, B8-SET-001). */
export interface SetupChangedEvent {
  readonly type: "setup.changed";
  readonly profileId: SetupProfileId;
  readonly profile: MonitorB8SetupProfile;
}

/**
 * The trainee changed a setting: the settings in force are replaced as a whole. The menus raise it;
 * the profile is never written (B8-PWR-050).
 */
export interface TraineeSettingsEvent {
  readonly type: "trainee.settingsChanged";
  readonly settings: MonitorB8SetupProfile;
}

/** The Not Implemented notice is asked for by an out-of-scope entry point (B8-OPT-001). */
export interface NoticeShowEvent {
  readonly type: "notice.show";
}

/** The timer of a timed message ended (B8-MSG-005). */
export interface TimerMsgEvent {
  readonly type: "timer.msg";
  readonly key: MessageKey;
}

/**
 * A key, a row or a field of the 12-lead view was selected by a release or a knob press, or the knob
 * acts on its open list or edited age (10, "Control matrix").
 */
export interface TwelveLeadInputEvent {
  readonly type: "twelveLead.input";
  readonly input: KeyViewEvent | RowViewEvent | SettingsViewEvent;
}

/** The 0.8 s of the analysis ended (B8-L12-015, `timer.l12Analysis`). */
export interface TimerL12AnalysisEvent {
  readonly type: "timer.l12Analysis";
}

/** The 10 s of the collecting period ended (B8-L12-013, `timer.l12Ready`). */
export interface TimerL12ReadyEvent {
  readonly type: "timer.l12Ready";
}

/** The patient snapshot changed (04, "Server interface"): the channels read what they need from it. */
export interface PatientUpdatedEvent {
  readonly type: "patient.updated";
  readonly snapshot: PatientSnapshot;
}

/** A QRS of the server rhythm at a session time (B8-ECG-021); the detector of the runtime raises it. */
export interface PatientQrsEvent {
  readonly type: "patient.qrs";
  readonly at: number;
}

/** A pleth pulse reaches the sensor at a session time (B8-SPO-007): it plays the pulse tone. */
export interface PatientPulseEvent {
  readonly type: "patient.pulseBeat";
  readonly at: number;
}

/** An exhalation of the capnogram ended (B8-CO2-003, B8-CO2-004). */
export interface PatientBreathEvent {
  readonly type: "patient.breathEnd";
}

/** The next time a monitoring channel changes by itself is reached (04, "Timings"). */
export interface MonitorWakeEvent {
  readonly type: "monitor.wake";
}

/** The next time an alarm changes by itself is reached: an arming criterion is met or an onset delay runs out (05, "Timings"). */
export interface AlarmWakeEvent {
  readonly type: "alarm.wake";
}

/** The next time the NIBP changes by itself is reached (04, "NIBP transitions"). */
export interface NibpWakeEvent {
  readonly type: "nibp.wake";
}

/** The instructor arms a failure for the next NIBP measurement; `null` clears it (B8-NBP-060). */
export interface NibpArmFailureEvent {
  readonly type: "nibp.armFailure";
  readonly kind: NibpFailureKind | null;
}

/** The instructor fails the running NIBP measurement at once (B8-NBP-060). */
export interface NibpFailNowEvent {
  readonly type: "nibp.failNow";
  readonly kind: NibpFailureKind;
}

/** The parameter windows of the factory page, which a touch can open the menu of (B8-SCR-044). */
export type WindowId = "hr" | "spo2" | "co2" | "temp" | "nibp";

/**
 * A touch or knob press on a parameter window asks for the menu of its parameter (B8-SCR-044): the
 * shell of that menu opens in the panel, or replaces the open one (B8-SCR-090).
 */
export interface WindowOpenEvent {
  readonly type: "window.open";
  readonly window: WindowId;
}

/**
 * A touch on the icon slot of the alarm area asks for the `Alarms Setup` menu at its `Audible &
 * Visual` tab (B8-SCR-020, B8-ALM-087).
 */
export interface AlarmsSetupOpenEvent {
  readonly type: "alarmsSetup.open";
}

/**
 * The events a selected focus target raises (B8-CTL-022, B8-CTL-034): the function of the target.
 * The main screen raises the notice and the two events above, the menu bar the key events, and the
 * open panel its own events.
 */
export type SelectionEvent =
  | NoticeShowEvent
  | WindowOpenEvent
  | AlarmsSetupOpenEvent
  | HomeKeyEvent
  | LaterTaskEvent
  | TwelveLeadInputEvent
  | PanelEvent;

/** Every event the MonitorB8 machine accepts. */
export type MonitorB8Event =
  | PressPowerEvent
  | TouchPressEvent
  | TouchReleaseEvent
  | KnobRotateEvent
  | KnobPressEvent
  | HomeKeyEvent
  | ServerSetMainsEvent
  | SetupChangedEvent
  | TraineeSettingsEvent
  | NoticeShowEvent
  | WindowOpenEvent
  | AlarmsSetupOpenEvent
  | LaterTaskEvent
  | PanelEvent
  | PanelValueSetEvent
  | TimerMsgEvent
  | TwelveLeadInputEvent
  | TimerL12AnalysisEvent
  | TimerL12ReadyEvent
  | PatientUpdatedEvent
  | PatientQrsEvent
  | PatientPulseEvent
  | PatientBreathEvent
  | MonitorWakeEvent
  | AlarmWakeEvent
  | NibpWakeEvent
  | NibpArmFailureEvent
  | NibpFailNowEvent;
