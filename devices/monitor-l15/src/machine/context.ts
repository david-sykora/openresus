import type { Clock, Rng, WallClock } from "@openresus/kernel";
import type { PatientSnapshot, SetupProfileId } from "@openresus/protocol";

import { initialMonitoring } from "../monitoring/index.js";
import { selectInUse } from "./battery.js";
import { initialMetronome } from "./metronome-context.js";
import { initialNibp } from "./nibp-context.js";
import { initialPacer } from "./pacer-context.js";
import { recordIdFromEpochMs } from "./record-id.js";
import { initialTherapy } from "./therapy-context.js";
import { INITIAL_TRANSMISSION } from "./transmission-context.js";
import { TWELVE_LEAD_RNG_LABEL } from "./twelve-lead-constants.js";
import { initialTwelveLead } from "./twelve-lead-context.js";

import type { OpenMenu } from "../menus/index.js";
import type { ActiveMessage } from "../messages/index.js";
import type { MonitoringContext } from "../monitoring/index.js";
import type { SetupProfile } from "../setup-profile.js";
import type { DecisionOverride } from "../therapy/index.js";
import type { Wells, WellNumber } from "./battery.js";
import type { MetronomeContext } from "./metronome-context.js";
import type { NibpContext } from "./nibp-context.js";
import type { PacerContext } from "./pacer-context.js";
import type { TherapyContext } from "./therapy-context.js";
import type { TransmissionContext } from "./transmission-context.js";
import type { TwelveLeadContext } from "./twelve-lead-context.js";

/** The mode the device starts in after the boot sequence (L15-PWR-010). */
export type StartMode = "manual" | "aed" | "advisory";

export type { DecisionOverride };

/** An area of the home screen the speed dial can outline (L15-SCR-050). */
export type OutlineArea =
  | "channel1"
  | "channel2"
  | "channel3"
  | "hr"
  | "spo2"
  | "co2"
  | "p1"
  | "p2"
  | "nibp"
  | "time"
  | "battery"
  | "wireless";

/** The label of the fork of the device `Rng` that the NIBP module draws from. */
const NIBP_RNG_LABEL = "nibp";

/** The settings a power on within 30 s restores (L15-PWR-004); a later power on reads them from the setup profile. */
export interface RestorableSettings {
  /** Manual energy in joules. */
  readonly energyJ: number;
  /** What channel 1 shows. */
  readonly channel1: SetupProfile["monitoring"]["channel1Default"];
  /** What channel 2 shows. */
  readonly channel2: SetupProfile["monitoring"]["channel2"];
  /** What channel 3 shows. */
  readonly channel3: SetupProfile["monitoring"]["channel3"];
}

/** Times in milliseconds of the clock when the modules are ready after power on (L15-PWR-008). */
export interface ModuleReadiness {
  /** SpO2 values show from this time; `undefined` while off. */
  readonly spo2AtMs: number | undefined;
  /** NIBP is ready from this time; `undefined` while off. */
  readonly nibpAtMs: number | undefined;
  /** CO2 values show from this time; `undefined` until a CO2 line is attached (OQ-224). */
  readonly co2AtMs: number | undefined;
}

/** The set of active messages and the counter that orders them (L15-MSG-003). */
export interface MessagesState {
  readonly active: readonly ActiveMessage[];
  readonly counter: number;
}

/** The input the machine is created with. */
export interface MachineInput {
  /** Session clock: time for the messages, the drain and the LEDs, and the clock of the actor's timers. */
  readonly clock: Clock;
  /** Wall clock: the time off and the record ID. */
  readonly wallClock: WallClock;
  /** Seeded random source of the device; the NIBP module draws the duration of a measurement from a fork of it and the 12-lead the ids of its records (AQ15). */
  readonly rng: Rng;
  /** Id of the setup profile in force. */
  readonly setupProfileId: SetupProfileId;
  /** The setup profile in force. */
  readonly setup: SetupProfile;
  /** Battery drain in percent per minute (L15-PWR-024); 0 or absent for none. */
  readonly drainPercentPerMinute?: number;
}

