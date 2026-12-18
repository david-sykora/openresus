import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema, FACTORY_SETUP_PROFILE_ID } from "@openresus/protocol";
import type { DeviceStatusEnvelope } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { KeptStatuses } from "./kept-statuses.js";

const FIRST = DeviceInstanceIdSchema.parse("00000004-0000-4000-8000-000000000001");
const SECOND = DeviceInstanceIdSchema.parse("00000004-0000-4000-8000-000000000002");

function envelope(instanceId: typeof FIRST, powered: boolean): DeviceStatusEnvelope {
  return {
    deviceInstanceId: instanceId,
    deviceId: FIXTURE_DEVICE_ID,
    status: { powered, setupProfileId: FACTORY_SETUP_PROFILE_ID },
  };
}

describe("KeptStatuses", () => {
  it("is empty at first", () => {
    expect(new KeptStatuses().list()).toEqual([]);
  });

  it("keeps the last envelope of each instance", () => {
    const kept = new KeptStatuses();
    kept.keep(envelope(FIRST, true));
    kept.keep(envelope(SECOND, true));
    kept.keep(envelope(FIRST, false));
    expect(kept.list()).toEqual([envelope(FIRST, false), envelope(SECOND, true)]);
  });

  it("drops the status of an instance and ignores an unknown one", () => {
    const kept = new KeptStatuses();
    kept.keep(envelope(FIRST, true));
    kept.keep(envelope(SECOND, true));
    kept.drop(FIRST);
    kept.drop(FIRST);
    expect(kept.list()).toEqual([envelope(SECOND, true)]);
  });
});
