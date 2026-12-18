import { describe, expect, it } from "vitest";

import { DeviceIdSchema, setupProfileSchemaOf } from "@openresus/protocol";
import type { DeviceId } from "@openresus/protocol";

import { createFakeProfileService } from "./fake-profile-service.test-support.js";
import { loadProfile } from "./load-profile.js";

import type { ProfileApi } from "./profile-api.js";

const L15 = DeviceIdSchema.parse("monitor-l15");
const C3 = DeviceIdSchema.parse("monitor-c3");

function schemaOf(deviceId: DeviceId): NonNullable<ReturnType<typeof setupProfileSchemaOf>> {
  const schema = setupProfileSchemaOf(deviceId);
  if (schema === undefined) {
    throw new Error(`No setup profile schema for ${deviceId}`);
  }
  return schema;
}

describe("loadProfile", () => {
  it("FD-03 loads a built-in profile of MonitorC3 with the model of the editor", async () => {
    const service = createFakeProfileService([], C3);
    const result = await loadProfile(service.api, schemaOf(C3), "als-training", C3);
    expect(result).toMatchObject({ kind: "ready", builtin: true, name: undefined });
    expect(service.requestedModels).toEqual([C3]);
  });

  it("FD-03 does not find a profile of another model and starts from the factory of the editor's model", async () => {
    const service = createFakeProfileService([], C3);
    const result = await loadProfile(service.api, schemaOf(C3), "als-training", L15);
    // The service holds MonitorC3: asking for MonitorL15 is `notFound` for the profile and for the factory,
    // so the load fails instead of showing another model's values.
    expect(result).toEqual({ kind: "failed" });
  });

  it("FD-03 starts from the factory values of the model when the profile is gone", async () => {
    const service = createFakeProfileService([], C3);
    const result = await loadProfile(service.api, schemaOf(C3), "custom-gone", C3);
    expect(result.kind).toBe("deleted");
  });

  it("FD-03 reports a failure when the request does not reach the server", async () => {
    const api: ProfileApi = {
      ...createFakeProfileService([], C3).api,
      get: () => Promise.resolve({ ok: false, failure: { code: "network", message: undefined } }),
    };
    expect(await loadProfile(api, schemaOf(C3), "als-training", C3)).toEqual({ kind: "failed" });
  });
});
