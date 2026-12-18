import { afterEach, describe, expect, it } from "vitest";

import { EventLogEntrySchema, PatientSnapshotSchema } from "@openresus/protocol";
import type { EventLogEntry, PatientSnapshot } from "@openresus/protocol";

import { HEARTBEAT_INTERVAL_MS, TICK_INTERVAL_MS } from "../runtime/patient-session-runtime.js";
import { setupDeviceRoom } from "./device-command-fixtures.test-support.js";
import { instructorJoin } from "./fixtures.test-support.js";

import type { DeviceRoom } from "./device-command-fixtures.test-support.js";
import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const ANALYSIS_STARTED = { type: "analysisStarted", at: 8000 };
const SHOCK = { type: "defibrillate", energyJ: 200, synchronized: false, shockNumber: 1, at: 9000 };

async function command(
  room: DeviceRoom,
  body: Readonly<Record<string, unknown>>,
): Promise<unknown> {
  return room.instructor.request("instructor:command", body);
}

function entriesOf(room: DeviceRoom): readonly EventLogEntry[] {
  return room.harness.storage.eventLog
    .listBySession(room.session.sessionId)
    .map((entry) => EventLogEntrySchema.parse(entry));
}

function analysed(room: DeviceRoom): readonly EventLogEntry[] {
  return entriesOf(room).filter((entry) => entry.type === "rhythmAnalysed");
}

/** The newest snapshot the instructor has after the patient was ticked once more. */
async function latest(room: DeviceRoom): Promise<PatientSnapshot> {
  room.harness.clock.advanceBy(TICK_INTERVAL_MS);
  await room.instructor.roundTrip();
  const last = room.instructor.payloads("patient:snapshot").at(-1);
  return PatientSnapshotSchema.parse(last);
}

describe("RP-04 rhythm analysis entries written for a monitor", () => {
  it("RP-04 writes rhythmAnalysed with the source device when a monitor reports the start of an analysis", async () => {
    const room = await setupDeviceRoom(OPEN);
    room.harness.clock.advanceBy(1500);

    expect(await room.first.request("device:action", ANALYSIS_STARTED)).toEqual({ ok: true });

    const types = entriesOf(room).map((entry) => entry.type);
    expect(types.slice(-2)).toEqual(["analysisStarted", "rhythmAnalysed"]);
    expect(analysed(room)).toEqual([
      expect.objectContaining({
        source: "device",
        sessionTimeMs: 1500,
        deviceInstanceId: room.firstId,
        payload: { source: "device", deviceInstanceId: room.firstId },
      }),
    ]);
  });

  it("RP-04 writes rhythmAnalysed when a monitor reports a delivered shock", async () => {
    const room = await setupDeviceRoom(OPEN);

    expect(await room.first.request("device:action", SHOCK)).toEqual({ ok: true });

    expect(
      entriesOf(room)
        .map((entry) => entry.type)
        .slice(-2),
    ).toEqual(["defibrillate", "rhythmAnalysed"]);
    expect(analysed(room)[0]).toMatchObject({
      source: "device",
      deviceInstanceId: room.firstId,
      payload: { source: "device", deviceInstanceId: room.firstId },
    });
  });

  it("RP-04 keeps the outcome entry of an armed shock right behind the shock", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room, { type: "setRhythm", rhythmId: "vf" });
    await command(room, {
      type: "setNextShockOutcome",
      outcome: { kind: "preset", presetId: "rosc" },
    });

    await room.first.request("device:action", SHOCK);

    expect(
      entriesOf(room)
        .map((entry) => entry.type)
        .slice(-3),
    ).toEqual(["defibrillate", "shockOutcomeApplied", "rhythmAnalysed"]);
  });

  it("RP-04 writes one entry for an action that is sent again", async () => {
    const room = await setupDeviceRoom(OPEN);

    await room.first.request("device:action", ANALYSIS_STARTED);
    await room.first.request("device:action", ANALYSIS_STARTED);

    expect(analysed(room)).toHaveLength(1);
  });

  it("RP-04 writes no rhythmAnalysed for other device actions", async () => {
    const room = await setupDeviceRoom(OPEN);

    await room.first.request("device:action", { type: "powerChanged", on: true, at: 5000 });
    await room.first.request("device:action", { type: "syncChanged", on: true, at: 6000 });

    expect(analysed(room)).toEqual([]);
  });

  it("RP-04 tells the instructors about the entry", async () => {
    const room = await setupDeviceRoom(OPEN);

    await room.first.request("device:action", ANALYSIS_STARTED);

    const logged = (await room.instructor.waitForCount("event:logged", 2)).map((payload) =>
      EventLogEntrySchema.parse(payload),
    );
    expect(logged.map((entry) => entry.type)).toEqual(["analysisStarted", "rhythmAnalysed"]);
  });

  it("RP-04 does not let a device log rhythmAnalysed itself", async () => {
    const room = await setupDeviceRoom(OPEN);

    expect(
      await room.first.request("device:event", {
        seq: 0,
        sessionTimeMs: 0,
        source: "device",
        type: "rhythmAnalysed",
        payload: { source: "device", deviceInstanceId: room.firstId },
      }),
    ).toMatchObject({ ok: false, error: "unauthorized" });
    expect(analysed(room)).toEqual([]);
  });
});

