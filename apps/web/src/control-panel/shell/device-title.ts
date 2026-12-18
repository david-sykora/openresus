import type { SessionDevice } from "@openresus/protocol";

/** Names the model of a device model id; the control panel builds it from the registry's `titleKey`s. */
export type ModelNamer = (deviceId: string) => string;

/** Hex digits of the instance id shown after the model name. */
const SHORT_ID_LENGTH = 4;

/**
 * The name of a device pane: the instructor's label, or the model name plus
 * the last four hex digits of the instance id.
 */
export function deviceTitle(device: SessionDevice, modelNameOf: ModelNamer): string {
  if (device.label !== null && device.label.length > 0) {
    return device.label;
  }
  return `${modelNameOf(device.deviceId)} ${shortInstanceId(device)}`;
}

/**
 * The last four hex digits of the instance id, which tell two devices of one model apart.
 *
 * @param device - A session device.
 */
export function shortInstanceId(device: Pick<SessionDevice, "deviceInstanceId">): string {
  return device.deviceInstanceId.replaceAll("-", "").slice(-SHORT_ID_LENGTH);
}

/**
 * The plain name of a device: its label or the model name, without the instance suffix.
 *
 * @param device - A session device.
 * @param modelNameOf - Names the device's own model, for a device without a label.
 */
export function deviceBaseName(device: SessionDevice, modelNameOf: ModelNamer): string {
  return device.label !== null && device.label.length > 0
    ? device.label
    : modelNameOf(device.deviceId);
}

/**
 * The names of the devices of a session for a list (FX-06): the plain name, and the short instance
 * suffix on every device whose plain name another device shares.
 *
 * @param devices - The devices of the session.
 * @param modelNameOf - Names the model of each device without a label.
 * @returns The name of each device by its instance id.
 */
export function deviceListNames(
  devices: readonly SessionDevice[],
  modelNameOf: ModelNamer,
): ReadonlyMap<string, string> {
  return new Map(
    devices.map((device) => {
      const base = deviceBaseName(device, modelNameOf);
      const shared =
        devices.filter((other) => deviceBaseName(other, modelNameOf) === base).length > 1;
      return [device.deviceInstanceId, shared ? `${base} ${shortInstanceId(device)}` : base];
    }),
  );
}
