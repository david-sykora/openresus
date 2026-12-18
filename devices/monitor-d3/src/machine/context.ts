import type { Clock } from "@openresus/device-sdk";
import type { WallClock } from "@openresus/kernel";
import type {
  DeviceAction,
  MonitorD3Mode,
  MonitorD3SetupProfile,
  NibpFailureKind,
  PatientSnapshot,
  SetupProfileId,
} from "@openresus/protocol";

import { FRESH_ALARM_SIGNALS } from "../alarm/alarm-lamp.js";
import { FRESH_ALARMS } from "../alarm/alarm-runtime.js";
import { INITIAL_ALARM_STATE } from "../alarm/alarm-state.js";
import { DEVICE_TARGETS } from "../cursor/cursor-targets.js";
import { DEVICE_SOFT_KEYS } from "../input/soft-keys.js";
import { DEVICE_MENUS } from "../menus/device-menus.js";
import { IDLE_METRONOME } from "../metronome/metronome-step.js";
import { IDLE_MONITORING } from "../monitoring/monitoring-state.js";
import { FRESH_NIBP } from "../nibp/nibp-model.js";
import { batteryOfSetting } from "../power/battery.js";
import { COUNTDOWN_START } from "../power/timeline.js";
import { FRESH_THERAPY } from "../therapy/therapy-model.js";
import { initialTraineeSettings } from "./trainee-settings.js";

import type { AlarmSignalsMemory } from "../alarm/alarm-lamp.js";
import type { AlarmRuntime } from "../alarm/alarm-runtime.js";
import type { AlarmStateSlice } from "../alarm/alarm-state.js";
import type { DialogState } from "../dialogs/dialog-types.js";
import type { EditState } from "../input/edit.js";
import type { FocusTargetId, TargetSource } from "../input/focus-target.js";
import type { SoftKeySource } from "../input/soft-keys.js";
import type { MenuCatalogue, PanelState } from "../menus/menu-types.js";
import type { MetronomeState } from "../metronome/metronome-step.js";
import type { MonitoringState } from "../monitoring/monitoring-state.js";
import type { NibpState } from "../nibp/nibp-model.js";
import type { PacerState } from "../pacer/pacer-model.js";
import type { BatteryContent } from "../power/battery.js";
import type { RowId } from "../screen/mode-layout.js";
import type { SoundPort } from "../sound/sound-port.js";
import type { TherapyState } from "../therapy/therapy-model.js";
import type { EventKey, ModePosition } from "./events.js";
import type { TraineeSettings } from "./trainee-settings.js";

/** The sweep origin of each row that the mode shows (D3-SCR-118). */
export type RowOrigins = Readonly<Partial<Record<RowId, number>>>;

/** A profile that waits for the next switch-on (D3-SET-001). */
export interface PendingProfile {
  readonly profileId: SetupProfileId;
  readonly profile: MonitorD3SetupProfile;
}

/** A marked event: its key and the session time of the press (D3-EVT-004, D3-EVT-008). */
export interface EventMarkRecord {
  readonly key: EventKey;
  readonly markedAt: number;
}

/** What the machine needs from outside when it starts. */
export interface MachineInput {
  /** The injected session clock; all timers run on it (TS-40). */
  readonly clock: Clock;
  /** The injected wall clock: the date and the time of day of the host (D3-SET-060). */
  readonly wallClock: WallClock;
  /** The id of the profile the device starts with. */
  readonly setupProfileId: SetupProfileId;
  /** The profile the device starts with. */
  readonly setup: MonitorD3SetupProfile;
  /** Reports an action to the server (`send:powerChanged`). */
  readonly sendAction: (action: DeviceAction) => void;
  /** The port through which the machine asks for sounds (D3-PWR-019). */
  readonly sound: SoundPort;
  /** The focus targets of the main screen; the elements of D3-SCR-061 by default. Tests inject a list (D3-CTL-053). */
  readonly targets?: TargetSource;
  /** The menus of the device; `DEVICE_MENUS` by default. Tests inject test menus. */
  readonly menus?: MenuCatalogue;
  /** The three soft-key slots; `Freeze` and `Trends` in Monitor mode, the keys of the other modes elsewhere (D3-CTL-022, D3-SCR-057). Tests inject labels. */
  readonly softKeys?: SoftKeySource;
}

