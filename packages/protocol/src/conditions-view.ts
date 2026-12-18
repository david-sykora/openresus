import type {
  DEVICE_CONDITION_SCHEMAS,
  DeviceConditionsEnvelope,
  MonitorL15Conditions,
} from "./device-conditions.js";
import type { MonitorB8Conditions } from "./devices/monitor-b8/device-conditions.js";
import type { MonitorC3Conditions } from "./devices/monitor-c3/device-conditions.js";
import type { MonitorD3Conditions } from "./devices/monitor-d3/device-conditions.js";
import type { MonitorG1Conditions } from "./devices/monitor-g1/device-conditions.js";
import type { DeviceId, DeviceInstanceId } from "./identifiers.js";
import type { NibpFailureKind } from "./nibp-failure.js";
import type { z } from "zod";

/** What a battery slot holds as the instructor sets it: a charge in percent (%), or `"absent"`. */
export type ConditionBatteryLevel = number | "absent";

/** One battery slot of the conditions view. */
export interface ConditionBatterySlot {
  /** Key of the slot, for example `well1`. The key is the model's. */
  readonly slot: string;
  /** What the instructor put in the slot; absent while the instructor never set it. */
  readonly level?: ConditionBatteryLevel;
}

/**
 * The conditions an instructor set for a monitor of any model, in model-neutral fields.
 * A condition the instructor never set is absent: the device keeps the value of its setup profile.
 *
 * The control panel gets every slot of the model in slot order (a slot never set has no `level`).
 * The server keeps only the slots that were set.
 */
export interface MonitorConditionsView {
  /** The battery slots, in the model's slot order. */
  readonly batteries: readonly ConditionBatterySlot[];
  /** Whether mains power is connected. */
  readonly mains?: boolean;
  /** `true` when the therapy cable is connected and sound, `false` when it is faulty. */
  readonly therapyCable?: boolean;
  /** The failure the next completed NIBP measurement ends with; absent when none is armed. */
  readonly nextNibpFailure?: NibpFailureKind;
}

/** The conditions of one device model, as its entry of {@link DEVICE_CONDITION_SCHEMAS} infers it. */
type ConditionsOf<TDeviceId extends DeviceId> = z.infer<
  (typeof DEVICE_CONDITION_SCHEMAS)[TDeviceId]
>;

/** The model tag of an envelope. */
interface DeviceIdTag<TDeviceId extends DeviceId> {
  readonly deviceId: TDeviceId;
}

/** The `device:conditions` envelope of one device model. */
type ConditionsEnvelopeOf<TDeviceId extends DeviceId> = Extract<
  DeviceConditionsEnvelope,
  DeviceIdTag<TDeviceId>
>;

/** Both directions of the conditions view of one device model. */
export interface ConditionsViewEntry<TDeviceId extends DeviceId> {
  /** Keys of the battery slots, in slot order. The instructor's `well` n is slot n. */
  readonly batterySlots: readonly string[];
  /** Wire conditions to the view: the control panel reads the `device:conditions` it received. */
  readonly toView: (conditions: ConditionsOf<TDeviceId>) => MonitorConditionsView;
  /** View to the `device:conditions` envelope of the model: the server builds what it sends. */
  readonly toEnvelope: (
    deviceInstanceId: DeviceInstanceId,
    view: MonitorConditionsView,
  ) => ConditionsEnvelopeOf<TDeviceId>;
}

/** The entries of every device model: a `DeviceId` without an entry does not compile. */
export type ConditionsViewRegistry = {
  readonly [TDeviceId in DeviceId]: ConditionsViewEntry<TDeviceId>;
};

function levelOfSlot(view: MonitorConditionsView, slot: string): ConditionBatteryLevel | undefined {
  return view.batteries.find((entry) => entry.slot === slot)?.level;
}

const MONITOR_L15_SLOTS: readonly string[] = ["well1", "well2"];
const MONITOR_C3_SLOTS: readonly string[] = ["slot1", "slot2", "slot3"];
const MONITOR_B8_SLOTS: readonly string[] = [];
const MONITOR_D3_SLOTS: readonly string[] = ["slot1"];
const MONITOR_G1_SLOTS: readonly string[] = [];

/** A slot with its level, without a `level` key when the conditions never set it. */
function slotOf(slot: string, level: ConditionBatteryLevel | undefined): ConditionBatterySlot {
  return level === undefined ? { slot } : { slot, level };
}

function monitorL15ToView(conditions: MonitorL15Conditions): MonitorConditionsView {
  return {
    batteries: [slotOf("well1", conditions.well1), slotOf("well2", conditions.well2)],
    ...(conditions.auxPower === undefined ? {} : { mains: conditions.auxPower }),
    ...(conditions.therapyCable === undefined ? {} : { therapyCable: conditions.therapyCable }),
    ...(conditions.nextNibpFailure === undefined
      ? {}
      : { nextNibpFailure: conditions.nextNibpFailure }),
  };
}

