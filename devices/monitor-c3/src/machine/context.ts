import type { DecisionOverride } from "@openresus/device-sdk/shock-advisory";
import type { Clock, Rng, WallClock } from "@openresus/kernel";
import type {
  MonitorC3Mode,
  MonitorC3SetupProfile,
  NibpFailureKind,
  PatientSnapshot,
  SetupProfileId,
} from "@openresus/protocol";

import { ECG12_RNG_LABEL, FRESH_ECG12, FRESH_ECG12_SEND } from "../ecg12/index.js";
import { NO_AREA_HOOKS } from "../menus/area-hooks.js";
import { EMPTY_MESSAGES } from "../messages/message-model.js";
import { freshMetronome } from "../metronome/metronome-model.js";
import { freshMonitoring } from "../monitoring/channel-state.js";
import { freshNibp } from "../nibp/nibp-model.js";
import { freshPacer } from "../pacer/pacer-model.js";
import { slotsOfSimulation, remainingMinutes } from "../power/battery-model.js";
import { SILENT_VOICE } from "../sound/voice-queue.js";
import { freshSync } from "../sync/sync-model.js";
import { freshTherapy } from "../therapy/therapy-model.js";

import type { Ecg12SendState, Ecg12State } from "../ecg12/index.js";
import type { AreaHooks } from "../menus/area-hooks.js";
import type { OpenContextMenu } from "../menus/context-menu.js";
import type { FieldId } from "../menus/field-order.js";
import type { OpenListMenu } from "../menus/list-menu.js";
import type { OpenSoftkeyMenu } from "../menus/softkey-menu.js";
import type { MessageState } from "../messages/message-model.js";
import type { MetronomeState } from "../metronome/metronome-model.js";
import type { MonitoringState } from "../monitoring/channel-state.js";
import type { NibpState } from "../nibp/nibp-model.js";
import type { PacerState } from "../pacer/pacer-model.js";
import type { BatterySlots } from "../power/battery-model.js";
import type { StartMode } from "../power/boot-timeline.js";
import type { Volumes } from "../sound/gain.js";
import type { VoiceState } from "../sound/voice-queue.js";
import type { SyncState } from "../sync/sync-model.js";
import type { TherapyState } from "../therapy/therapy-model.js";
import type { HoldKey } from "./keys.js";

/** The form of the power block of the status/alarm line (C3-PWR-042, C3-PWR-056, C3-PWR-057). */
export type PowerBlockForm = "battery" | "mains";

/** A setup profile that waits for the next switch-on (C3-SET-001). */
export interface PendingProfile {
  readonly profileId: SetupProfileId;
  readonly profile: MonitorC3SetupProfile;
}

/** Which of the two times the time block of the status/alarm line shows (UI34, C3-SCR-009). */
export type StatusPhase = "timeOfDay" | "missionTime";

/** The menus, the highlight and the held keys of the region `ui`. */
export interface UiContext {
  /** The highlighted field (C3-SCR-047). */
  readonly highlight: FieldId | undefined;
  /** The open parameter or curve context menu. */
  readonly menu: OpenContextMenu | undefined;
  /** The highlighted item and entry of the main menu and its submenu. */
  readonly list: OpenListMenu | undefined;
  /** The open softkey context menu. */
  readonly softkeyMenu: OpenSoftkeyMenu | undefined;
  readonly statusPhase: StatusPhase;
  /** The keys with a held action that are down and whose hold timer has not fired (`shortPress`). */
  readonly holdPending: readonly HoldKey[];
}

/** The sound region's data (13-statechart, "sound"). */
export interface SoundContext {
  readonly voice: VoiceState;
  readonly volumes: Volumes;
}

/** What the machine needs from outside when it starts. */
export interface MachineInput {
  /** The injected session clock; all timers run on it (TS-40). */
  readonly clock: Clock;
  /** The injected wall clock; the time of day is read from it and no timer runs on it (C3-PWR-072, OQ-513). */
  readonly wallClock: WallClock;
  /** The seeded random source of the device; the ids of the 12-lead records come from a fork of it (C3-L12-032). */
  readonly rng: Rng;
  readonly setupProfileId: SetupProfileId;
  readonly setup: MonitorC3SetupProfile;
  /** What the areas contribute to the menu engine; nothing when omitted. */
  readonly hooks?: AreaHooks;
}

