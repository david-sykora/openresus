import type { DecisionOverride } from "@openresus/device-sdk/shock-advisory";
import type {
  MonitorD3Mode,
  MonitorD3SetupProfile,
  NibpFailureKind,
  PatientSnapshot,
  SetupProfileId,
} from "@openresus/protocol";

import type { PacerMode } from "../pacer/pacer-model.js";
import type { BatteryContent } from "../power/battery.js";
import type { AlarmAutoLimitsEvent, AlarmVolumeSetEvent } from "./alarm-events.js";
import type { PatientCategory, TraineeSettings } from "./trainee-settings.js";

/** The keys and soft keys that send `press.<id>` and `release.<id>` (D3-CTL-020), in the order of the front. */
export const KEY_IDS = [
  "lead",
  "gain",
  "nibp",
  "alarmPause",
  "event",
  "menu",
  "energyDown",
  "energyUp",
  "charge",
  "shock",
  "soft1",
  "soft2",
  "soft3",
] as const;

/** A key or soft key of the front. */
export type KeyId = (typeof KEY_IDS)[number];

/** The three soft keys; their function is the label in their slot (D3-CTL-022). */
export const SOFT_KEY_IDS = ["soft1", "soft2", "soft3"] as const;

/** A soft key of the front. */
export type SoftKeyId = (typeof SOFT_KEY_IDS)[number];

/** A key whose function is its own, not the label of a slot: the ten keys of the left edge, the key row and the therapy keys. */
export type HardKeyId = Exclude<KeyId, SoftKeyId>;

/** The positions of the mode knob in clockwise order (MD-4, 01 "Mode knob"). */
export const MODE_POSITIONS = ["manual", "monitor", "off", "pacer", "aed"] as const;

/** A position of the mode knob. */
export type ModePosition = (typeof MODE_POSITIONS)[number];

/** A key or soft key went down (D3-CTL-020, D3-CTL-021). */
export interface PressEvent {
  readonly type: `press.${KeyId}`;
}

/** A key or soft key came up (D3-CTL-020). */
export interface ReleaseEvent {
  readonly type: `release.${KeyId}`;
}

/** The navigation knob was pressed (D3-CTL-051). */
export interface NavKnobPressEvent {
  readonly type: "navKnob.press";
}

/** The navigation knob was turned one detent clockwise (D3-CTL-050, D3-CTL-057). */
export interface NavKnobRotateCwEvent {
  readonly type: "navKnob.rotateCw";
}

/** The navigation knob was turned one detent counter-clockwise (D3-CTL-050, D3-CTL-057). */
export interface NavKnobRotateCcwEvent {
  readonly type: "navKnob.rotateCcw";
}

/**
 * Internal: a key that is active in the mode (D3-CTL-030 to D3-CTL-042). Its handler gives the
 * function and `KEY_FUNCTIONS` says whether it has an effect; a key without a handler does nothing
 * and plays no tone.
 */
export interface KeyFunctionEvent {
  readonly type: `key.${HardKeyId}`;
}

/** The mode knob was turned to a position by a click on its label (D3-CTL-060, KN01). */
export interface ModeKnobTurnEvent {
  readonly type: "modeKnob.turn";
  /** The position the knob goes to. */
  readonly position: ModePosition;
}

/** The mode knob body was rotated by one detent: `1` clockwise, `-1` counter-clockwise (D3-CTL-061, D3-CTL-063). */
export interface ModeKnobRotateEvent {
  readonly type: "modeKnob.rotate";
  readonly delta: -1 | 1;
}

/** Where a condition comes from: the instructor's command wins over the profile (D3-PWR-040). */
export type ConditionSource = "instructor" | "profile";

/** The battery slot changed (`setBattery` with well 1, D3-PWR-040, PW22). */
export interface ServerSetBatteryEvent {
  readonly type: "server.setBattery";
  /** A charge in percent or `"absent"`. */
  readonly level: BatteryContent;
  readonly source: ConditionSource;
}

/** Mains changed (`setAuxPower`, D3-PWR-040, PW22). */
export interface ServerSetMainsEvent {
  readonly type: "server.setMains";
  readonly on: boolean;
  readonly source: ConditionSource;
}

