import { afterEach, describe, expect, it } from "vitest";

import { setupDeviceRoom } from "./device-command-fixtures.test-support.js";

import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const SHOCK = {
  type: "defibrillate",
  energyJ: 200,
  synchronized: false,
  shockNumber: 1,
  at: 61000,
};

function deviceEntries(room: Awaited<ReturnType<typeof setupDeviceRoom>>): readonly string[] {
  return (
    room.harness.storage.eventLog
      .listBySession(room.session.sessionId)
      // The rhythmAnalysed entry that a shock also writes (RP-04) is not the action itself.
      .filter((entry) => entry.source === "device" && entry.type !== "rhythmAnalysed")
      .map((entry) => `${entry.type}@${String(entry.payload["at" as keyof typeof entry.payload])}`)
  );
}

describe("repeated device actions", () => {
  it("acknowledges a repeated action but logs it once", async () => {
    const room = await setupDeviceRoom(OPEN);
    expect(await room.first.request("device:action", SHOCK)).toEqual({ ok: true });
    expect(await room.first.request("device:action", SHOCK)).toEqual({ ok: true });
    expect(deviceEntries(room)).toEqual(["defibrillate@61000"]);
    const logged = await room.instructor.waitForCount("event:logged", 1);
    await room.instructor.roundTrip();
    expect(room.instructor.payloads("event:logged")).toHaveLength(logged.length);
  });

  it("counts a shock sent three times once", async () => {
    const room = await setupDeviceRoom(OPEN);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await room.first.request("device:action", SHOCK);
    }
    expect(deviceEntries(room)).toHaveLength(1);
  });

  it("applies an action with another at", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.first.request("device:action", SHOCK);
    await room.first.request("device:action", { ...SHOCK, at: 61001 });
    expect(deviceEntries(room)).toEqual(["defibrillate@61000", "defibrillate@61001"]);
  });

  it("applies an action with another type and the same at", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.first.request("device:action", { type: "powerChanged", on: true, at: 61000 });
    await room.first.request("device:action", SHOCK);
    expect(deviceEntries(room)).toEqual(["powerChanged@61000", "defibrillate@61000"]);
  });

  it("applies the same action of another device instance", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.first.request("device:action", SHOCK);
    await room.second.request("device:action", SHOCK);
    expect(deviceEntries(room)).toEqual(["defibrillate@61000", "defibrillate@61000"]);
  });

  it("does not remember an action the server refused", async () => {
    const room = await setupDeviceRoom(OPEN);
    expect(await room.first.request("device:action", { ...SHOCK, energyJ: 9999 })).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    expect(await room.first.request("device:action", SHOCK)).toEqual({ ok: true });
    expect(deviceEntries(room)).toEqual(["defibrillate@61000"]);
  });

  it("still ignores a repeat after a reconnect of the same device instance", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.first.request("device:action", SHOCK);
    room.first.close();
    await room.first.closed();
    const again = await room.harness.joinDevice(room.session);
    expect(await again.request("device:action", SHOCK)).toEqual({ ok: true });
    expect(deviceEntries(room)).toEqual(["defibrillate@61000"]);
  });
});
