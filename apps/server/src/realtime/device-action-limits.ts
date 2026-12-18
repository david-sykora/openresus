import { deviceActionLimitsOf } from "@openresus/protocol";
import type {
  DeviceAction,
  DeviceActionLimits,
  EventLogEntry,
  NumberRange,
} from "@openresus/protocol";

/** Whether a number is inside an inclusive range. */
function within(value: number, range: NumberRange): boolean {
  return value >= range.min && value <= range.max;
}

/** The fields of a `pacingChanged` that the limits look at. */
interface PacingFields {
  readonly rateBpm: number;
  readonly currentMa: number;
}

/** The fields of a `defibrillate` that the limits look at. */
interface ShockFields {
  readonly energyJ: number;
}

/** A model whose range is `null` sends no such action; the check skips it (ADR 0023 decision 2). */
function pacingViolation(limits: DeviceActionLimits, fields: PacingFields): string | undefined {
  const { pacingRateBpm, pacingCurrentMa } = limits;
  if (pacingRateBpm !== null && !within(fields.rateBpm, pacingRateBpm)) {
    return "The pacing rate is outside the range of this device";
  }
  return pacingCurrentMa === null || within(fields.currentMa, pacingCurrentMa)
    ? undefined
    : "The pacing current is outside the range of this device";
}

function shockViolation(limits: DeviceActionLimits, fields: ShockFields): string | undefined {
  const { shockEnergiesJ } = limits;
  return shockEnergiesJ === null || shockEnergiesJ.includes(fields.energyJ)
    ? undefined
    : "The shock energy is not one of the energies of this device";
}

/**
 * Checks a device action against the limits of the model that sent it (CP-06): the schema accepts
 * the union of the models, the model's own ranges are checked here. `pacingChanged` needs a rate
 * and a current within the model's ranges, `defibrillate` an energy from the model's energy list.
 * A range that is `null` is not checked.
 *
 * @param deviceId - The device model of the sender.
 * @param action - The validated action.
 * @returns A fixed explanation when the action is outside the limits, otherwise `undefined`.
 */
export function actionLimitViolation(deviceId: string, action: DeviceAction): string | undefined {
  const limits = deviceActionLimitsOf(deviceId);
  if (limits === undefined) {
    return undefined;
  }
  if (action.type === "pacingChanged") {
    return pacingViolation(limits, action);
  }
  return action.type === "defibrillate" ? shockViolation(limits, action) : undefined;
}

/**
 * The same check for an entry a device logs with `device:event`, so the limits cannot be passed
 * by logging an action as an event.
 *
 * @param deviceId - The device model of the sender.
 * @param entry - The validated entry.
 * @returns A fixed explanation when the entry is outside the limits, otherwise `undefined`.
 */
export function entryLimitViolation(deviceId: string, entry: EventLogEntry): string | undefined {
  const limits = deviceActionLimitsOf(deviceId);
  if (limits === undefined) {
    return undefined;
  }
  if (entry.type === "pacingChanged") {
    return pacingViolation(limits, entry.payload);
  }
  return entry.type === "defibrillate" ? shockViolation(limits, entry.payload) : undefined;
}