/** The pads cable was plugged in or out (`setTherapyCable`, D3-SET-042). */
export interface ServerSetTherapyCableEvent {
  readonly type: "server.setTherapyCable";
  readonly connected: boolean;
  readonly source: ConditionSource;
}

/** The instructor applied a setup profile (`applySetupProfile`, D3-SET-001, PW23). */
export interface SetupChangedEvent {
  readonly type: "setup.changed";
  readonly profileId: SetupProfileId;
  readonly profile: MonitorD3SetupProfile;
}

/**
 * The trainee changed a setting: the settings in force are replaced as a whole (D3-PWR-091). The
 * menus send it; the profile is never written (D3-SET-003).
 */
export interface TraineeSettingsChangedEvent {
  readonly type: "trainee.settingsChanged";
  readonly settings: TraineeSettings;
}

/** A category was confirmed on the screen (D3-PWR-081, D3-PWR-082); the same category changes nothing (D3-PWR-083). */
export interface CategorySetEvent {
  readonly type: "category.set";
  readonly category: PatientCategory;
}

/** Internal: the knob went to a new position (KN01); the power and mode regions act on it. */
export interface KnobChangedEvent {
  readonly type: "knob.changed";
  readonly position: ModePosition;
}

/** Internal: the lamp test ended (D3-PWR-013); the alarm system starts on it. */
export interface LampTestDoneEvent {
  readonly type: "lampTest.done";
  /** The mode the device was switched on into: alarms start off for `manual` and `aed`, active for `monitor` and `pacer` (D3-ALM-130). */
  readonly switchOnMode: MonitorD3Mode;
}

/**
 * Shows the Not Implemented notice, or restarts its 3.0 s (D3-MSG-013). The entry points of 11 raise
 * it; so do the soft keys `Freeze` and `Trends`.
 */
export interface NoticeShowEvent {
  readonly type: "notice.show";
}

/** The events of the `Mark Event` menu in order: `eventKey` of the run record (D3-EVT-007), independent of the screen language. */
export const EVENT_KEYS = [
  "generic",
  "adrenalin",
  "lidocaine",
  "atropine",
  "nitroglycerin",
  "morphine",
] as const;

/** The key of a marked event. */
export type EventKey = (typeof EVENT_KEYS)[number];

/** The id of a menu panel, for example `main` or `others`; the owner of a menu chooses it. */
export type MenuId = string;

/** The mode a manual therapy access asks for (D3-PWR-070). */
export type AccessMode = "manual" | "pacer";

/** Opens a menu panel from the main screen: a knob press on a parameter block (MN06, D3-SCR-065). */
export interface PanelOpenEvent {
  readonly type: "panel.open";
  readonly menu: MenuId;
}

/** An event was marked: the `Mark Event` item, or the Event key in AED mode (D3-EVT-004, D3-EVT-006). */
export interface EventMarkEvent {
  readonly type: "event.mark";
  readonly key: EventKey;
}

/** The manual therapy access was granted: `Confirm`, or `OK` with the right password (D3-PWR-072, D3-PWR-074). */
export interface AccessGrantedEvent {
  readonly type: "access.granted";
  readonly mode: AccessMode;
}

/** The open dialog closes as its `Cancel` would (D3-PWR-072, D3-CTL-036). */
export interface DialogCloseEvent {
  readonly type: "dialog.close";
}

/** The patient snapshot changed (04, "Server interface"): the channels read what they need from it. */
export interface PatientUpdatedEvent {
  readonly type: "patient.updated";
  readonly snapshot: PatientSnapshot;
}

/** A QRS complex of the server rhythm, with the session time of its onset and its duration (D3-ECG-041, D3-SYN-008). */
export interface PatientQrsEvent {
  readonly type: "patient.qrs";
  readonly at: number;
  /** The duration of the complex in ms; the R peak is in its middle, `at + round(qrsMs / 2)`. */
  readonly qrsMs: number;
  /** The complex is a captured paced complex of the device's own pulse, not a beat of the intrinsic rhythm (D3-PAC-035); absent means intrinsic. */
  readonly paced?: boolean;
}

