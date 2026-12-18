import { afterEach, describe, expect, it, vi } from "vitest";

import {
  startGatewayServer,
  FIRST_CLIENT_ID,
  loggedAt,
  WARN_LEVEL,
} from "./fixtures.test-support.js";

import type { GatewayHarness } from "./fixtures.test-support.js";

// A device model that may send only one action type, to test what a model must not send.
vi.mock("@openresus/protocol", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, ALLOWED_DEVICE_ACTIONS: { "monitor-l15": ["powerChanged"] } };
});

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const DEFIBRILLATE = {
  type: "defibrillate",
  energyJ: 150,
  synchronized: false,
  shockNumber: 1,
  at: 10,
};
const POWER_ON = { type: "powerChanged", on: true, at: 10 };

describe("device actions that the model does not allow", () => {
  it("refuses a valid action type that the device model may not send", async () => {
    const harness = await startGatewayServer();
    OPEN.push(harness);
    const session = await harness.createSession();
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    expect(await device.request("device:action", DEFIBRILLATE)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    expect(await device.request("device:action", POWER_ON)).toEqual({ ok: true });
    expect(harness.storage.eventLog.listBySession(session.sessionId)).toHaveLength(2); // the sessionStarted entry of the join and the accepted action
    expect(loggedAt(harness, WARN_LEVEL)).toEqual([
      expect.objectContaining({ event: "device:action", error: "unauthorized", role: "device" }),
    ]);
  });

  it("refuses a device:event of a type the device model may not send", async () => {
    const harness = await startGatewayServer();
    OPEN.push(harness);
    const session = await harness.createSession();
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    const { type, ...payload } = DEFIBRILLATE;
    const entry = { seq: 0, sessionTimeMs: 10, source: "device", type, payload };
    expect(await device.request("device:event", entry)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
  });
});
