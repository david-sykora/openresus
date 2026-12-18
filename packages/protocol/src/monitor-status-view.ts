import { z } from "zod";

import type { SetupProfileId } from "./catalogue-ids.js";
import type { PacerPauseKind } from "./device-action.js";
import type {
  DEVICE_STATUS_SCHEMAS,
  DeviceStatusEnvelope,
  MonitorL15Battery,
  MonitorL15Mode,
  MonitorL15Status,
} from "./device-status.js";
import type { MonitorB8Status } from "./devices/monitor-b8/device-status.js";
import type { MonitorC3Status } from "./devices/monitor-c3/device-status.js";
import type { MonitorD3Status } from "./devices/monitor-d3/device-status.js";
import type { MonitorG1Status } from "./devices/monitor-g1/device-status.js";
import type { DeviceId } from "./identifiers.js";

/**
 * What a monitor is doing with the patient, the same word for every model: `monitoring`
 * (observing only), `aed` (automated analysis and prompts), `manual` (manual defibrillation),
 * `pacer` (pacing is the active therapy) or `other` (a screen without therapy, for example
 * the archives).
 */
export type TherapyMode = "monitoring" | "aed" | "manual" | "pacer" | "other";

/** The mode a monitor reports: the model's own word and the model-neutral {@link TherapyMode}. */
export interface MonitorModeView {
  /** The mode string of the model's status (for example `advisory`); the label is the model's. */
  readonly name: string;
  /** The same mode as a model-neutral word. */
  readonly therapyMode: TherapyMode;
}

/** Highest battery charge in percent (%). */
const MAX_BATTERY_CHARGE_PERCENT = 100;

/**
 * What one battery slot holds: a battery with a charge level in percent (`charged`, 0 to 100), a
 * battery the device does not recognise (`unrecognised`), a faulty battery (`faulty`) or nothing
 * (`absent`). The same shape as `MonitorL15BatterySchema`; the setup form validates the battery
 * fields of a profile with it.
 */
export const BatteryLevelViewSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("charged"),
    /** Charge in percent (%), 0 to 100. */
    chargePercent: z.number().min(0).max(MAX_BATTERY_CHARGE_PERCENT),
  }),
  z.strictObject({ kind: z.literal("unrecognised") }),
  z.strictObject({ kind: z.literal("faulty") }),
  z.strictObject({ kind: z.literal("absent") }),
]);

/** What one battery slot holds. */
export type BatteryLevelView = z.infer<typeof BatteryLevelViewSchema>;

/** One battery slot of a monitor, in the model's slot order. */
export interface MonitorBatterySlotView {
  /** Key of the slot, for example `well1`. The key is the model's. */
  readonly slot: string;
  /** What the slot holds. */
  readonly level: BatteryLevelView;
}

/** Synchronisation as the status view reports it. */
export interface MonitorSyncView {
  /** Whether synchronisation is on. */
  readonly on: boolean;
  /** The model's synchronisation mode, for a model that has more than one. */
  readonly mode?: string;
}

/** The pacer as the status view reports it. */
export interface MonitorPacerView {
  /** Whether the pacer is on. */
  readonly on: boolean;
  /** Set pacing rate in pulses per minute (ppm). */
  readonly rateBpm: number;
  /** Set pacing current in milliamperes (mA). */
  readonly currentMa: number;
  /** `true` when pulses are inhibited on sensed beats, `false` when it paces at the set rate. */
  readonly demand: boolean;
  /** Whether the model is in overdrive pacing, for a model that has it. */
  readonly overdrive?: boolean;
  /** Whether the pacer is paused. */
  readonly paused: boolean;
  /** What a pause does, for a model that tells. */
  readonly pauseKind?: PacerPauseKind;
}

/** NIBP as the status view reports it. */
export interface MonitorNibpView {
  /** Whether a measurement is running. */
  readonly measuring: boolean;
  /** Interval between automatic measurements in minutes; `null` is off. */
  readonly intervalMin: number | null;
}

