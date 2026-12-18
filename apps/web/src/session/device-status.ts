import type { DeviceId, DeviceInstanceId } from "@openresus/protocol";

import { sendStatusOnce } from "./message-transport.js";

import type { RequestBase } from "./message-transport.js";
import type { SessionLogger } from "./session-logger.js";

/** What {@link reportDeviceStatus} needs to know about the client. */
export interface DeviceStatusContext {
  /** The identity the server gave this tab; `undefined` before the join. */
  readonly deviceInstanceId: DeviceInstanceId | undefined;
  /** The model that was joined; `undefined` before a join was started. */
  readonly deviceId: DeviceId | undefined;
  /** Whether the connection is up. */
  readonly connected: boolean;
  /** The transport. */
  readonly base: RequestBase;
  /** Receives a dropped status. */
  readonly logger: SessionLogger;
}

/**
 * Sends the status of a device once, if the client is joined and connected; otherwise the status is
 * logged and dropped (the next one replaces it).
 *
 * @param context - The state of the client.
 * @param status - The status, not yet validated.
 */
export function reportDeviceStatus(context: DeviceStatusContext, status: unknown): void {
  const { deviceInstanceId, deviceId, logger } = context;
  if (deviceInstanceId === undefined || deviceId === undefined) {
    logger.warn("Dropped a status before the join", { event: "device:status" });
    return;
  }
  if (!context.connected) {
    logger.warn("Dropped a message while not connected", { event: "device:status" });
    return;
  }
  void sendStatusOnce(context.base, { deviceInstanceId, deviceId, status });
}