/** A pleth pulse reaches the sensor, with the session time (200 ms after the QRS of its beat, D3-SPO-012). */
export interface PatientPulseEvent {
  readonly type: "patient.pulse";
  readonly at: number;
}

/** The end of an exhalation of the capnogram, with the session time of its last sample and of its rise above the threshold (D3-CO2-004, D3-CO2-006). */
export interface PatientBreathEndEvent {
  readonly type: "patient.breathEnd";
  readonly at: number;
  /** The session time of the first sample above the threshold. */
  readonly riseAt: number;
}

/** Internal: the next edge of a channel is due (`timer.relearn`, `timer.hrHold`, `timer.noQrs`, the heart, the HR second). */
export interface MonitorWakeEvent {
  readonly type: "monitor.wake";
}

/** `Relearn Arrh.` was selected (D3-ECG-092, EC07). */
export interface EcgRelearnEvent {
  readonly type: "ecg.relearn";
}

/**
 * A shock was delivered (D3-ECG-050, EC07): Manual Defib and AED mode raise it when their
 * shock-delivered event happens; the ECG starts a relearn without an HR hold.
 */
export interface ShockDeliveredEvent {
  readonly type: "ecg.shockDelivered";
}

/** Internal: the next event of the NIBP measurement is due (pump start, a step, the result, the cuff empty, a scheduled start, STAT, D3-NBP-020 to D3-NBP-025). */
export interface NibpWakeEvent {
  readonly type: "nibp.wake";
}

/** `NIBP STAT` was selected in `NIBP Setup` (D3-NBP-015, D3-NBP-016, NB04). */
export interface NibpStatEvent {
  readonly type: "nibp.stat";
}

/** The instructor armed a failure for the next measurement, or cleared it with `null` (`setNextNibpFailure`, D3-NBP-040). */
export interface NibpArmFailureEvent {
  readonly type: "nibp.armFailure";
  readonly kind: NibpFailureKind | null;
}

/** The instructor fails the running measurement at once (`failNibpNow`, D3-NBP-040, NB12). */
export interface NibpFailNowEvent {
  readonly type: "nibp.failNow";
  readonly kind: NibpFailureKind;
}

/** Internal: the next event of the therapy is due (charge done, the auto disarm, a repeat of a held energy key, the end of a message, a synchronised delivery). */
export interface TherapyWakeEvent {
  readonly type: "therapy.wake";
}

/** The `Disarm` soft key was pressed (MA09, D3-MAN-038). */
export interface TherapyDisarmEvent {
  readonly type: "therapy.disarm";
}

/** `Enter Sync` was pressed: the confirmation dialog or the source dialog opens (SY01, SY04). */
export interface SyncEnterEvent {
  readonly type: "sync.enter";
}

/** `Confirm` of the sync confirmation dialog (SY02). */
export interface SyncConfirmEvent {
  readonly type: "sync.confirm";
}

/** `Local` of the sync source dialog (SY05). */
export interface SyncLocalEvent {
  readonly type: "sync.local";
}

/** `Remote` of the sync source dialog: Not Implemented (SY06, D3-SYN-022). */
export interface SyncRemoteEvent {
  readonly type: "sync.remote";
}

/** `Exit Sync` was pressed (SY08). */
export interface SyncExitEvent {
  readonly type: "sync.exit";
}

/** The `Alarm Reset` soft key was pressed: it acknowledges, clears and unlatches the alarms in the state `normal` and `audioOff` (D3-ALM-161 to D3-ALM-165, D3-MAN-057). */
export interface AlarmResetPressedEvent {
  readonly type: "alarm.resetPressed";
}

/** Internal: the next onset delay or the end of the Alarm Pause is due (05, "Timings"). */
export interface AlarmWakeEvent {
  readonly type: "alarm.wake";
}

/** The metronome starts: the CPR status of the AED mode raises it; tests raise it in AED mode (CP01). */
export interface MetronomeStartEvent {
  readonly type: "metronome.start";
}

/** The metronome stops: a request of 06 (CP06); leaving AED mode and the switch-off stop it by themselves. */
export interface MetronomeStopEvent {
  readonly type: "metronome.stop";
}

