import { BatteryWellSchema, wellOfBatterySlot } from "@openresus/protocol";
import type {
  ConditionBatteryLevel,
  ConditionBatterySlot,
  DeviceCommand,
  DeviceId,
  DeviceInstanceId,
  MonitorConditionsView,
  NibpFailureKind,
} from "@openresus/protocol";

/** What the next shock advisory analysis decides; `auto` leaves it to the rhythm (L15-AED-045). */
export type AnalysisOverride = "shock" | "noShock" | "auto";

const NO_CONDITIONS: MonitorConditionsView = { batteries: [] };

/** The `setBattery` commands of the slots that were set, in the model's slot order. */
function batteryCommands(
  deviceId: DeviceId,
  batteries: readonly ConditionBatterySlot[],
): DeviceCommand[] {
  return batteries
    .flatMap((entry) => {
      const well = BatteryWellSchema.safeParse(wellOfBatterySlot(deviceId, entry.slot));
      return well.success && entry.level !== undefined
        ? [{ well: well.data, levelPercent: entry.level }]
        : [];
    })
    .sort((left, right) => left.well - right.well)
    .map((entry): DeviceCommand => ({ type: "setBattery", ...entry }));
}

/**
 * The device conditions of one session, kept in memory as the model-neutral conditions view: only
 * the conditions the instructor set for each device instance (a battery slot that was never set
 * has no entry), and the pending override of the next shock advisory decision (the whole session
 * shares it).
 */
export class SessionConditions {
  private readonly instances = new Map<DeviceInstanceId, MonitorConditionsView>();
  private readonly nibpFailures = new Map<DeviceInstanceId, NibpFailureKind>();
  private override: AnalysisOverride = "auto";

  /** The conditions of an instance except the armed NIBP failure, which is kept apart. */
  private stored(instanceId: DeviceInstanceId): MonitorConditionsView {
    return this.instances.get(instanceId) ?? NO_CONDITIONS;
  }

  /**
   * @param instanceId - The device instance.
   * @returns The conditions the instructor set for it; none for an instance the instructor has not changed.
   */
  conditionsOf(instanceId: DeviceInstanceId): MonitorConditionsView {
    const stored = this.stored(instanceId);
    const nextNibpFailure = this.nibpFailures.get(instanceId);
    return nextNibpFailure === undefined ? stored : { ...stored, nextNibpFailure };
  }

  /**
   * Replaces what a battery slot of an instance holds.
   *
   * @param instanceId - The device instance.
   * @param slot - The key of the slot, as the model's conditions view names it.
   * @param level - The charge in percent, or `"absent"`.
   */
  setBattery(instanceId: DeviceInstanceId, slot: string, level: ConditionBatteryLevel): void {
    const current = this.stored(instanceId);
    const entry: ConditionBatterySlot = { slot, level };
    const known = current.batteries.some((item) => item.slot === slot);
    this.instances.set(instanceId, {
      ...current,
      batteries: known
        ? current.batteries.map((item) => (item.slot === slot ? entry : item))
        : [...current.batteries, entry],
    });
  }

  /**
   * Replaces whether auxiliary power is connected to an instance.
   *
   * @param instanceId - The device instance.
   * @param on - Whether it is connected.
   */
  setAuxPower(instanceId: DeviceInstanceId, on: boolean): void {
    this.instances.set(instanceId, {
      ...this.stored(instanceId),
      mains: on,
    });
  }

  /**
   * Replaces whether the therapy cable of an instance is connected and sound.
   *
   * @param instanceId - The device instance.
   * @param connected - `false` for a faulty cable.
   */
  setTherapyCable(instanceId: DeviceInstanceId, connected: boolean): void {
    this.instances.set(instanceId, {
      ...this.stored(instanceId),
      therapyCable: connected,
    });
  }

  /**
   * Arms or clears the failure of the next NIBP measurement of an instance.
   *
   * @param instanceId - The device instance.
   * @param kind - The failure to arm; `null` clears the armed failure.
   */
  setNextNibpFailure(instanceId: DeviceInstanceId, kind: NibpFailureKind | null): void {
    if (kind === null) {
      this.nibpFailures.delete(instanceId);
    } else {
      this.nibpFailures.set(instanceId, kind);
    }
  }

  /**
   * Forgets the conditions of an instance (it was removed from the session). The pending override is not tied to an instance and stays.
   *
   * @param instanceId - The device instance.
   */
  drop(instanceId: DeviceInstanceId): void {
    this.instances.delete(instanceId);
    this.nibpFailures.delete(instanceId);
  }

  /** @returns The override of the next decision; `auto` when none is pending. */
  pendingOverride(): AnalysisOverride {
    return this.override;
  }

  /**
   * Replaces the pending override.
   *
   * @param override - The new override.
   */
  setPendingOverride(override: AnalysisOverride): void {
    this.override = override;
  }

  /**
   * The commands that bring a device that joins to the state the instructor set, in the order
   * the server sends them: the battery slots in slot order, auxiliary power, the therapy cable,
   * the armed NIBP failure and the override.
   * Only what the instructor set is sent: a condition that was never set is left out, so the
   * device keeps its setup profile value, and so is an override that is `auto`.
   *
   * @param instanceId - The device instance that joined.
   * @param deviceId - The model of that instance, which decides the slot order.
   * @returns Between zero and six device commands for a model with two slots.
   */
  replayFor(instanceId: DeviceInstanceId, deviceId: DeviceId): readonly DeviceCommand[] {
    const { batteries, mains, therapyCable, nextNibpFailure } = this.conditionsOf(instanceId);
    const commands: DeviceCommand[] = batteryCommands(deviceId, batteries);
    if (mains !== undefined) {
      commands.push({ type: "setAuxPower", on: mains });
    }
    if (therapyCable !== undefined) {
      commands.push({ type: "setTherapyCable", connected: therapyCable });
    }
    if (nextNibpFailure !== undefined) {
      commands.push({ type: "setNextNibpFailure", kind: nextNibpFailure });
    }
    if (this.override !== "auto") {
      commands.push({ type: "setNextAnalysisOverride", decision: this.override });
    }
    return commands;
  }
}
