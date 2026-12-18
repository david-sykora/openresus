import { DeviceIdSchema, SetupProfileIdSchema } from "@openresus/protocol";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";

/**
 * Sets the session default setup profile of one model. An id the
 * protocol rejects is not sent.
 */
export function sendDefaultProfile(
  client: InstructorSessionClient,
  deviceId: string,
  profileId: string,
): void {
  const device = DeviceIdSchema.safeParse(deviceId);
  const profile = SetupProfileIdSchema.safeParse(profileId);
  if (!device.success || !profile.success) {
    return;
  }
  void client.send({
    type: "setDefaultSetupProfile",
    deviceId: device.data,
    profileId: profile.data,
  });
}
