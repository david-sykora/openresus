import { z } from "zod";

import { DeviceInstanceIdSchema } from "./identifiers.js";

/**
 * Payload of `device:removed` (server to the device sockets of one instance): the
 * instructor removed this device instance from the session. The server sends it just
 * before it closes the sockets, so the device can tell this from a lost connection and does
 * not try to join again.
 */
export const DeviceRemovedSchema = z.strictObject({
  /** The device instance that was removed. */
  deviceInstanceId: DeviceInstanceIdSchema,
});

/** The notice that a device instance was removed from the session. */
export type DeviceRemoved = z.infer<typeof DeviceRemovedSchema>;