/**
 * The status of a monitor of any model, in model-neutral fields. Fields the model does not
 * have, or does not report while it is off, are absent.
 */
export interface MonitorStatusView {
  /** Whether the device is on. */
  readonly powered: boolean;
  /** Id of the setup profile that is active. */
  readonly setupProfileId: SetupProfileId;
  /** Id of a profile waiting for the next power-on. */
  readonly pendingSetupProfileId?: SetupProfileId;
  /** The operating mode. */
  readonly mode?: MonitorModeView;
  /** Selected energy in joules. */
  readonly selectedEnergyJ?: number;
  /** Shocks delivered in the current patient record. */
  readonly shockCount?: number;
  /** Synchronisation. */
  readonly sync?: MonitorSyncView;
  /** The pacer. */
  readonly pacer?: MonitorPacerView;
  /** NIBP. */
  readonly nibp?: MonitorNibpView;
  /** The battery slots, in the model's slot order. */
  readonly batteries?: readonly MonitorBatterySlotView[];
  /** Whether mains power is connected, for a model that reports it at all times. */
  readonly mains?: boolean;
}

/** The status of one device model, as its entry of {@link DEVICE_STATUS_SCHEMAS} infers it. */
type StatusOf<TDeviceId extends DeviceId> = z.infer<(typeof DEVICE_STATUS_SCHEMAS)[TDeviceId]>;

/** Maps the wire status of one model to the {@link MonitorStatusView}. */
export type MonitorStatusViewMapper<TDeviceId extends DeviceId> = (
  status: StatusOf<TDeviceId>,
) => MonitorStatusView;

/** The mappers of every device model: a `DeviceId` without an entry does not compile. */
export type MonitorStatusViewRegistry = {
  readonly [TDeviceId in DeviceId]: MonitorStatusViewMapper<TDeviceId>;
};

function therapyModeOfL15(mode: MonitorL15Mode): TherapyMode {
  switch (mode) {
    case "manual":
      return "manual";
    case "aed":
    case "advisory":
      return "aed";
    case "archives":
      return "other";
    default: {
      const unexpected: never = mode;
      return unexpected;
    }
  }
}

function batterySlotViews(
  well1: MonitorL15Battery,
  well2: MonitorL15Battery,
): readonly MonitorBatterySlotView[] {
  return [
    { slot: "well1", level: well1 },
    { slot: "well2", level: well2 },
  ];
}

/**
 * The view of a MonitorL15 status: every field one to one. `syncOn` becomes `sync.on`, the pacer
 * `mode` becomes `demand`, and the modes map as `manual` to `manual`, `aed` and `advisory` to
 * `aed`, `archives` to `other`.
 */
function monitorL15StatusView(status: MonitorL15Status): MonitorStatusView {
  const { mode, pacer, nibp, batteries } = status;
  return {
    powered: status.powered,
    setupProfileId: status.setupProfileId,
    ...(status.pendingSetupProfileId === undefined
      ? {}
      : { pendingSetupProfileId: status.pendingSetupProfileId }),
    ...(mode === undefined ? {} : { mode: { name: mode, therapyMode: therapyModeOfL15(mode) } }),
    ...(status.selectedEnergyJ === undefined ? {} : { selectedEnergyJ: status.selectedEnergyJ }),
    ...(status.shockCount === undefined ? {} : { shockCount: status.shockCount }),
    ...(status.syncOn === undefined ? {} : { sync: { on: status.syncOn } }),
    ...(pacer === undefined
      ? {}
      : {
          pacer: {
            on: pacer.on,
            rateBpm: pacer.rateBpm,
            currentMa: pacer.currentMa,
            demand: pacer.mode === "demand",
            paused: pacer.paused,
          },
        }),
    ...(nibp === undefined
      ? {}
      : { nibp: { measuring: nibp.measuring, intervalMin: nibp.intervalMin } }),
    ...(batteries === undefined
      ? {}
      : { batteries: batterySlotViews(batteries.well1, batteries.well2) }),
  };
}