function monitorL15ToWire(view: MonitorConditionsView): MonitorL15Conditions {
  const well1 = levelOfSlot(view, "well1");
  const well2 = levelOfSlot(view, "well2");
  return {
    ...(well1 === undefined ? {} : { well1 }),
    ...(well2 === undefined ? {} : { well2 }),
    ...(view.mains === undefined ? {} : { auxPower: view.mains }),
    ...(view.therapyCable === undefined ? {} : { therapyCable: view.therapyCable }),
    ...(view.nextNibpFailure === undefined ? {} : { nextNibpFailure: view.nextNibpFailure }),
  };
}

function monitorC3ToView(conditions: MonitorC3Conditions): MonitorConditionsView {
  return {
    batteries: [
      slotOf("slot1", conditions.slot1),
      slotOf("slot2", conditions.slot2),
      slotOf("slot3", conditions.slot3),
    ],
    ...(conditions.mains === undefined ? {} : { mains: conditions.mains }),
    ...(conditions.therapyCable === undefined ? {} : { therapyCable: conditions.therapyCable }),
    ...(conditions.nextNibpFailure === undefined
      ? {}
      : { nextNibpFailure: conditions.nextNibpFailure }),
  };
}

function monitorC3ToWire(view: MonitorConditionsView): MonitorC3Conditions {
  const slot1 = levelOfSlot(view, "slot1");
  const slot2 = levelOfSlot(view, "slot2");
  const slot3 = levelOfSlot(view, "slot3");
  return {
    ...(slot1 === undefined ? {} : { slot1 }),
    ...(slot2 === undefined ? {} : { slot2 }),
    ...(slot3 === undefined ? {} : { slot3 }),
    ...(view.mains === undefined ? {} : { mains: view.mains }),
    ...(view.therapyCable === undefined ? {} : { therapyCable: view.therapyCable }),
    ...(view.nextNibpFailure === undefined ? {} : { nextNibpFailure: view.nextNibpFailure }),
  };
}

function monitorB8ToView(conditions: MonitorB8Conditions): MonitorConditionsView {
  return {
    batteries: [],
    ...(conditions.mains === undefined ? {} : { mains: conditions.mains }),
    ...(conditions.nextNibpFailure === undefined
      ? {}
      : { nextNibpFailure: conditions.nextNibpFailure }),
  };
}

/** The wire conditions of a MonitorB8: no batteries and no therapy cable, whatever the view holds. */
function monitorB8ToWire(view: MonitorConditionsView): MonitorB8Conditions {
  return {
    ...(view.mains === undefined ? {} : { mains: view.mains }),
    ...(view.nextNibpFailure === undefined ? {} : { nextNibpFailure: view.nextNibpFailure }),
  };
}

function monitorD3ToView(conditions: MonitorD3Conditions): MonitorConditionsView {
  return {
    batteries: [slotOf("slot1", conditions.slot1)],
    ...(conditions.mains === undefined ? {} : { mains: conditions.mains }),
    ...(conditions.therapyCable === undefined ? {} : { therapyCable: conditions.therapyCable }),
    ...(conditions.nextNibpFailure === undefined
      ? {}
      : { nextNibpFailure: conditions.nextNibpFailure }),
  };
}

function monitorD3ToWire(view: MonitorConditionsView): MonitorD3Conditions {
  const slot1 = levelOfSlot(view, "slot1");
  return {
    ...(slot1 === undefined ? {} : { slot1 }),
    ...(view.mains === undefined ? {} : { mains: view.mains }),
    ...(view.therapyCable === undefined ? {} : { therapyCable: view.therapyCable }),
    ...(view.nextNibpFailure === undefined ? {} : { nextNibpFailure: view.nextNibpFailure }),
  };
}

function monitorG1ToView(conditions: MonitorG1Conditions): MonitorConditionsView {
  return {
    batteries: [],
    ...(conditions.nextNibpFailure === undefined
      ? {}
      : { nextNibpFailure: conditions.nextNibpFailure }),
  };
}

/** The wire conditions of a MonitorG1: only the NIBP failure, whatever else the view holds (G1-PLT-050). */
function monitorG1ToWire(view: MonitorConditionsView): MonitorG1Conditions {
  return view.nextNibpFailure === undefined ? {} : { nextNibpFailure: view.nextNibpFailure };
}

/**
 * Registry of the conditions view of every device model, next to `DEVICE_CONDITION_SCHEMAS`.
 * Adding a device id without an entry here does not compile. MonitorL15 slots are `well1` and
 * `well2`, MonitorC3 slots `slot1` (Display module), `slot2` (Patient module) and `slot3`
 * (Therapy module). MonitorB8 has no battery slot and no therapy cable. MonitorD3 has one
 * battery slot, `slot1`. MonitorG1 has no battery slot, no mains and no therapy cable.
 */
