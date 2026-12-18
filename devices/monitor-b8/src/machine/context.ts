import type { Clock, Rng } from "@openresus/device-sdk";
import type {
  MonitorB8SetupProfile,
  NibpFailureKind,
  PatientSnapshot,
  SetupProfileId,
} from "@openresus/protocol";

import { IDLE_ALARMS } from "../alarm/alarm-model.js";
import { monitorB8Menus } from "../menus/catalogue.js";
import { EMPTY_MESSAGES } from "../messages/message-model.js";
import { IDLE_MONITORING } from "../monitoring/monitoring-state.js";
import { FRESH_NIBP } from "../nibp/nibp-model.js";
import { L12_RNG_LABEL } from "../twelve-lead/twelve-lead-constants.js";
import { INITIAL_TWELVE_LEAD } from "../twelve-lead/twelve-lead-state.js";
import { screenTargets } from "./screen-targets.js";

import type { AlarmsState } from "../alarm/alarm-model.js";
import type { LimitSnapshot } from "../alarm/limit-restore.js";
import type { FocusTargetId, TargetSource } from "../input/focus-target.js";
import type { LocalTimeOf } from "../local-time.js";
import type { MenuLookup } from "../menus/menu-definition.js";
import type { PanelState } from "../menus/panel-state.js";
import type { MessageState } from "../messages/message-model.js";
import type { MonitoringState } from "../monitoring/monitoring-state.js";
import type { NibpState } from "../nibp/nibp-model.js";
import type { TwelveLeadModel } from "../twelve-lead/twelve-lead-state.js";
import type { TargetView } from "./target-view.js";

/** A profile that waits for the next switch-on (B8-SET-001). */
export interface PendingProfile {
  readonly profileId: SetupProfileId;
  readonly profile: MonitorB8SetupProfile;
}

/** What the machine needs from outside when it starts. */
export interface MachineInput {
  /** The injected session clock; all timers run on it (TS-40). */
  readonly clock: Clock;
  /** The local time of day of a time of the session clock (B8-SCR-023). */
  readonly localTime: LocalTimeOf;
  /** The injected random source; the 12-lead record ids come from a fork of it (TL-01). */
  readonly rng: Rng;
  /** The id of the profile the device starts with. */
  readonly setupProfileId: SetupProfileId;
  /** The profile the device starts with. */
  readonly setup: MonitorB8SetupProfile;
  /** Builds the focus targets; the main screen and the open panel when omitted (B8-SCR-088), tests inject their own. */
  readonly targets?: TargetSource<TargetView>;
  /** The menus of the device; tests inject their own to try the panel engine (B8-SCR-052 to B8-SCR-078). */
  readonly menus?: MenuLookup;
}

