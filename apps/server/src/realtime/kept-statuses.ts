import type { DeviceInstanceId, DeviceStatusEnvelope } from "@openresus/protocol";

/**
 * The last accepted `device:status` envelope of each device instance of one session, in memory.
 * An instructor that joins is sent them, so it knows the devices before they report again.
 */
export class KeptStatuses {
  private readonly byInstance = new Map<DeviceInstanceId, DeviceStatusEnvelope>();

  /**
   * Keeps an envelope; it replaces the one kept for the same instance.
   *
   * @param envelope - The accepted status.
   */
  keep(envelope: DeviceStatusEnvelope): void {
    this.byInstance.set(envelope.deviceInstanceId, envelope);
  }

  /**
   * @returns The kept envelopes, the instance that reported first first (a newer status of an
   *   instance does not change its place).
   */
  list(): readonly DeviceStatusEnvelope[] {
    return [...this.byInstance.values()];
  }

  /**
   * Forgets the status of an instance.
   *
   * @param instanceId - The device instance.
   */
  drop(instanceId: DeviceInstanceId): void {
    this.byInstance.delete(instanceId);
  }
}