/** The extended state of the machine. */
export interface MachineContext {
  readonly clock: Clock;
  readonly wallClock: WallClock;
  /** Id of the setup profile in force. */
  readonly setupProfileId: SetupProfileId;
  /** The setup profile in force; a pending profile replaces it at a power-on after 30 s (L15-SET-001). */
  readonly setup: SetupProfile;
  /**
   * Id of the profile waiting for the next power-on that takes it into force.
   * `undefined` when nothing is waiting.
   */
  readonly pendingSetupProfileId: SetupProfileId | undefined;
  /** The profile chosen last, taken into force at a power-on after 30 s (L15-SET-001, UI43). */
  readonly pendingSetup: SetupProfile;
  /** Alarm volume 0 to 10. An immediate field while the device is on (L15-SET-001). */
  readonly alarmVolume: number;
  /** Language of the texts. It changes when a pending profile is taken into force (L15-SET-001). */
  readonly language: SetupProfile["general"]["language"];
  readonly drainPercentPerMinute: number;
  /** The last snapshot of the simulated patient. */
  readonly patient: PatientSnapshot | undefined;
  /** Wall clock time in milliseconds when the device went off; `undefined` before the first off. */
  readonly offSince: number | undefined;
  /** Clock time in milliseconds of the last power on; `undefined` while off (elapsed time, L15-SCR-011). */
  readonly poweredOnAtMs: number | undefined;
  /** The key LEDs are lit for the first 1.1 s of the boot sequence. */
  readonly lampTest: boolean;
  /** The last self-test failed: the service LED is lit (L15-PWR-007). */
  readonly selfTestFailed: boolean;
  /** The mode of the device; `undefined` until the boot sequence is over. */
  readonly mode: StartMode | undefined;
  readonly settings: RestorableSettings;
  readonly shockCount: number;
  /** A shock was delivered since the last analysis (`afterShock`, L15-AED-031); set by the Manual mode too (TH090). */
  readonly afterShock: boolean;
  /** The level index `L` of the AED energy protocol; it resets with the shock counter (L15-AED-031, L15-AED-033). */
  readonly aedLevel: number;
  /** Record ID `MMDDYYhhmmss` of the patient record; empty before the first power on. */
  readonly recordId: string;
  readonly modules: ModuleReadiness;
  readonly wells: Wells;
  readonly auxConnected: boolean;
  /** The battery in use; chosen when a well is set and when it must be replaced (PW01, PW04). */
  readonly inUse: WellNumber | undefined;
  /** Clock time in milliseconds of the last battery drain. */
  readonly lastDrainAtMs: number;
  /** Clock time in milliseconds when charging began; `undefined` when no battery charges. */
  readonly chargingSinceMs: number | undefined;
  /** The well named by the low-battery message shown; `undefined` when none is shown. */
  readonly announcedWell: WellNumber | undefined;
  /** What the charging failure message names (`1`, `2` or `both`); `undefined` when none is shown. */
  readonly announcedFailure: string | undefined;
  readonly messages: MessagesState;
  /**
   * The therapy cable is connected and not faulty (guard `cableOk`); the instructor changes it
   * with `server.cableOk` and `server.cableFault`. The Manual therapy states use it.
   */
  readonly cableOk: boolean;
  /**
   * The override of the next shock advisory decision (`server.forceDecision`); `auto` when none is
   * pending. The AED analysis uses it.
   */
  readonly decisionOverride: DecisionOverride;
  /** What the Manual therapy states remember. */
  readonly therapy: TherapyContext;
  /** What the metronome region remembers. */
  readonly metronome: MetronomeContext;
  /** What the pacer region remembers. */
  readonly pacer: PacerContext;
  /** What the nibp region remembers. */
  readonly nibp: NibpContext;
  /** What the acquisition region remembers. */
  readonly twelveLead: TwelveLeadContext;
  /** What the transmission region remembers. */
  readonly transmission: TransmissionContext;
  /** The outlined area of the home screen. */
  readonly outline: OutlineArea | undefined;
  /** The open menu. */
  readonly menu: OpenMenu | undefined;
  /** What the ecg, spo2 and co2 regions remember. */
  readonly monitoring: MonitoringContext;
}

/**
 * Reads the settings that a power on restores from a profile.
 *
 * @param profile - A setup profile.
 * @returns The settings it starts with.
 */
export function settingsFromProfile(profile: SetupProfile): RestorableSettings {
  return {
    energyJ: profile.manual.padsDefaultEnergyJ,
    channel1: profile.monitoring.channel1Default,
    channel2: profile.monitoring.channel2,
    channel3: profile.monitoring.channel3,
  };
}

/**
 * Makes the context of a device that is off.
 *
 * @param input - The input of the machine.
 * @returns The first context.
 */
export function createInitialContext(input: MachineInput): MachineContext {
  const { setup } = input;
  const settings = settingsFromProfile(setup);
  const wells: Wells = { well1: setup.simulation.battery1, well2: setup.simulation.battery2 };
  return {
    clock: input.clock,
    wallClock: input.wallClock,
    setupProfileId: input.setupProfileId,
    setup,
    pendingSetupProfileId: undefined,
    pendingSetup: setup,
    alarmVolume: setup.alarms.alarmVolume,
    language: setup.general.language,
    drainPercentPerMinute: input.drainPercentPerMinute ?? 0,
    patient: undefined,
    offSince: undefined,
    poweredOnAtMs: undefined,
    lampTest: false,
    selfTestFailed: false,
    mode: undefined,
    settings,
    shockCount: 0,
    afterShock: false,
    aedLevel: 0,
    recordId: "",
    modules: { spo2AtMs: undefined, nibpAtMs: undefined, co2AtMs: undefined },
    wells,
    auxConnected: setup.simulation.auxiliaryPower,
    inUse: selectInUse(wells),
    lastDrainAtMs: 0,
    chargingSinceMs: undefined,
    announcedWell: undefined,
    announcedFailure: undefined,
    messages: { active: [], counter: 0 },
    cableOk: true,
    decisionOverride: "auto",
    therapy: initialTherapy(),
    metronome: initialMetronome(),
    pacer: initialPacer(setup),
    nibp: initialNibp(setup, input.rng.fork(NIBP_RNG_LABEL), undefined),
    twelveLead: initialTwelveLead(input.rng.fork(TWELVE_LEAD_RNG_LABEL)),
    transmission: INITIAL_TRANSMISSION,
    outline: undefined,
    menu: undefined,
    monitoring: initialMonitoring(
      settings.channel1,
      setup.monitoring.spo2Tone,
      setup.simulation.qrsVolumeAtPowerOn,
      0,
    ),
  };
}

/**
 * Makes the record ID of a power on now (L15-PWR-005).
 *
 * @param wallClock - The wall clock.
 * @returns `MMDDYYhhmmss`.
 */
export function newRecordId(wallClock: WallClock): string {
  return recordIdFromEpochMs(wallClock.nowEpochMs());
}