/** The data of the machine (03-power-and-setup, "Transitions"). */
export interface MachineContext {
  readonly clock: Clock;
  /** The local time of day of a time of the session clock (B8-SCR-023). */
  readonly localTime: LocalTimeOf;
  /** The source of the 12-lead record ids: a fork of the injected random source (TL-01, B8-L12-016). */
  readonly reportIds: Rng;
  readonly targets: TargetSource<TargetView>;
  readonly menus: MenuLookup;
  /** The id of the profile in force. */
  readonly profileId: SetupProfileId;
  /** The profile in force, without the changes of the trainee (B8-SET-001). */
  readonly profile: MonitorB8SetupProfile;
  /** The settings in force: the profile plus the changes of the trainee (B8-PWR-050). */
  readonly settings: MonitorB8SetupProfile;
  /** The profile that waits for the next switch-on (B8-SET-001). */
  readonly pending: PendingProfile | undefined;
  /** Whether mains is present (B8-PWR-040). */
  readonly mains: boolean;
  /** The instructor set the mains condition: it wins over the profile (B8-PWR-040). */
  readonly mainsConditionSet: boolean;
  /** The clock time of the switch-on press or restart; the progress bar of the welcome screen starts from it (B8-PWR-012). */
  readonly startedAt: number;
  /** The clock time of the mains loss while switched on (PW11); `undefined` otherwise. */
  readonly lossAt: number | undefined;
  /** The focused target; `undefined` at every switch-on (B8-PWR-006). */
  readonly focus: FocusTargetId | undefined;
  /** The target that took the touch press that is down (B8-CTL-022). */
  readonly pressed: FocusTargetId | undefined;
  readonly messages: MessageState;
  /** The clock time at which the sweeps of the waveform fields start at the left edge of their area (B8-SCR-033). */
  readonly wavesStartedAt: number;
  /** A menu panel is open and the waveform area is narrower (B8-SCR-033); set together with `wavesStartedAt` and `panel`. */
  readonly panelOpen: boolean;
  /** The open menu panel; `undefined` on the main screen (B8-SCR-092). */
  readonly panel: PanelState | undefined;
  /** The latest patient snapshot of the server; `undefined` before the first one. */
  readonly patient: PatientSnapshot | undefined;
  /** What the monitoring channels remember; idle until the normal screen appears (04). */
  readonly monitoring: MonitoringState;
  /** The NIBP measurement; it starts fresh at every switch-on (B8-NBP-045, B8-PWR-006). */
  readonly nibp: NibpState;
  /** The alarms and their arming; they start fresh at every switch-on and are gone in standby (B8-ALM-005, B8-ALM-202). */
  readonly alarms: AlarmsState;
  /**
   * `Apnea (CO2)` is switched on (B8-ALM-184). The setup profile has no field for it, so it is kept
   * beside the settings in force: on at every switch-on that takes the profile, kept by the
   * retention of B8-PWR-045 and set on by `Default Limits` (OQ-1477).
   */
  readonly apneaAlarmOn: boolean;
  /**
   * The limits from before the last `Auto Limits` or `Default Limits` of this opening of the
   * `Alarms Setup` panel, for `Undo Settings` (B8-ALM-194); `undefined` until one was used, after
   * `Undo Settings`, and once the panel is closed or replaced.
   */
  readonly limitUndo: LimitSnapshot | undefined;
  /**
   * The failure the instructor armed for the next measurement that reaches its result. It lives in
   * the root context: it is handled in every power state and a switch-on does not clear it, because
   * it is an instructor condition and not a device setting (B8-NBP-060).
   */
  readonly nextNibpFailure: NibpFailureKind | undefined;
  /**
   * The 12-lead workflow: the view while it is open, the confirmed sex and age and the records the
   * device made. The view starts fresh at every switch-on; the confirmed values are cleared by the
   * switch-on that takes the profile and kept by the retention rule (B8-PWR-006, B8-PWR-045,
   * OQ-1493); the records stay for the life of the device (B8-L12-031).
   */
  readonly twelveLead: TwelveLeadModel;
}

/**
 * The context of a new device (B8-PWR-002): the profile in force, nothing pending, nothing
 * focused, no message.
 *
 * @param input - The input of the machine.
 * @returns The context.
 */
export function createInitialContext(input: MachineInput): MachineContext {
  return {
    clock: input.clock,
    localTime: input.localTime,
    reportIds: input.rng.fork(L12_RNG_LABEL),
    targets: input.targets ?? screenTargets,
    menus: input.menus ?? monitorB8Menus,
    profileId: input.setupProfileId,
    profile: input.setup,
    settings: input.setup,
    pending: undefined,
    mains: input.setup.simulation.mains,
    mainsConditionSet: false,
    startedAt: 0,
    lossAt: undefined,
    focus: undefined,
    pressed: undefined,
    messages: EMPTY_MESSAGES,
    wavesStartedAt: 0,
    panelOpen: false,
    panel: undefined,
    patient: undefined,
    monitoring: IDLE_MONITORING,
    nibp: FRESH_NIBP,
    alarms: IDLE_ALARMS,
    apneaAlarmOn: true,
    limitUndo: undefined,
    nextNibpFailure: undefined,
    twelveLead: INITIAL_TWELVE_LEAD,
  };
}

/** The values that start fresh at every switch-on (B8-PWR-006): nothing focused, no panel, no message, no NIBP result and no NIBP cycle, no alarm. */
export const FRESH_VALUES = {
  focus: undefined,
  pressed: undefined,
  messages: EMPTY_MESSAGES,
  panel: undefined,
  panelOpen: false,
  monitoring: IDLE_MONITORING,
  nibp: FRESH_NIBP,
  alarms: IDLE_ALARMS,
  limitUndo: undefined,
} as const satisfies Partial<MachineContext>;