/** Everything the machine remembers. The root part survives a switch-off, the mission part does not (C3-PWR-004). */
export interface MachineContext {
  readonly clock: Clock;
  readonly wallClock: WallClock;
  /**
   * The random source of the ids of the 12-lead records, a fork of the device `Rng`. It is kept
   * across a switch-off, so the ids of the records, which outlive it, never repeat (C3-L12-032, TL-02).
   */
  readonly ecg12Ids: Rng;
  readonly hooks: AreaHooks;

  /** The setup profile in force and its id. */
  readonly setup: MonitorC3SetupProfile;
  readonly setupProfileId: SetupProfileId;
  /** The profile that takes effect at the next switch-on (C3-SET-001, OQ-563). */
  readonly pending: PendingProfile | undefined;
  /**
   * The failure the instructor armed for the next completed NIBP measurement; it stays armed
   * across a switch-off and a switch-on, also while the device is off (C3-NBP-029, NB28).
   */
  readonly nibpNextFailure: NibpFailureKind | undefined;
  /**
   * The pads are plugged into the device (instructor condition "therapy cable", MD-11); connected
   * until the instructor says otherwise, and kept across a switch-off like the armed NIBP failure
   * (13-statechart, `cableConnected`; OQ-769).
   */
  readonly therapyCableConnected: boolean;
  /**
   * What the instructor lets the next shock advisory analysis decide (`server.forceDecision`,
   * C3-AED-085); `auto` when nothing is pending. The device clears it when it sends
   * `analysisDecided`; it stays across a switch-off like the armed NIBP failure.
   */
  readonly decisionOverride: DecisionOverride;
  readonly slots: BatterySlots;
  readonly mains: boolean;
  readonly powerBlockForm: PowerBlockForm;
  /** The remaining running time shown on battery operation, recalculated by PW30 and PW31. */
  readonly remainingMinutes: number;

  /** The mode the switch-on key chose (C3-PWR-020). */
  readonly startMode: StartMode;
  /**
   * The mode of the region `mode`, mirrored here so that the actions and guards of the other
   * regions can read it (the guard `monitoringMode`, the highlight order). Only the region `mode`
   * assigns it.
   */
  readonly mode: MonitorC3Mode;
  /**
   * The latest patient snapshot of the server, also while the device is off (13-statechart,
   * `patient.updated`); `undefined` before the first one. Assigned by the root and by the region
   * `ecg` when it takes the event.
   */
  readonly patient: PatientSnapshot | undefined;
  /** The clock time of the switch-on press, from which the mission time counts (C3-PWR-073). */
  readonly missionStartAt: number;
  /** The access code was entered in this mission (C3-PWR-085). */
  readonly unlocked: boolean;
  /** The operating status LED during the start-up pattern (C3-PWR-010). */
  readonly operatingLedLit: boolean;
  /** The jog-dial light during the start-up (C3-PWR-063). */
  readonly jogLightLit: boolean;
  /** The digits entered in the access-code prompt (PW44). */
  readonly codeDigits: string;
  /** The page of digit softkeys: 1 shows `0` to `4`, 2 shows `5` to `9` (C3-PWR-084). */
  readonly codePage: 1 | 2;
  /** The count of the power-down countdown, 10 to 1 (C3-PWR-048). */
  readonly powerDownCount: number;
  readonly messages: MessageState;
  readonly ui: UiContext;
  readonly sound: SoundContext;
  /** The ECG, SpO2 and CO2 channels and their display settings (04, regions `ecg`, `spo2`, `co2`). */
  readonly monitoring: MonitoringState;
  /** The NIBP user interface, measurement and interval (04, region `nibp`). */
  readonly nibp: NibpState;
  /** The manual mode, the CPR timer, the mode clock and the shock counter (07, region `therapy`). */
  readonly therapy: TherapyState;
  /** The stored sync mode and the latest QRS (08, region `sync`). */
  readonly sync: SyncState;
  /** The CPR metronome: its state, mode and compression of the cycle (07, region `metronome`). */
  readonly metronome: MetronomeState;
  /** The pacer: its values, therapy state, panel and prompts (09, region `pacer`). */
  readonly pacer: PacerState;
  /** The diagnostic ECG: preview, patient dialog, analysis and measured state (10, region `ecg12`). */
  readonly ecg12: Ecg12State;
  /** The simulated transmission of a 12-lead ECG: phase, destination and the flash of its symbol (10, region `ecg12Send`). */
  readonly ecg12Send: Ecg12SendState;
}

