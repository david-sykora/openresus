import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import type { DeviceId, SessionDevice } from "@openresus/protocol";

/**
 * Whether a device is a monitor, by the kind of its model in the registry. A model the
 * registry does not know is not a monitor.
 *
 * @param device - A device of the session.
 * @param registry - The device registry.
 */
export function isMonitorDevice(
  device: Pick<SessionDevice, "deviceId">,
  registry: readonly AnyDeviceDefinition[],
): boolean {
  return registry.some(
    (definition) =>
      definition.manifest.id === device.deviceId && definition.manifest.kind === "monitor",
  );
}

/**
 * The models of the connected monitors of the session, in join order and without a repeat: the
 * models whose capabilities decide which scenarios can be chosen (MP-04, MP-05).
 *
 * @param devices - `session:state.devices`.
 * @param registry - The device registry.
 */
export function connectedMonitorModels(
  devices: readonly SessionDevice[],
  registry: readonly AnyDeviceDefinition[],
): readonly DeviceId[] {
  const models = devices
    .filter((device) => device.connected && isMonitorDevice(device, registry))
    .map((device) => device.deviceId);
  return [...new Set(models)];
}

/**
 * The monitor the tab and the panes fall back to (MP-12): the first connected monitor,
 * else the first monitor even when it is disconnected; `undefined` when the session has none. The
 * session has no monitor model, so nothing stands in for a monitor that has not joined.
 *
 * @param devices - `session:state.devices`.
 * @param registry - The device registry.
 */
export function sessionMonitorOf(
  devices: readonly SessionDevice[],
  registry: readonly AnyDeviceDefinition[],
): SessionDevice | undefined {
  const monitors = devices.filter((device) => isMonitorDevice(device, registry));
  return monitors.find((device) => device.connected) ?? monitors[0];
}