/** What an action or a guard that reads only the context receives. */
export interface ContextArgs {
  readonly context: MachineContext;
}

/** The data of the machine (03-power-and-setup, "Transitions"). */
export interface MachineContext {
  readonly clock: Clock;
  readonly wallClock: WallClock;
  /**
   * How far the wall clock is ahead of the session clock, in whole milliseconds. It is read at the
   * start of the device and at every switch-on turn or restart, so every time of day of a mission has
   * one source and the texts of the screen agree (D3-SET-060, OQ-2403).
   */
  readonly wallOffsetMs: number;
  readonly sendAction: (action: DeviceAction) => void;
  readonly sound: SoundPort;
  /** The focus targets of the main screen (D3-CTL-053). */
  readonly targets: TargetSource;
  /** The menus of the device. */
  readonly menus: MenuCatalogue;
  /** The three soft-key slots (D3-CTL-022). */
  readonly softKeys: SoftKeySource;
  /** The id of the profile in force. */
  readonly profileId: SetupProfileId;
  /** The profile in force (D3-SET-001). */
  readonly profile: MonitorD3SetupProfile;
  /** The profile that waits for the next switch-on (D3-SET-001). */
  readonly pending: PendingProfile | undefined;
  /** The position of the mode knob, a fact of the device in every power state (D3-CTL-065). */
  readonly knob: ModePosition;
  /** What the battery slot holds (D3-PWR-040). */
  readonly battery: BatteryContent;
  /** The instructor set the battery condition: it wins over the profile (D3-PWR-040). */
  readonly batteryConditionSet: boolean;
  /** Whether mains is on (D3-PWR-040). */
  readonly mains: boolean;
  /** The instructor set the mains condition. */
  readonly mainsConditionSet: boolean;
  /** Whether the pads cable is plugged in (D3-SET-042). */
  readonly therapyCable: boolean;
  /** The instructor set the therapy cable condition. */
  readonly therapyCableConditionSet: boolean;
  /** What the trainee changed; reset by the switch-on that takes the profile (D3-PWR-091). */
  readonly traineeSettings: TraineeSettings;
  /** The session time of the switch-on turn or restart; the runtime counts from it (D3-PWR-090). */
  readonly missionStartedAt: number;
  /**
   * The session time at which each row on the screen was created (D3-SCR-020, D3-SCR-118). A
   * switch-on turn or restart gives the rows of the mode the time of the turn. Every other entry into
   * a mode (a mode change, a turn during the start-up, a turn back to a mode during the switch-off
   * countdown) keeps the origin of each row the new mode also shows, so its write position keeps
   * running, and gives the rows it adds the time of that turn. A row the mode does not show has no
   * entry.
   */
  readonly rowOrigins: RowOrigins;
  /** The session time of the loss of power (`lossAt`, PW14); `undefined` otherwise. */
  readonly lossAt: number | undefined;
  /** The last switch-off was the automatic one of D3-PWR-047 (`depletedOff`). */
  readonly depletedOff: boolean;
  /** The mode the device was switched on into, for the alarm system (D3-PWR-013). */
  readonly switchOnMode: MonitorD3Mode;
  /** The count of the switch-off countdown, 10 to 1 (D3-PWR-020). */
  readonly countdown: number;
  /** The element of the main screen that has the cursor, or `undefined` for none (D3-CTL-053, D3-SCR-062); kept while a panel or dialog hides it (D3-SCR-066). */
  readonly focus: FocusTargetId | undefined;
  /** The main-screen field in edit, or `undefined` (D3-CTL-054). */
  readonly edit: EditState | undefined;
  /** The menu panel that is open, or `undefined`; never together with a dialog (D3-SCR-075). */
  readonly panel: PanelState | undefined;
  /** The dialog that is open (the manual therapy access of D3-PWR-070 to D3-PWR-075), or `undefined`. */
  readonly dialog: DialogState | undefined;
  /** The last marked event (D3-EVT-004); the region `mark` says whether it still shows (D3-EVT-009). */
  readonly mark: EventMarkRecord | undefined;
  /** The latest patient snapshot, kept in every power state so that a switch-on sees the patient (04, "Server interface"). */
  readonly patient: PatientSnapshot | undefined;
  /** The monitoring channels; they run while the main screen shows and start fresh at every switch-on. */
  readonly monitoring: MonitoringState;
  /** The NIBP measurement: it runs while the main screen shows and starts fresh at every switch-on (D3-NBP-017). */
  readonly nibp: NibpState;
  /** The failure the instructor armed for the next NIBP measurement; kept in every power state and across a switch-on (D3-NBP-040). */
  readonly nextNibpFailure: NibpFailureKind | undefined;
  /** The mode the device runs, set by the entry action of the mode state (the access may keep it in Monitor mode, D3-PWR-070). */
  readonly mode: MonitorD3Mode;
  /** `simulation.padImpedanceOhm`: it applies at once, with the next profile (D3-SET-002, D3-SET-460). */
  readonly padImpedanceOhm: number;
  /** The therapy: the shock counter, the charge and Manual Defib mode with sync; fresh at every new mission (D3-PWR-090). */
  readonly therapy: TherapyState;
  /** The CPR metronome; off at every new mission (D3-CPR-009, D3-PWR-090). */
  readonly metronome: MetronomeState;
  /** The alarm state of 05; only `applyAlarmTrigger` changes it, fresh at every new mission (D3-PWR-090). */
  readonly alarmState: AlarmStateSlice;
  /** The alarm instances of 05, the source of each acknowledgement and the wake-up; fresh at every new mission and every switch-off (D3-ALM-010, D3-ALM-211). */
  readonly alarms: AlarmRuntime;
  /** The level of the alarm lamp and the alarm state, each with the time it began (D3-ALM-111, D3-ALM-127); only `settleAlarmSignals` writes it. */
  readonly alarmSignals: AlarmSignalsMemory;
  /** The pacer of the Pacer mode: made at the entry, dropped at the exit; `undefined` in every other state (D3-PAC-002, D3-PAC-007). */
  readonly pacer: PacerState | undefined;
  /** The session time at which the `ledService` flashing began; `undefined` without it (D3-PWR-062, OQ-2402). */
  readonly serviceFlashFrom: number | undefined;
}