describe("RP-04 rhythm analysis entries written for the instructor", () => {
  it("RP-04 recordAnalysis writes rhythmAnalysed with the source instructor and no command entry", async () => {
    const room = await setupDeviceRoom(OPEN);
    room.harness.clock.advanceBy(2500);

    expect(await command(room, { type: "recordAnalysis" })).toEqual({ ok: true });

    expect(analysed(room)).toEqual([
      expect.objectContaining({
        source: "instructor",
        sessionTimeMs: 2500,
        payload: { source: "instructor" },
      }),
    ]);
    expect(entriesOf(room).map((entry) => entry.type)).not.toContain("recordAnalysis");
    expect(analysed(room)[0]?.deviceInstanceId).toBeUndefined();
  });

  it.each(["preparation", "running", "ended"] as const)(
    "RP-04 recordAnalysis is accepted in the %s phase",
    async (phase) => {
      const room = await setupDeviceRoom(OPEN);
      if (phase !== "preparation") {
        await command(room, { type: "startRun" });
      }
      if (phase === "ended") {
        await command(room, { type: "endRun" });
      }

      expect(await command(room, { type: "recordAnalysis" })).toEqual({ ok: true });
      expect(analysed(room)).toHaveLength(1);
    },
  );

  it("RP-04 restartCycle keeps its own entry and also writes rhythmAnalysed with the source instructor", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room, { type: "startRun" });
    room.harness.clock.advanceBy(120_000);

    expect(await command(room, { type: "restartCycle" })).toEqual({ ok: true });

    expect(
      entriesOf(room)
        .map((entry) => entry.type)
        .slice(-2),
    ).toEqual(["restartCycle", "rhythmAnalysed"]);
    expect(analysed(room)[0]).toMatchObject({
      source: "instructor",
      sessionTimeMs: 120_000,
      payload: { source: "instructor" },
    });
  });

  it("RP-04 refuses a restartCycle outside the running phase and writes no analysis", async () => {
    const room = await setupDeviceRoom(OPEN);

    expect(await command(room, { type: "restartCycle" })).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect(analysed(room)).toEqual([]);
  });

  it("RP-04 does not let a device send recordAnalysis", async () => {
    const room = await setupDeviceRoom(OPEN);

    expect(
      await room.first.request("instructor:command", { type: "recordAnalysis" }),
    ).toMatchObject({ ok: false, error: "unauthorized" });
    expect(analysed(room)).toEqual([]);
  });

  it("RP-04 refuses recordAnalysis with a field", async () => {
    const room = await setupDeviceRoom(OPEN);

    expect(await command(room, { type: "recordAnalysis", source: "device" })).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
  });
});

