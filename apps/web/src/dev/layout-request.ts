import { findDevLayoutEntry } from "../devices/registry.js";

import type { DevLayoutEntry } from "../devices/registry.js";

/** What a visit of `/dev/layout/:deviceId` asks for. */
export interface DevLayoutRequest {
  /** The device ID from the URL; empty when the route has none. */
  readonly deviceId: string;
  /** The registry entry for that ID; undefined for an unknown device. */
  readonly entry: DevLayoutEntry | undefined;
}

/**
 * Reads the device ID from route params (external input) and looks it up in
 * the registry. Only registered IDs resolve to an entry, so the URL can never
 * select anything else.
 */
export function resolveDevLayoutRequest(
  params: Readonly<Record<string, string | undefined>>,
): DevLayoutRequest {
  const deviceId = params["deviceId"] ?? "";
  return { deviceId, entry: findDevLayoutEntry(deviceId) };
}
