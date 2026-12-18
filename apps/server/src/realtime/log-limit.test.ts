import { afterEach, describe, expect, it } from "vitest";

import { SessionTimeMsSchema } from "@openresus/protocol";

import { setupDeviceRoom } from "./device-command-fixtures.test-support.js";
import { sessionStartedEntry } from "./event-entry.js";
import { MAX_LOG_ENTRIES } from "./record-entry.js";

import type { DeviceRoom } from "./device-command-fixtures.test-support.js";
import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const MARK = {
  seq: 0,
  sessionTimeMs: 5,
  source: "device",
  type: "eventMarked",
  payload: { eventKey: "ready", at: 5 },
};

/** Fills the session's log up to the limit in one transaction. */
function fillLog(room: DeviceRoom): void {
  const { eventLog } = room.harness.storage;
  const { sessionId } = room.session;
  const filler = sessionStartedEntry(SessionTimeMsSchema.parse(0));
  room.harness.storage.transaction(() => {
    for (let seq = eventLog.latestSeq(sessionId); seq < MAX_LOG_ENTRIES; seq += 1) {
      eventLog.append(sessionId, filler);
    }
  });
}

describe("size of a session's log", () => {
  it("refuses the actions and events of devices once the log holds 50 000 entries", async () => {
    const room = await setupDeviceRoom(OPEN);
    expect(MAX_LOG_ENTRIES).toBe(50_000);
    fillLog(room);
    const full = { ok: false, error: "conflict", message: "The session log is full" };
    expect(await room.first.request("device:event", MARK)).toEqual(full);
    expect(
      await room.first.request("device:action", {
        type: "defibrillate",
        energyJ: 150,
        synchronized: false,
        shockNumber: 1,
        at: 10,
      }),
    ).toEqual(full);
    expect(room.harness.storage.eventLog.latestSeq(room.session.sessionId)).toBe(MAX_LOG_ENTRIES);
  });

  it("refuses the instructor commands that log an entry once the log is full", async () => {
    const room = await setupDeviceRoom(OPEN);
    const send = (command: Readonly<Record<string, unknown>>): Promise<unknown> =>
      room.instructor.request("instructor:command", command);
    expect(await send({ type: "recordEvent", catalogueItemId: "adrenaline" })).toEqual({
      ok: true,
    });
    fillLog(room);
    const full = { ok: false, error: "conflict", message: "The session log is full" };
    expect(await send({ type: "recordEvent", catalogueItemId: "adrenaline" })).toEqual(full);
    expect(await send({ type: "selectScenario", scenarioId: "als-adult" })).toEqual(full);
    expect(room.harness.storage.eventLog.latestSeq(room.session.sessionId)).toBe(MAX_LOG_ENTRIES);
  });

  it("still lets the instructor end a session whose log is full", async () => {
    const room = await setupDeviceRoom(OPEN);
    fillLog(room);
    expect(await room.instructor.request("instructor:command", { type: "endSession" })).toEqual({
      ok: true,
    });
  });
});
