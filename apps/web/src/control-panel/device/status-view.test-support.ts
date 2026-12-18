import { DeviceStatusEnvelopeSchema, monitorStatusViewOf } from "@openresus/protocol";
import type { MonitorStatusView } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";

/**
 * The status view of a status the fixture model reported (tests only).
 *
 * @param status - The wire status, without the envelope; `powered` and the profile have defaults.
 */
export function statusViewOf(status: Record<string, unknown> = {}): MonitorStatusView {
  return monitorStatusViewOf(
    DeviceStatusEnvelopeSchema.parse({
      deviceInstanceId: "323e4567-e89b-82d3-a456-426614174002",
      deviceId: FIXTURE_DEVICE_ID,
      status: { powered: true, setupProfileId: "factory", ...status },
    }),
  );
}