const FRESH_UI: UiContext = {
  highlight: undefined,
  menu: undefined,
  list: undefined,
  softkeyMenu: undefined,
  statusPhase: "timeOfDay",
  holdPending: [],
};

/**
 * The volumes a mission starts with: the compression and ventilation tone volumes of the setup and
 * the QRS/PT tone at the step of `simulation.qrsToneAtSwitchOn` (`off` on the device; C3-SND-006,
 * C3-SND-015, C3-SET-159).
 *
 * @param setup - The setup profile in force.
 * @returns The volumes.
 */
export function volumesOf(setup: MonitorC3SetupProfile): Volumes {
  const step = setup.simulation.qrsToneAtSwitchOn;
  return {
    compression: setup.metronome.compressionToneVolume,
    ventilation: setup.metronome.ventilationToneVolume,
    qrs: step === "off" ? "off" : Number(step),
  };
}

/** The part of the context that a mission starts fresh. */
export type FreshMission = Pick<
  MachineContext,
  | "unlocked"
  | "operatingLedLit"
  | "jogLightLit"
  | "codeDigits"
  | "codePage"
  | "powerDownCount"
  | "messages"
  | "ui"
  | "sound"
  | "monitoring"
  | "nibp"
  | "therapy"
  | "sync"
  | "metronome"
  | "pacer"
  | "ecg12"
  | "ecg12Send"
>;

/**
 * The part of the context that every switch-on starts fresh (C3-PWR-008, MD-10): no message, no
 * menu, no held key, no unlock, no queued voice prompt, the volumes of the setup. The root part
 * (profile, batteries, mains) is not here.
 *
 * @param setup - The setup profile in force.
 * @returns The fresh mission part of the context.
 */
export function freshMissionContext(setup: MonitorC3SetupProfile): FreshMission {
  return {
    unlocked: false,
    operatingLedLit: false,
    jogLightLit: false,
    codeDigits: "",
    codePage: 1,
    powerDownCount: 0,
    messages: EMPTY_MESSAGES,
    ui: FRESH_UI,
    sound: { voice: SILENT_VOICE, volumes: volumesOf(setup) },
    monitoring: freshMonitoring(setup),
    nibp: freshNibp(setup),
    therapy: freshTherapy(),
    sync: freshSync(),
    metronome: freshMetronome(),
    pacer: freshPacer(),
    ecg12: FRESH_ECG12,
    ecg12Send: FRESH_ECG12_SEND,
  };
}

/**
 * The context of a device that was just created: switched off, the batteries and mains of the
 * simulation group of the profile (C3-PWR-064, C3-SET-002).
 *
 * @param input - What the host gives the machine.
 * @returns The initial context.
 */
export function createInitialContext(input: MachineInput): MachineContext {
  const slots = slotsOfSimulation(input.setup.simulation);
  return {
    clock: input.clock,
    wallClock: input.wallClock,
    ecg12Ids: input.rng.fork(ECG12_RNG_LABEL),
    hooks: input.hooks ?? NO_AREA_HOOKS,
    setup: input.setup,
    setupProfileId: input.setupProfileId,
    pending: undefined,
    nibpNextFailure: undefined,
    therapyCableConnected: true,
    decisionOverride: "auto",
    slots,
    mains: input.setup.simulation.mains,
    powerBlockForm: input.setup.simulation.mains ? "mains" : "battery",
    remainingMinutes: remainingMinutes(slots),
    startMode: "monitoring",
    mode: "monitoring",
    patient: undefined,
    missionStartAt: 0,
    ...freshMissionContext(input.setup),
  };
}