export const CONDITIONS_VIEWS: ConditionsViewRegistry = {
  "monitor-l15": {
    batterySlots: MONITOR_L15_SLOTS,
    toView: monitorL15ToView,
    toEnvelope: (deviceInstanceId, view) => ({
      deviceInstanceId,
      deviceId: "monitor-l15",
      conditions: monitorL15ToWire(view),
    }),
  },
  "monitor-c3": {
    batterySlots: MONITOR_C3_SLOTS,
    toView: monitorC3ToView,
    toEnvelope: (deviceInstanceId, view) => ({
      deviceInstanceId,
      deviceId: "monitor-c3",
      conditions: monitorC3ToWire(view),
    }),
  },
  "monitor-b8": {
    batterySlots: MONITOR_B8_SLOTS,
    toView: monitorB8ToView,
    toEnvelope: (deviceInstanceId, view) => ({
      deviceInstanceId,
      deviceId: "monitor-b8",
      conditions: monitorB8ToWire(view),
    }),
  },
  "monitor-d3": {
    batterySlots: MONITOR_D3_SLOTS,
    toView: monitorD3ToView,
    toEnvelope: (deviceInstanceId, view) => ({
      deviceInstanceId,
      deviceId: "monitor-d3",
      conditions: monitorD3ToWire(view),
    }),
  },
  "monitor-g1": {
    batterySlots: MONITOR_G1_SLOTS,
    toView: monitorG1ToView,
    toEnvelope: (deviceInstanceId, view) => ({
      deviceInstanceId,
      deviceId: "monitor-g1",
      conditions: monitorG1ToWire(view),
    }),
  },
};

function viewOfConditions<TDeviceId extends DeviceId>(
  deviceId: TDeviceId,
  conditions: ConditionsOf<TDeviceId>,
): MonitorConditionsView {
  const { [deviceId]: entry } = CONDITIONS_VIEWS;
  return entry.toView(conditions);
}

/**
 * The model-neutral view of the conditions a `device:conditions` carries.
 *
 * @param envelope - A validated `device:conditions` payload of any model.
 * @returns Every battery slot of the model in order, and the other conditions that were set.
 */
export function conditionsViewOf(envelope: DeviceConditionsEnvelope): MonitorConditionsView {
  return viewOfConditions(envelope.deviceId, envelope.conditions);
}

// A map, so that a device id coming from outside is never used as a property name.
const SLOTS_BY_DEVICE: ReadonlyMap<string, readonly string[]> = new Map(
  Object.entries(CONDITIONS_VIEWS).map(([deviceId, entry]) => [deviceId, entry.batterySlots]),
);

/**
 * The keys of the battery slots of a device model, in slot order.
 *
 * @param deviceId - The device model.
 * @returns The slot keys; empty for an unknown model.
 */
export function batterySlotsOf(deviceId: string): readonly string[] {
  return SLOTS_BY_DEVICE.get(deviceId) ?? [];
}

/**
 * The view of a device the instructor has set nothing for: every battery slot of the model, none
 * with a level.
 *
 * @param deviceId - The device model.
 */
export function emptyConditionsView(deviceId: string): MonitorConditionsView {
  return { batteries: batterySlotsOf(deviceId).map((slot) => ({ slot })) };
}

/**
 * The battery slot an instructor's `well` number names.
 *
 * @param deviceId - The device model.
 * @param well - The well number, from 1.
 * @returns The slot key, or `undefined` when the model has fewer slots.
 */
export function batterySlotOfWell(deviceId: string, well: number): string | undefined {
  return Number.isInteger(well) && well >= 1 ? batterySlotsOf(deviceId).at(well - 1) : undefined;
}

/**
 * The `well` number of a battery slot, as the device commands name it.
 *
 * @param deviceId - The device model.
 * @param slot - The slot key.
 * @returns The well number from 1, or `undefined` for a slot the model does not have.
 */
export function wellOfBatterySlot(deviceId: string, slot: string): number | undefined {
  const index = batterySlotsOf(deviceId).indexOf(slot);
  return index < 0 ? undefined : index + 1;
}

/**
 * Builds the `device:conditions` envelope of a device from the conditions view, through the
 * registry of its model.
 *
 * @param deviceInstanceId - The device instance.
 * @param deviceId - The device model.
 * @param view - The conditions the instructor set.
 * @returns The envelope with the wire conditions of the model.
 */
export function conditionsEnvelopeFromView(
  deviceInstanceId: DeviceInstanceId,
  deviceId: DeviceId,
  view: MonitorConditionsView,
): DeviceConditionsEnvelope {
  const { [deviceId]: entry } = CONDITIONS_VIEWS;
  return entry.toEnvelope(deviceInstanceId, view);
}
