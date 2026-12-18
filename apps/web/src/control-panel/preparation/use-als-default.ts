import { createEffect } from "solid-js";

import type { DeviceId } from "@openresus/protocol";

import { useServices } from "../../services/services-context.js";
import { ensureAlsTrainingDefaults } from "./ensure-default-profile.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";

/**
 * Sends the ALS training default of every monitor model that has none once the instructor is joined
 * and the session state is known (MP-10). Each model is sent once per page load, so a default the
 * instructor changes afterwards is not overwritten.
 *
 * @param client - The instructor client.
 */
export function useAlsTrainingDefault(client: InstructorSessionClient): void {
  const services = useServices();
  const sent = new Set<DeviceId>();
  createEffect(() => {
    for (const deviceId of ensureAlsTrainingDefaults(client, sent, services.devices)) {
      sent.add(deviceId);
    }
  });
}
