import { createHash } from "node:crypto";

import { DeviceInstanceIdSchema } from "@openresus/protocol";
import type { ClientId, DeviceId, DeviceInstanceId, SessionId } from "@openresus/protocol";

const UUID_VERSION_NIBBLE = "8";
const VARIANT_BITS = 0b11;
const VARIANT_MARKER = 0b1000;

/**
 * Derives the identity of a device tab: the same `(sessionId, clientId,
 * deviceId)` always gives the same id, so a tab that reconnects (or is
 * reloaded, as the client keeps its `clientId`) keeps its identity, and the
 * server needs no table to remember it.
 *
 * The id is the first 128 bits of the SHA-256 of the three values, laid out as
 * a UUID with version nibble 8 (vendor-defined) and the RFC 4122 variant.
 *
 * @param sessionId - The session joined.
 * @param clientId - The `clientId` the device sent.
 * @param deviceId - The device model.
 * @returns The device instance id.
 */
export function deriveDeviceInstanceId(
  sessionId: SessionId,
  clientId: ClientId,
  deviceId: DeviceId,
): DeviceInstanceId {
  const hex = createHash("sha256")
    .update(`${sessionId}\n${clientId}\n${deviceId}`)
    .digest("hex")
    .slice(0, 32);
  const variant = ((Number.parseInt(hex.charAt(16), 16) & VARIANT_BITS) | VARIANT_MARKER).toString(
    16,
  );
  return DeviceInstanceIdSchema.parse(
    `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${UUID_VERSION_NIBBLE}${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`,
  );
}