/** The clocks of a device. */
export type DeviceClocks = Pick<MachineInput, "clock" | "wallClock">;

/**
 * How far the wall clock is ahead of the session clock now, in whole milliseconds (D3-SET-060).
 *
 * @param clocks - The session clock and the wall clock.
 * @returns The offset.
 */
export function wallOffsetOf(clocks: DeviceClocks): number {
  return Math.round(clocks.wallClock.nowEpochMs() - clocks.clock.now());
}

/**
 * The context of a new device (D3-PWR-002): the profile in force, nothing pending, the knob at
 * `off`, the battery and mains of the profile and no instructor condition.
 *
 * @param input - The input of the machine.
 * @returns The context.
 */
export function createInitialContext(input: MachineInput): MachineContext {
  const { setup } = input;
  return {
    clock: input.clock,
    wallClock: input.wallClock,
    wallOffsetMs: wallOffsetOf(input),
    sendAction: input.sendAction,
    sound: input.sound,
    targets: input.targets ?? DEVICE_TARGETS,
    menus: input.menus ?? DEVICE_MENUS,
    softKeys: input.softKeys ?? DEVICE_SOFT_KEYS,
    profileId: input.setupProfileId,
    profile: setup,
    pending: undefined,
    knob: "off",
    battery: batteryOfSetting(setup.simulation.battery1),
    batteryConditionSet: false,
    mains: setup.simulation.mains,
    mainsConditionSet: false,
    therapyCable: setup.simulation.therapyCable,
    therapyCableConditionSet: false,
    traineeSettings: initialTraineeSettings(setup),
    missionStartedAt: 0,
    rowOrigins: {},
    lossAt: undefined,
    depletedOff: false,
    switchOnMode: "monitor",
    countdown: COUNTDOWN_START,
    focus: undefined,
    edit: undefined,
    panel: undefined,
    dialog: undefined,
    mark: undefined,
    patient: undefined,
    monitoring: IDLE_MONITORING,
    nibp: FRESH_NIBP,
    nextNibpFailure: undefined,
    mode: "monitor",
    padImpedanceOhm: setup.simulation.padImpedanceOhm,
    therapy: FRESH_THERAPY,
    metronome: IDLE_METRONOME,
    alarmState: INITIAL_ALARM_STATE,
    alarms: FRESH_ALARMS,
    alarmSignals: FRESH_ALARM_SIGNALS,
    pacer: undefined,
    serviceFlashFrom: undefined,
  };
}
