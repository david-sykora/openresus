import type { NibpFailureKind, PatientSnapshot, SetupProfileId } from "@openresus/protocol";

import type { MenuId } from "../menus/index.js";
import type { MessageKey, MessageParams } from "../messages/index.js";
import type { CprSelection } from "../metronome/index.js";
import type {
  Co2Scale,
  LeadEntry,
  Spo2Averaging,
  Spo2Parameter,
  Spo2Sensitivity,
} from "../monitoring/index.js";
import type { SetupProfile } from "../setup-profile.js";
import type { BatteryLevel, WellNumber } from "./battery.js";
import type { ChannelSourceEvent } from "./channel-events.js";
import type { DecisionOverride, RestorableSettings } from "./context.js";
import type { InitialPressure, NibpInterval } from "./nibp-context.js";
import type { TransmissionEvent } from "./transmission-events.js";
import type { MenuTimeoutEvent, PrintStartEvent } from "./twelve-lead-events.js";

/** The 26 controls of the front panel (01-controls). */
export const CONTROL_IDS = [
  "on",
  "energyUp",
  "energyDown",
  "charge",
  "shock",
  "cpr",
  "analyze",
  "lead",
  "size",
  "sync",
  "pacer",
  "rateUp",
  "rateDown",
  "currentUp",
  "currentDown",
  "pause",
  "nibp",
  "alarms",
  "options",
  "event",
  "home",
  "brightness",
  "twelveLead",
  "transmit",
  "eventSummary",
  "print",
] as const;

/** The ID of a front-panel control. */
export type ControlId = (typeof CONTROL_IDS)[number];

/** A control goes down (`press.<control>`). */
export interface PressEvent {
  readonly type: `press.${ControlId}`;
}

/** A control comes up (`release.<control>`). */
export interface ReleaseEvent {
  readonly type: `release.${ControlId}`;
}

/** The speed dial turns by one detent; positive is clockwise. */
export interface DialRotateEvent {
  readonly type: "dial.rotate";
  readonly delta: -1 | 1;
}

/** The speed dial is pressed. */
export interface DialPressEvent {
  readonly type: "dial.press";
}

/** The simulated patient changed (input from the server). */
export interface PatientUpdatedEvent {
  readonly type: "patient.updated";
  readonly snapshot: PatientSnapshot;
}

/** The instructor sets the content of a battery well. */
export interface SetBatteryEvent {
  readonly type: "server.setBattery";
  readonly well: WellNumber;
  readonly level: BatteryLevel;
}

/** The instructor connects or removes auxiliary power. */
export interface SetAuxEvent {
  readonly type: "server.setAux";
  readonly on: boolean;
}

/** The instructor connects the therapy cable, sound again (`server.cableOk`). */
export interface CableOkEvent {
  readonly type: "server.cableOk";
}

/** The instructor makes the therapy cable faulty (`server.cableFault`). */
export interface CableFaultEvent {
  readonly type: "server.cableFault";
}

/** The instructor overrides the next shock advisory decision (`server.forceDecision`, L15-AED-045). */
export interface ForceDecisionEvent {
  readonly type: "server.forceDecision";
  readonly decision: DecisionOverride;
}

/** The instructor arms the failure of the next completed NIBP measurement, or clears it with `null` (`server.nibpFailNext`, NB15). */
export interface NibpFailNextEvent {
  readonly type: "server.nibpFailNext";
  readonly kind: NibpFailureKind | null;
}

/** The instructor fails the NIBP measurement that is running (`server.nibpFailNow`, NB08). */
export interface NibpFailNowEvent {
  readonly type: "server.nibpFailNow";
  readonly kind: NibpFailureKind;
}

/** The instructor chose another setup profile (L15-SET-001). */
export interface SetupChangedEvent {
  readonly type: "setup.changed";
  /** Id of the profile the values come from. */
  readonly profileId: SetupProfileId;
  readonly profile: SetupProfile;
}

/** The QRS detector found a QRS complex (`patient.qrs` in the statechart, L15-ECG-007). */
export interface QrsDetectedEvent {
  readonly type: "qrs.detected";
  /** Session time of the onset of the QRS complex in milliseconds. */
  readonly at: number;
  /** Duration of the QRS complex in milliseconds; the R peak is taken at half of it. */
  readonly qrsMs: number;
}

/** The breath detector found a breath (L15-CO2-002). */
export interface BreathDetectedEvent {
  readonly type: "co2.breath";
  /** Session time in milliseconds at which the waveform rose through the detection threshold. */
  readonly startedAtMs: number;
  /** Highest CO2 of the breath in mmHg. */
  readonly peakMmHg: number;
}

/** A pulse reaches the SpO2 probe (`patient.pulseBeat`, SP15). */
export interface PulseBeatEvent {
  readonly type: "pulse.beat";
}

