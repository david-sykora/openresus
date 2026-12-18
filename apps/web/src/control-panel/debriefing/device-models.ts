import type {
  DeviceConditionsEnvelope,
  DeviceId,
  DeviceInstanceId,
  DeviceStatusEnvelope,
  SessionDevice,
} from "@openresus/protocol";

/**
 * The model of each device instance the page knows (CC-14): every instance it has seen in a
 * status or conditions envelope, which also carry the model, and the devices of the session,
 * which win. The log names the instance only, so a device that was removed before a reload is not
 * in the map and its rows show no model (OQ-826).
 *
 * @param devices - `session:state.devices`.
 * @param statuses - The status envelopes the page received.
 * @param conditions - The conditions envelopes the page received.
 * @returns The model of each known instance.
 */
export function deviceModelsOf(
  devices: readonly SessionDevice[],
  statuses: readonly DeviceStatusEnvelope[],
  conditions: readonly DeviceConditionsEnvelope[],
): ReadonlyMap<DeviceInstanceId, DeviceId> {
  const seen: readonly (readonly [DeviceInstanceId, DeviceId])[] = [
    ...statuses.map((item) => [item.deviceInstanceId, item.deviceId] as const),
    ...conditions.map((item) => [item.deviceInstanceId, item.deviceId] as const),
    ...devices.map((device) => [device.deviceInstanceId, device.deviceId] as const),
  ];
  return new Map(seen);
}