/** The view of what a MonitorC3 battery slot holds: a charge in percent, or nothing. */
function c3BatteryLevelView(level: number | "absent"): BatteryLevelView {
  return level === "absent" ? { kind: "absent" } : { kind: "charged", chargePercent: level };
}

function c3SyncView(sync: NonNullable<MonitorC3Status["sync"]>): MonitorSyncView {
  return sync === "async" ? { on: false } : { on: true, mode: sync };
}

/**
 * The view of a MonitorC3 status. The mode words are already the model-neutral ones; `sync`
 * becomes `sync.on` with the mode while on, the pacer `mode` becomes `demand` (OVERDRIVE is a
 * demand mode with `overdrive`), and slots 1 to 3 become the battery slots `slot1` to `slot3`.
 */
function monitorC3StatusView(status: MonitorC3Status): MonitorStatusView {
  const { mode, pacer, nibp, sync, batteries } = status;
  return {
    powered: status.powered,
    setupProfileId: status.setupProfileId,
    ...(status.pendingSetupProfileId === undefined
      ? {}
      : { pendingSetupProfileId: status.pendingSetupProfileId }),
    ...(mode === undefined ? {} : { mode: { name: mode, therapyMode: mode } }),
    ...(status.selectedEnergyJ === undefined ? {} : { selectedEnergyJ: status.selectedEnergyJ }),
    ...(status.shockCount === undefined ? {} : { shockCount: status.shockCount }),
    ...(sync === undefined ? {} : { sync: c3SyncView(sync) }),
    ...(pacer === undefined
      ? {}
      : {
          pacer: {
            on: pacer.on,
            rateBpm: pacer.rateBpm,
            currentMa: pacer.currentMa,
            demand: pacer.mode === "demand",
            overdrive: pacer.overdrive,
            paused: pacer.paused,
            ...(pacer.pauseKind === undefined ? {} : { pauseKind: pacer.pauseKind }),
          },
        }),
    ...(nibp === undefined
      ? {}
      : { nibp: { measuring: nibp.measuring, intervalMin: nibp.intervalMin } }),
    batteries: [
      { slot: "slot1", level: c3BatteryLevelView(batteries.slot1) },
      { slot: "slot2", level: c3BatteryLevelView(batteries.slot2) },
      { slot: "slot3", level: c3BatteryLevelView(batteries.slot3) },
    ],
    mains: status.mains,
  };
}

/**
 * The view of a MonitorB8 status (B8-PWR-047). The wire status has no mode: a powered monitor
 * reports `monitoring` in its own and the model-neutral word. There are no batteries, no
 * therapy fields and `mains` at all times.
 */
function monitorB8StatusView(status: MonitorB8Status): MonitorStatusView {
  const { nibp } = status;
  return {
    powered: status.powered,
    setupProfileId: status.setupProfileId,
    ...(status.pendingSetupProfileId === undefined
      ? {}
      : { pendingSetupProfileId: status.pendingSetupProfileId }),
    ...(status.powered ? { mode: { name: "monitoring", therapyMode: "monitoring" as const } } : {}),
    ...(nibp === undefined
      ? {}
      : { nibp: { measuring: nibp.measuring, intervalMin: nibp.intervalMin } }),
    mains: status.mains,
  };
}

/** The view of what a MonitorD3 battery slot holds: a charge in percent, or nothing. */
function d3BatteryLevelView(level: number | "absent"): BatteryLevelView {
  return level === "absent" ? { kind: "absent" } : { kind: "charged", chargePercent: level };
}

/** The model-neutral word of a MonitorD3 knob position (D3 MD-4). */
function therapyModeOfD3(mode: NonNullable<MonitorD3Status["mode"]>): TherapyMode {
  switch (mode) {
    case "monitor":
      return "monitoring";
    case "manual":
    case "pacer":
    case "aed":
      return mode;
    default: {
      const unexpected: never = mode;
      return unexpected;
    }
  }
}