/** Events from outside the device: controls, the dial, the patient, the instructor and the setup. */
export type InputEvent =
  | PressEvent
  | ReleaseEvent
  | DialRotateEvent
  | DialPressEvent
  | PatientUpdatedEvent
  | QrsDetectedEvent
  | BreathDetectedEvent
  | PulseBeatEvent
  | SetBatteryEvent
  | SetAuxEvent
  | CableOkEvent
  | CableFaultEvent
  | ForceDecisionEvent
  | NibpFailNextEvent
  | NibpFailNowEvent
  | SetupChangedEvent;

/** The device starts in a mode after the boot sequence (L15-PWR-010). */
export interface StartEvent {
  readonly type: "start.manual" | "start.aed" | "start.advisory";
}

/** Checks the battery supply again; raised after every change of the batteries (PW12). */
export interface PowerEvaluateEvent {
  readonly type: "power.evaluate";
}

/** All battery capacity is used up and there is no auxiliary power (PW12). */
export interface PowerExhaustedEvent {
  readonly type: "power.exhausted";
}

/** The 2 s hold of ON ran out (`timer.onHold`). */
export interface OnHoldEvent {
  readonly type: "timer.onHold";
}

/** Closes the open menu. */
export interface MenuCloseEvent {
  readonly type: "menu.close";
}

/** Opens a menu, replacing the open one (UI09); raised by the regions that own a menu. */
export interface UiOpenEvent {
  readonly type: "ui.open";
  readonly id: MenuId;
}

/** Adds a message, or renews it when it is already active (MS01, MS02). */
export interface MessageAddEvent {
  readonly type: "msg.add";
  readonly key: MessageKey;
  readonly params?: MessageParams;
  /** Lifetime in milliseconds of a timed message; a message without one stays while its condition holds. */
  readonly durationMs?: number;
}

/** Removes a message (MS03). */
export interface MessageRemoveEvent {
  readonly type: "msg.remove";
  readonly key: MessageKey;
}

/** The lifetime of a timed message ran out (MS04). */
export interface MessageTimerEvent {
  readonly type: "timer.msg";
  readonly key: MessageKey;
}

/** The settings that a power on within 30 s restores changed; raised by the regions that own them. */
export interface SettingsUpdateEvent {
  readonly type: "settings.update";
  readonly settings: RestorableSettings;
}

/** The shock counter changed; raised by the therapy region. */
export interface ShockCountEvent {
  readonly type: "therapy.shockCount";
  readonly count: number;
}

/** A lead of the `Lead` menu was highlighted and so selected (EC04 to EC06). */
export interface LeadSelectEvent {
  readonly type: "lead.select";
  readonly entry: LeadEntry;
}

/** A size of the `Size` menu was highlighted and so selected (EC08, EC09). */
export interface SizeSelectEvent {
  readonly type: "size.select";
  /** Index into the list of sizes. */
  readonly index: number;
}

/** The QRS volume was set in the HR area menu (EC19). */
export interface QrsVolumeEvent {
  readonly type: "ui.qrsVolume";
  readonly volume: number;
}

/** The `SpO2 Volume` row of the SpO2 area menu changed (SP16, OQ-192). */
export interface Spo2VolumeEvent {
  readonly type: "ui.spo2Setting";
  readonly setting: "volume";
  readonly value: number;
}

/** The `Sensitivity` row of the SpO2 area menu changed (SP16). */
export interface Spo2SensitivityEvent {
  readonly type: "ui.spo2Setting";
  readonly setting: "sensitivity";
  readonly value: Spo2Sensitivity;
}

/** The `Averaging Time` row of the SpO2 area menu changed (SP16). */
export interface Spo2AveragingEvent {
  readonly type: "ui.spo2Setting";
  readonly setting: "averaging";
  readonly value: Spo2Averaging;
}

/** A setting of the SpO2 area menu changed (SP16). */
export type Spo2SettingEvent = Spo2VolumeEvent | Spo2SensitivityEvent | Spo2AveragingEvent;

/** The parameter row of the SpO2 area menu chose SpO2, COHb or MetHb (SP10). */
export interface Spo2ParameterEvent {
  readonly type: "spo2.parameter";
  readonly parameter: Spo2Parameter;
}

/** The scale of the CO2 area changed in its menu (CO10, UI25, OQ-125). */
export interface Co2ScaleEvent {
  readonly type: "ui.co2Scale";
  readonly scale: Co2Scale;
}

/**
 * What the patient adapter tells the therapy regions when the pads, the therapy cable or the motion
 * flag change (`patient.padsOn`, `patient.padsOff`, `patient.cableOn`, `patient.cableOff`,
 * `patient.motionStart`, `patient.motionStop` in 13-statechart). The machine derives them from the
 * snapshots of the patient and from the cable events of the instructor.
 */
export interface PatientConditionEvent {
  readonly type:
    | "patient.padsOn"
    | "patient.padsOff"
    | "patient.cuffOff"
    | "patient.cableOn"
    | "patient.cableOff"
    | "patient.motionStart"
    | "patient.motionStop";
}