/** Internal: the next beat of the metronome is due (CP03 to CP05). */
export interface MetronomeWakeEvent {
  readonly type: "metronome.wake";
}

/** The `Pause for CPR` soft key of the AED mode was pressed (AE13, AE18, AE25, D3-AED-090). */
export interface AedPauseForCprEvent {
  readonly type: "aed.pauseForCpr";
}

/** The `Resume Analyzing` soft key of the AED mode was pressed (AE31, AE32, D3-AED-080). */
export interface AedResumeAnalyzingEvent {
  readonly type: "aed.resumeAnalyzing";
}

/** `Start Pacing` (PA04, D3-PAC-028). */
export interface PacerStartEvent {
  readonly type: "pacer.start";
}

/** `Stop Pacing` (PA05, D3-PAC-030). */
export interface PacerStopEvent {
  readonly type: "pacer.stop";
}

/** `4:1` pressed (PA06, D3-PAC-033); its release is `release.soft2`. */
export interface PacerFourToOneEvent {
  readonly type: "pacer.fourToOne";
}

/** A rate edit reached a value; it applies at once (D3-PAC-020). */
export interface PacerSetRateEvent {
  readonly type: "pacer.setRate";
  readonly rate: number;
}

/** An output edit reached a value; it applies at once (D3-PAC-020). */
export interface PacerSetOutputEvent {
  readonly type: "pacer.setOutput";
  readonly output: number;
}

/** The pacer mode choice was confirmed by the knob press (D3-PAC-023). */
export interface PacerSetModeEvent {
  readonly type: "pacer.setMode";
  readonly mode: PacerMode;
}

/** The next pulse of the pacer is due. */
export interface PacerWakeEvent {
  readonly type: "pacer.wake";
}

/** The instructor forces the decision of the next analysis, or clears it with `auto` (`setNextAnalysisOverride`, D3-AED-034). */
export interface ServerForceDecisionEvent {
  readonly type: "server.forceDecision";
  readonly decision: DecisionOverride;
}

export type { AlarmAutoLimitsEvent, AlarmVolumeSetEvent } from "./alarm-events.js";

/** Every event the MonitorD3 machine accepts. */
export type MonitorD3Event =
  | PressEvent
  | ReleaseEvent
  | NavKnobPressEvent
  | NavKnobRotateCwEvent
  | NavKnobRotateCcwEvent
  | KeyFunctionEvent
  | ModeKnobTurnEvent
  | ModeKnobRotateEvent
  | ServerSetBatteryEvent
  | ServerSetMainsEvent
  | ServerSetTherapyCableEvent
  | SetupChangedEvent
  | TraineeSettingsChangedEvent
  | CategorySetEvent
  | KnobChangedEvent
  | LampTestDoneEvent
  | NoticeShowEvent
  | PanelOpenEvent
  | EventMarkEvent
  | AccessGrantedEvent
  | DialogCloseEvent
  | PatientUpdatedEvent
  | PatientQrsEvent
  | PatientPulseEvent
  | PatientBreathEndEvent
  | MonitorWakeEvent
  | EcgRelearnEvent
  | ShockDeliveredEvent
  | NibpWakeEvent
  | NibpStatEvent
  | NibpArmFailureEvent
  | NibpFailNowEvent
  | TherapyWakeEvent
  | TherapyDisarmEvent
  | SyncEnterEvent
  | SyncConfirmEvent
  | SyncLocalEvent
  | SyncRemoteEvent
  | SyncExitEvent
  | AlarmResetPressedEvent
  | AlarmWakeEvent
  | AlarmVolumeSetEvent
  | AlarmAutoLimitsEvent
  | MetronomeStartEvent
  | MetronomeStopEvent
  | MetronomeWakeEvent
  | AedPauseForCprEvent
  | AedResumeAnalyzingEvent
  | PacerStartEvent
  | PacerStopEvent
  | PacerFourToOneEvent
  | PacerSetRateEvent
  | PacerSetOutputEvent
  | PacerSetModeEvent
  | PacerWakeEvent
  | ServerForceDecisionEvent;
