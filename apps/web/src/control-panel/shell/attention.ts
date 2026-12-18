import { conditionsViewOf } from "@openresus/protocol";
import type { DeviceConditionsEnvelope, SessionDevice } from "@openresus/protocol";

/**
 * A device needs attention when it is not connected or its therapy cable is
 * reported disconnected. An absent cable report is not a fault.
 */
export function deviceNeedsAttention(
  device: SessionDevice,
  conditions: readonly DeviceConditionsEnvelope[],
): boolean {
  if (!device.connected) {
    return true;
  }
  const report = conditions.find((item) => item.deviceInstanceId === device.deviceInstanceId);
  return report !== undefined && conditionsViewOf(report).therapyCable === false;
}

/**
 * Whether the controlled device needs attention (PV-05). A session without a device (the
 * placeholder of the monitor model) needs the same marker as a disconnected one.
 *
 * @param controlled - The controlled device, if the session has one.
 * @param conditions - The latest conditions of the devices.
 */
export function controlledNeedsAttention(
  controlled: SessionDevice | undefined,
  conditions: readonly DeviceConditionsEnvelope[],
): boolean {
  return controlled === undefined || deviceNeedsAttention(controlled, conditions);
}