/** A shock was delivered (`shock.delivered`): the ECG region shows dashes for the heart rate (L15-MAN-026). */
export interface ShockDeliveredEvent {
  readonly type: "shock.delivered";
}

/** A timer of the monitoring regions ran out. */
export interface MonitoringTimerEvent {
  readonly type: "timer.hrFirst" | "timer.hrUpdate" | "timer.apnea" | "timer.apneaTick";
}

/**
 * The AED protocol starts, stops or silences the metronome (`metronome.start`, `metronome.stop`,
 * `metronome.silenceToggle`, ME07 to ME09).
 */
export interface MetronomeCommandEvent {
  readonly type: "metronome.start" | "metronome.stop" | "metronome.silenceToggle";
}

/** A row of the `CPR Metronome` menu was selected (`cpr.select`, UI16, UI17). */
export interface CprSelectEvent {
  readonly type: "cpr.select";
  /** The age-airway setting of the row, or `stop` for `Stop Metronome`. */
  readonly setting: CprSelection;
}

/** The time to the next tock ran out (`timer.tock`, ME10, ME11). */
export interface TockEvent {
  readonly type: "timer.tock";
}

/** A timer of the AED protocol ran out: the voice prompt repeats (TH023, TH024) or a second of the CPR countdown passed (TH047), or the sounds of a charge that was silent are due (TH126, TH127). */
export interface AedTimerEvent {
  readonly type: "timer.voiceRepeat" | "timer.cprSecond" | "timer.chargedSounds";
}

/**
 * A timer of the pacer ran out (PC16, PC28, PC29): the next slot of the pulse grid
 * (`timer.pulse`), the 30 s repeat of the electrodes-off tone (`timer.alarmRepeat`) or the 10 s
 * without a change (`timer.pacingSet`).
 */
export interface PacerTimerEvent {
  readonly type: "timer.pulse" | "timer.alarmRepeat" | "timer.pacingSet";
}

/** PACER without a usable therapy cable: the Manual mode shows `Connect cable` (`pacer.needsCable`, PC02, TH116). */
export interface PacerNeedsCableEvent {
  readonly type: "pacer.needsCable";
}

/** Channel 1 changes from `Paddles` to lead II because the pads cannot sense the ECG while pacing (`ecg.leadII`, PC01, EC17). */
export interface EcgLeadIIEvent {
  readonly type: "ecg.leadII";
}

/** The NIBP area menu starts a measurement like the key (`nibp.start`, NB02 to NB04; raised by the menu row). */
export interface NibpStartEvent {
  readonly type: "nibp.start";
}

/** The `Interval` row of the NIBP area menu changed (`ui.nibpInterval`, NB10, NB11; raised by the menu row). */
export interface NibpIntervalEvent {
  readonly type: "ui.nibpInterval";
  readonly minutes: NibpInterval;
}

/** The `Initial Pressure` row of the NIBP area menu changed (`ui.nibpInitialPressure`, NB13; raised by the menu row). */
export interface NibpInitialPressureEvent {
  readonly type: "ui.nibpInitialPressure";
  readonly mmHg: InitialPressure;
}

/**
 * What the nibp region tells itself: the module is ready (`nibp.ready`, NB01), the interval is due
 * (`nibp.auto`, NB05, NB06) and the interval starts again (`nibp.restart`, NB04, NB05, NB06).
 */
export interface NibpInternalEvent {
  readonly type: "nibp.ready" | "nibp.auto" | "nibp.restart";
}

/** Events the machine raises to itself or that later regions raise. */
export type InternalEvent =
  | StartEvent
  | PowerEvaluateEvent
  | PowerExhaustedEvent
  | OnHoldEvent
  | MenuCloseEvent
  | MenuTimeoutEvent
  | PrintStartEvent
  | UiOpenEvent
  | ChannelSourceEvent
  | MessageAddEvent
  | MessageRemoveEvent
  | MessageTimerEvent
  | SettingsUpdateEvent
  | ShockCountEvent
  | LeadSelectEvent
  | SizeSelectEvent
  | QrsVolumeEvent
  | Spo2SettingEvent
  | Spo2ParameterEvent
  | Co2ScaleEvent
  | PatientConditionEvent
  | ShockDeliveredEvent
  | MetronomeCommandEvent
  | CprSelectEvent
  | TockEvent
  | AedTimerEvent
  | MonitoringTimerEvent
  | PacerTimerEvent
  | PacerNeedsCableEvent
  | EcgLeadIIEvent
  | NibpStartEvent
  | NibpIntervalEvent
  | NibpInitialPressureEvent
  | NibpInternalEvent
  | TransmissionEvent;

/** Every event of the MonitorL15 machine. */
export type MachineEvent = InputEvent | InternalEvent;