describe("RP-05 the hemodynamic state", () => {
  it("RP-05 is unset in the first snapshot", async () => {
    const room = await setupDeviceRoom(OPEN);

    room.harness.clock.advanceBy(HEARTBEAT_INTERVAL_MS);

    expect((await latest(room)).hemodynamics).toBeNull();
  });

  it("RP-05 setHemodynamics unstable applies the vitals of rosc, sets the state and logs hemodynamicsChanged", async () => {
    const room = await setupDeviceRoom(OPEN);
    room.harness.clock.advanceBy(3000);

    expect(
      await command(room, { type: "setHemodynamics", value: "unstable", transitionMs: 0 }),
    ).toEqual({ ok: true });

    const snapshot = await latest(room);
    expect(snapshot.hemodynamics).toBe("unstable");
    expect(snapshot.vitals).toMatchObject({
      hr: 80,
      spo2: 92,
      systolic: 90,
      diastolic: 60,
      etco2: 35,
      rr: 20,
    });
    expect(snapshot.rhythm.id).toBe("sinus");
    const types = entriesOf(room).map((entry) => entry.type);
    expect(types).toContain("hemodynamicsChanged");
    expect(types).not.toContain("setHemodynamics");
    expect(types).not.toContain("applyPreset");
    expect(entriesOf(room).find((entry) => entry.type === "hemodynamicsChanged")).toMatchObject({
      source: "instructor",
      sessionTimeMs: 3000,
      payload: { value: "unstable" },
    });
  });

  it("RP-05 setHemodynamics stable returns the vitals of normal", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room, { type: "setHemodynamics", value: "unstable", transitionMs: 0 });

    await command(room, { type: "setHemodynamics", value: "stable", transitionMs: 0 });

    const snapshot = await latest(room);
    expect(snapshot.hemodynamics).toBe("stable");
    expect(snapshot.vitals).toMatchObject({ spo2: 98, systolic: 120, diastolic: 80, rr: 16 });
  });

  it("RP-05 moves the vitals over the transition", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room, { type: "setHemodynamics", value: "unstable", transitionMs: 10_000 });
    for (let elapsed = 0; elapsed < 5000; elapsed += TICK_INTERVAL_MS) {
      room.harness.clock.advanceBy(TICK_INTERVAL_MS);
    }

    const snapshot = await latest(room);

    expect(snapshot.hemodynamics).toBe("unstable");
    expect(snapshot.vitals.spo2).toBeGreaterThan(92);
    expect(snapshot.vitals.spo2).toBeLessThan(98);
  });

  it("RP-05 publishes a change of the state alone with the next tick, not only with the heartbeat", async () => {
    const room = await setupDeviceRoom(OPEN);
    const before = room.instructor.payloads("patient:snapshot").length;

    // The vitals of the starting patient are those of the state `stable`: only the state changes.
    await command(room, { type: "setHemodynamics", value: "stable", transitionMs: 0 });
    const snapshot = await latest(room);

    expect(snapshot.hemodynamics).toBe("stable");
    expect(room.instructor.payloads("patient:snapshot")).toHaveLength(before + 1);
  });

  it.each(["vf", "asystole"])(
    "RP-05 setRhythm to the non-perfusing rhythm %s unsets the state",
    async (rhythmId) => {
      const room = await setupDeviceRoom(OPEN);
      await command(room, { type: "setHemodynamics", value: "stable", transitionMs: 0 });
      expect((await latest(room)).hemodynamics).toBe("stable");

      await command(room, { type: "setRhythm", rhythmId });

      expect((await latest(room)).hemodynamics).toBeNull();
    },
  );

  it("RP-05 keeps the state through a setRhythm to a perfusing rhythm", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room, { type: "setHemodynamics", value: "unstable", transitionMs: 0 });

    await command(room, { type: "setRhythm", rhythmId: "sinus-bradycardia", keepVitals: true });

    expect((await latest(room)).hemodynamics).toBe("unstable");
  });

  it("RP-05 sends the state to a client that joins later", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room, { type: "setHemodynamics", value: "unstable", transitionMs: 0 });
    await latest(room);

    const late = await room.harness.connect();
    const result = await late.join(instructorJoin(room.session));

    expect(result).toMatchObject({ ok: true, snapshot: { hemodynamics: "unstable" } });
  });

  it.each([
    ["an unknown value", { value: "shocked", transitionMs: 0 }],
    ["no transition", { value: "stable" }],
    ["a transition above one hour", { value: "stable", transitionMs: 3_600_001 }],
  ])("RP-05 refuses setHemodynamics with %s and logs nothing", async (_label, payload) => {
    const room = await setupDeviceRoom(OPEN);

    expect(await command(room, { type: "setHemodynamics", ...payload })).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    expect(entriesOf(room).map((entry) => entry.type)).not.toContain("hemodynamicsChanged");
  });

  it("RP-05 does not let a device send setHemodynamics", async () => {
    const room = await setupDeviceRoom(OPEN);

    expect(
      await room.first.request("instructor:command", {
        type: "setHemodynamics",
        value: "stable",
        transitionMs: 0,
      }),
    ).toMatchObject({ ok: false, error: "unauthorized" });
  });
});

describe("RP-06 the rhythm rate follows the heart rate outside the rhythm's range", () => {
  it("RP-06 gives the device the rhythm rate 125 for a heart rate of 125 on a rhythm with the range 60 to 100", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room, { type: "setRhythm", rhythmId: "sinus", keepVitals: true });

    expect(
      await command(room, { type: "setVitals", vitals: { hr: 125 }, transitionMs: 0 }),
    ).toEqual({ ok: true });
    room.harness.clock.advanceBy(TICK_INTERVAL_MS);
    await room.first.roundTrip();

    const snapshot = PatientSnapshotSchema.parse(room.first.payloads("patient:snapshot").at(-1));
    expect(snapshot.rhythm).toMatchObject({ id: "sinus", rateBpm: 125 });
    expect(snapshot.rhythm.shockAdvisory.rateBpm).toBe(125);
    expect(snapshot.vitals.hr).toBe(125);
  });

  it("RP-06 still refuses a setRhythm whose own rate is outside the range", async () => {
    const room = await setupDeviceRoom(OPEN);

    expect(
      await command(room, { type: "setRhythm", rhythmId: "sinus", rateBpm: 125 }),
    ).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
  });
});
