import { afterEach, describe, expect, it } from "vitest";

import {
  DeviceConditionsEnvelopeSchema,
  EventHistoryResponseSchema,
  EventLogEntrySchema,
  PatientTrendsSchema,
  SessionStateSchema,
} from "@openresus/protocol";
import type { CreateSessionResponse, EventLogEntry } from "@openresus/protocol";

import { deriveDeviceInstanceId } from "./device-instance-id.js";
import {
  FIRST_CLIENT_ID,
  SECOND_CLIENT_ID,
  TEST_DEVICE_ID,
  instructorJoin,
  startGatewayServer,
} from "./fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

async function pageThroughHistory(
  harness: GatewayHarness,
  session: CreateSessionResponse,
  limit: number,
): Promise<readonly EventLogEntry[]> {
  const entries: EventLogEntry[] = [];
  let afterSeq: number | null = 0;
  while (afterSeq !== null) {
    const response = await harness.app.inject({
      method: "GET",
      url: `/api/sessions/${session.sessionId}/events?afterSeq=${String(afterSeq)}&limit=${String(limit)}`,
      headers: { authorization: `Bearer ${session.instructorToken}` },
    });
    expect(response.statusCode).toBe(200);
    const page = EventHistoryResponseSchema.parse(JSON.parse(response.body));
    entries.push(...page.entries);
    afterSeq = page.nextAfterSeq;
  }
  return entries;
}

describe("an instructor that joins again", () => {
  it("SO-04 gets the state, statuses, conditions and trends, and pages the history it saw live", async () => {
    const harness = await startGatewayServer();
    OPEN.push(harness);
    const session = await harness.createSession();
    const instructor = await harness.joinInstructor(session);
    const first = await harness.joinDevice(session, FIRST_CLIENT_ID);
    await harness.joinDevice(session, SECOND_CLIENT_ID);
    const firstId = deriveDeviceInstanceId(session.sessionId, FIRST_CLIENT_ID, TEST_DEVICE_ID);
    const secondId = deriveDeviceInstanceId(session.sessionId, SECOND_CLIENT_ID, TEST_DEVICE_ID);

    const send = (payload: object): Promise<unknown> =>
      instructor.request("instructor:command", payload);
    harness.clock.advanceBy(4000);
    await send({ type: "startRun" });
    await send({ type: "setDeviceLabel", deviceInstanceId: firstId, label: "Bed 2" });
    await send({ type: "setBattery", deviceInstanceId: firstId, well: 1, levelPercent: 30 });
    await send({ type: "setTherapyCable", deviceInstanceId: secondId, connected: false });
    await send({ type: "setNextAnalysisOverride", decision: "shock" });
    await send({ type: "setVitals", vitals: { hr: 0 }, transitionMs: 42_000 });
    await first.request("device:status", {
      deviceInstanceId: firstId,
      deviceId: TEST_DEVICE_ID,
      status: { powered: true, setupProfileId: "factory" },
    });
    await first.request("device:action", { type: "powerChanged", on: true, at: 4500 });
    await first.roundTrip();
    await instructor.roundTrip();
    const live = instructor
      .payloads("event:logged")
      .map((payload) => EventLogEntrySchema.parse(payload));

    instructor.close();
    await instructor.closed();
    const again: TestClient = await harness.connect();
    const order: string[] = [];
    again.socket.onAny((event: string) => order.push(event));
    expect(await again.join(instructorJoin(session))).toMatchObject({ ok: true });
    await again.roundTrip();

    expect(order.filter((event) => event !== "event:logged")).toEqual([
      "session:state",
      "device:status",
      "device:conditions",
      "device:conditions",
      "patient:trends",
      "shock:state",
    ]);
    const state = SessionStateSchema.parse(again.payloads("session:state")[0]);
    expect(state.run).toMatchObject({ phase: "running", startedAtMs: 4000 });
    expect(state.nextAnalysisOverride).toBe("shock");
    expect(state.devices.map((device) => [device.deviceInstanceId, device.label])).toEqual([
      [firstId, "Bed 2"],
      [secondId, null],
    ]);
    expect(again.payloads("device:status")).toEqual([
      {
        deviceInstanceId: firstId,
        deviceId: TEST_DEVICE_ID,
        status: { powered: true, setupProfileId: "factory" },
      },
    ]);
    expect(
      again.payloads("device:conditions").map((p) => DeviceConditionsEnvelopeSchema.parse(p)),
    ).toEqual([
      { deviceInstanceId: firstId, deviceId: TEST_DEVICE_ID, conditions: { well1: 30 } },
      { deviceInstanceId: secondId, deviceId: TEST_DEVICE_ID, conditions: { therapyCable: false } },
    ]);
    expect(again.payloads("patient:trends").map((p) => PatientTrendsSchema.parse(p))).toEqual([
      { trends: [{ vital: "hr", to: 0, endsAtMs: 46_000 }] },
    ]);

    const paged = await pageThroughHistory(harness, session, 2);
    expect(paged).toEqual(live);
    expect(paged).toEqual(harness.storage.eventLog.listBySession(session.sessionId));
  });
});
