import { describe, expect, it, vi } from "vitest";

import { DeviceIdSchema, SetupProfileIdSchema } from "@openresus/protocol";

import { createProfileApi } from "./profile-api.js";

import type { HttpResponse } from "../../services/app-services.js";
import type { ProfileApi } from "./profile-api.js";
import type { ProfileRequest, ProfileTransport } from "./profile-transport.js";
import type { Mock } from "vitest";

const SESSION = "01234567-89ab-cdef-0123-456789abcdef";
const TOKEN = "T".repeat(43);
const DEVICE = DeviceIdSchema.parse("monitor-l15");
const FACTORY = SetupProfileIdSchema.parse("factory");

const SUMMARY = {
  id: "custom-1",
  deviceId: "monitor-l15",
  builtin: false,
  name: "Kurz ALS",
  baseProfileId: "factory",
  updatedAt: 5,
};

function answer(status: number, body: unknown): HttpResponse {
  return { status, json: () => Promise.resolve(body) };
}

interface TestApi {
  readonly api: ProfileApi;
  readonly transport: Mock<ProfileTransport>;
}

function apiWith(respond: (request: ProfileRequest) => Promise<HttpResponse>): TestApi {
  const transport = vi.fn<ProfileTransport>(respond);
  return { api: createProfileApi({ transport, sessionId: SESSION, token: TOKEN }), transport };
}

describe("setup profile api", () => {
  it("FD-03 ST-05 reads one profile of a model with the token in the header only", async () => {
    const { api, transport } = apiWith(() =>
      Promise.resolve(
        answer(200, {
          id: "factory",
          deviceId: "monitor-l15",
          builtin: true,
          nameKey: "controlPanel.setupProfiles.builtin.factory",
          profile: { alarms: { alarmVolume: 5 } },
        }),
      ),
    );
    const result = await api.get("factory", DEVICE);
    expect(result.ok).toBe(true);
    const request = transport.mock.calls[0]?.[0];
    expect(request?.method).toBe("GET");
    expect(request?.path).toBe(
      `/api/sessions/${SESSION}/setup-profiles/factory?deviceId=monitor-l15`,
    );
    expect(request?.headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
    expect(request?.path).not.toContain(TOKEN);
    expect(request?.body).toBeUndefined();
  });

  it("FD-03 sends the model of MonitorC3 in the query of the detail request", async () => {
    const { api, transport } = apiWith(() => Promise.resolve(answer(404, { error: "notFound" })));
    const result = await api.get("als-training", "monitor-c3");
    expect(result.ok).toBe(false);
    expect(transport.mock.calls[0]?.[0].path).toBe(
      `/api/sessions/${SESSION}/setup-profiles/als-training?deviceId=monitor-c3`,
    );
  });

  it("ST-06 creates a custom profile with a POST body", async () => {
    const { api, transport } = apiWith(() => Promise.resolve(answer(201, SUMMARY)));
    const result = await api.create({
      deviceId: DEVICE,
      name: "Kurz ALS",
      baseProfileId: FACTORY,
      profile: { a: 1 },
    });
    expect(result).toEqual({ ok: true, data: SUMMARY });
    const request = transport.mock.calls[0]?.[0];
    expect(request?.method).toBe("POST");
    expect(request?.path).toBe(`/api/sessions/${SESSION}/setup-profiles`);
    expect(request?.body).toEqual({
      deviceId: "monitor-l15",
      name: "Kurz ALS",
      baseProfileId: "factory",
      profile: { a: 1 },
    });
  });

  it("ST-06 replaces the values of a custom profile with a PUT and deletes one with a DELETE", async () => {
    const { api, transport } = apiWith((request) =>
      Promise.resolve(request.method === "PUT" ? answer(200, SUMMARY) : answer(204, undefined)),
    );
    expect((await api.update("custom-1", { name: "Nový" })).ok).toBe(true);
    expect(await api.remove("custom-1")).toEqual({ ok: true, data: null });
    expect(transport.mock.calls.map(([request]) => request.method)).toEqual(["PUT", "DELETE"]);
    expect(transport.mock.calls[0]?.[0].path).toBe(
      `/api/sessions/${SESSION}/setup-profiles/custom-1`,
    );
  });

  it("ST-06 reports the error code and message of the server", async () => {
    const { api } = apiWith(() =>
      Promise.resolve(
        answer(409, { error: "conflict", message: "A profile with this name exists" }),
      ),
    );
    const result = await api.update("custom-1", { name: "Kurz" });
    expect(result).toEqual({
      ok: false,
      failure: { code: "conflict", message: "A profile with this name exists" },
    });
  });

  it("ST-06 reports a dropped request as a network failure", async () => {
    const { api } = apiWith(() => Promise.reject(new Error("offline")));
    expect(await api.remove("custom-1")).toEqual({
      ok: false,
      failure: { code: "network", message: undefined },
    });
  });

  it("ST-05 treats an answer that is not what the protocol promises as unexpected", async () => {
    const wrongBody = apiWith(() => Promise.resolve(answer(201, { nope: true })));
    const created = await wrongBody.api.create({
      deviceId: DEVICE,
      name: "x",
      baseProfileId: FACTORY,
      profile: {},
    });
    expect(created.ok).toBe(false);
    const notJson = apiWith(() =>
      Promise.resolve({ status: 200, json: () => Promise.reject(new SyntaxError("no")) }),
    );
    expect((await notJson.api.get("factory", DEVICE)).ok).toBe(false);
    const errorNotJson = apiWith(() =>
      Promise.resolve({ status: 500, json: () => Promise.reject(new SyntaxError("no")) }),
    );
    expect(await errorNotJson.api.get("factory", DEVICE)).toEqual({
      ok: false,
      failure: { code: "unexpected", message: undefined },
    });
    const errorOddBody = apiWith(() => Promise.resolve(answer(500, { what: 1 })));
    expect((await errorOddBody.api.get("factory", DEVICE)).ok).toBe(false);
  });
});