/**
 * The view of a MonitorD3 status (D3-PWR-094). The knob positions map as `monitor` to
 * `monitoring` and the other three to the same word; the pacer `mode` becomes `demand` (there is
 * no overdrive); slot 1 becomes the one battery slot `slot1`.
 */
function monitorD3StatusView(status: MonitorD3Status): MonitorStatusView {
  const { mode, pacer, nibp, sync } = status;
  return {
    powered: status.powered,
    setupProfileId: status.setupProfileId,
    ...(status.pendingSetupProfileId === undefined
      ? {}
      : { pendingSetupProfileId: status.pendingSetupProfileId }),
    ...(mode === undefined ? {} : { mode: { name: mode, therapyMode: therapyModeOfD3(mode) } }),
    ...(status.selectedEnergyJ === undefined ? {} : { selectedEnergyJ: status.selectedEnergyJ }),
    ...(status.shockCount === undefined ? {} : { shockCount: status.shockCount }),
    ...(sync === undefined ? {} : { sync: { on: sync.on } }),
    ...(pacer === undefined
      ? {}
      : {
          pacer: {
            on: pacer.on,
            rateBpm: pacer.rateBpm,
            currentMa: pacer.currentMa,
            demand: pacer.mode === "demand",
            paused: pacer.paused,
            ...(pacer.pauseKind === undefined ? {} : { pauseKind: pacer.pauseKind }),
          },
        }),
    ...(nibp === undefined
      ? {}
      : { nibp: { measuring: nibp.measuring, intervalMin: nibp.intervalMin } }),
    batteries: [{ slot: "slot1", level: d3BatteryLevelView(status.batteries.slot1) }],
    mains: status.mains,
  };
}

/**
 * The view of a MonitorG1 status (G1-PLT-035). The device has no mode: the view reports `manual`
 * while the pacer is off and `pacer` while it is on, both as the model's own word and as the
 * model-neutral one. There are no batteries and no mains; NIBP is on demand, so it has no interval.
 */
function monitorG1StatusView(status: MonitorG1Status): MonitorStatusView {
  const { pacer, nibp, sync } = status;
  const mode = pacer.on ? "pacer" : "manual";
  return {
    powered: status.powered,
    setupProfileId: status.setupProfileId,
    ...(status.pendingSetupProfileId === undefined
      ? {}
      : { pendingSetupProfileId: status.pendingSetupProfileId }),
    mode: { name: mode, therapyMode: mode },
    selectedEnergyJ: status.selectedEnergyJ,
    shockCount: status.shockCount,
    sync: { on: sync.on },
    pacer: {
      on: pacer.on,
      rateBpm: pacer.rateBpm,
      currentMa: pacer.currentMa,
      demand: true,
      paused: false,
    },
    nibp: { measuring: nibp.measuring, intervalMin: null },
  };
}

/**
 * Registry of the status view mapper of every device model, next to `DEVICE_STATUS_SCHEMAS`.
 * Adding a device id without an entry here does not compile.
 */
export const MONITOR_STATUS_VIEWS: MonitorStatusViewRegistry = {
  "monitor-l15": monitorL15StatusView,
  "monitor-c3": monitorC3StatusView,
  "monitor-b8": monitorB8StatusView,
  "monitor-d3": monitorD3StatusView,
  "monitor-g1": monitorG1StatusView,
};

function viewOfStatus<TDeviceId extends DeviceId>(
  deviceId: TDeviceId,
  status: StatusOf<TDeviceId>,
): MonitorStatusView {
  const { [deviceId]: mapper } = MONITOR_STATUS_VIEWS;
  return mapper(status);
}

/**
 * The model-neutral view of the status a device reported.
 *
 * @param envelope - A validated `device:status` payload of any model.
 * @returns The status in the fields every monitor model shares.
 */
export function monitorStatusViewOf(envelope: DeviceStatusEnvelope): MonitorStatusView {
  return viewOfStatus(envelope.deviceId, envelope.status);
}
