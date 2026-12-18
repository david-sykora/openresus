import { afterEach, describe, expect, it } from "vitest";

import { PatientSnapshotSchema } from "@openresus/protocol";
import type { CreateSessionResponse, PatientSnapshot } from "@openresus/protocol";

import { TICK_INTERVAL_MS } from "../runtime/patient-session-runtime.js";
import { FIRST_CLIENT_ID, startGatewayServer } from "./fixtures.test-support.js";
import { storedOfTypes } from "./run-record-fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";
import type { RecordRoom } from "./run-record-fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

interface PacingRoom extends RecordRoom {
  readonly device: TestClient;
}

async function openPacingRoom(): Promise<PacingRoom> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session: CreateSessionResponse = await harness.createSession();
  const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
  const instructor = await harness.joinInstructor(session);
  return { harness, session, instructor, device };
}

function command(room: PacingRoom, body: Readonly<Record<string, unknown>>): Promise<unknown> {
  return room.instructor.request("instructor:command", body);
}

/** Runs one tick of the patient and returns the newest snapshot the instructor has received. */
async function snapshotAfterTick(room: PacingRoom): Promise<PatientSnapshot> {
  room.harness.clock.advanceBy(TICK_INTERVAL_MS);
  await room.instructor.roundTrip();
  return PatientSnapshotSchema.parse(room.instructor.payloads("patient:snapshot").at(-1));
}

/** Asystole with pads on, and the device pacing at 70 ppm and 80 mA: the heart is captured. */
async function startPacingAsystole(room: PacingRoom): Promise<void> {
  await command(room, { type: "setRhythm", rhythmId: "asystole" });
  await command(room, { type: "setAttachment", attachment: "pads", value: true });
  await room.device.request("device:action", {
    type: "pacingChanged",
    on: true,
    rateBpm: 70,
    currentMa: 80,
    mode: "demand",
    paused: false,
    at: 1000,
  });
}

const PACED = { systolic: 80, diastolic: 40, spo2: 90 };

describe("setEcgPathology over the instructor socket", () => {
  const STEMI = { preset: "stemiAnteroseptal", stMm: 3.5, stage: "evolved" };

  it("accepts the command and logs it as its own entry type with the three fields as sent", async () => {
    const room = await openPacingRoom();

    expect(await command(room, { type: "setEcgPathology", ...STEMI })).toEqual({ ok: true });
    expect(
      await command(room, { type: "setEcgPathology", preset: "wellensB", stMm: null, stage: null }),
    ).toEqual({ ok: true });

    const entries = storedOfTypes(room, ["setEcgPathology"]);
    expect(entries.map((entry) => entry.source)).toEqual(["instructor", "instructor"]);
    expect(entries.map((entry) => entry.payload)).toEqual([
      STEMI,
      { preset: "wellensB", stMm: null, stage: null },
    ]);
  });

  it.each([
    ["ST below the range", { ...STEMI, stMm: 0 }],
    ["ST above the range", { ...STEMI, stMm: 10.5 }],
    ["ST off the step grid", { ...STEMI, stMm: 3.25 }],
    ["a stage for a non-STEMI preset", { preset: "nsteLateral", stMm: 1.5, stage: "acute" }],
    ["no stage for a STEMI preset", { ...STEMI, stage: null }],
    ["an ST value for a fixed preset", { preset: "wellensA", stMm: 1, stage: null }],
    ["an ST value for none", { preset: "none", stMm: 1, stage: null }],
    ["a missing stage field", { preset: "stemiAnteroseptal", stMm: 3.5 }],
  ])("refuses %s with invalidPayload and logs nothing", async (_label, fields) => {
    const room = await openPacingRoom();

    expect(await command(room, { type: "setEcgPathology", ...fields })).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });

    expect(storedOfTypes(room, ["setEcgPathology"])).toEqual([]);
  });

  it("publishes the pathology at the next tick, and a rhythm change keeps it", async () => {
    const room = await openPacingRoom();

    await command(room, { type: "setEcgPathology", ...STEMI });
    await command(room, { type: "setRhythm", rhythmId: "asystole" });
    const snapshot = await snapshotAfterTick(room);

    expect(snapshot.ecgPathology).toMatchObject({ ...STEMI, previous: { preset: "none" } });
  });
});

describe("setPacingResponse over the instructor socket", () => {
  it("PM-06 accepts the command and logs it as its own entry type with the fields that were sent", async () => {
    const room = await openPacingRoom();

    expect(await command(room, { type: "setPacingResponse", captureThresholdMa: 90 })).toEqual({
      ok: true,
    });
    expect(
      await command(room, {
        type: "setPacingResponse",
        mechanicalCapture: false,
        pacedVitals: PACED,
      }),
    ).toEqual({ ok: true });

    const entries = storedOfTypes(room, ["setPacingResponse"]);
    expect(entries.map((entry) => entry.source)).toEqual(["instructor", "instructor"]);
    expect(entries.map((entry) => entry.payload)).toEqual([
      { captureThresholdMa: 90 },
      { mechanicalCapture: false, pacedVitals: PACED },
    ]);
  });

  it.each([
    ["an empty command", {}],
    ["a threshold above 200 mA", { captureThresholdMa: 201 }],
    ["a negative threshold", { captureThresholdMa: -1 }],
    ["a non-boolean mechanicalCapture", { mechanicalCapture: "yes" }],
    ["systolic above 250", { pacedVitals: { ...PACED, systolic: 251 } }],
    ["SpO2 above 100", { pacedVitals: { ...PACED, spo2: 101 } }],
    ["paced vitals without SpO2", { pacedVitals: { systolic: 80, diastolic: 40 } }],
    ["an unknown field", { mechanicalCapture: true, rateBpm: 60 }],
  ])("PM-06 refuses %s with invalidPayload and logs nothing", async (_label, fields) => {
    const room = await openPacingRoom();

    expect(await command(room, { type: "setPacingResponse", ...fields })).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });

    expect(storedOfTypes(room, ["setPacingResponse"])).toEqual([]);
  });

  it("PM-06 publishes a snapshot with the changed field and keeps the others", async () => {
    const room = await openPacingRoom();
    const countBefore = room.instructor.payloads("patient:snapshot").length;

    await command(room, { type: "setPacingResponse", captureThresholdMa: 90 });
    const partial = await snapshotAfterTick(room);

    expect(room.instructor.payloads("patient:snapshot").length).toBe(countBefore + 1);
    expect(partial.seq).toBe(1);
    expect(partial.pacingResponse).toEqual({
      captureThresholdMa: 90,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    });

    await command(room, { type: "setPacingResponse", pacedVitals: PACED });
    const whole = await snapshotAfterTick(room);

    expect(whole.seq).toBe(2);
    expect(whole.pacingResponse).toEqual({
      captureThresholdMa: 90,
      mechanicalCapture: true,
      pacedVitals: PACED,
    });
  });

  it("PM-03 follows a change of mechanicalCapture and of the paced vitals in the next snapshots", async () => {
    const room = await openPacingRoom();
    await startPacingAsystole(room);

    const byDefault = await snapshotAfterTick(room);
    expect(byDefault.flags).toMatchObject({ pacingCaptured: true, pulsePresent: false });

    await command(room, { type: "setPacingResponse", mechanicalCapture: true });
    const captured = await snapshotAfterTick(room);
    expect(captured.flags.pulsePresent).toBe(true);
    expect(captured.vitals).toMatchObject({
      hr: 70,
      spo2: 94,
      systolic: 90,
      diastolic: 55,
      mean: 67,
    });

    await command(room, { type: "setPacingResponse", mechanicalCapture: false });
    const electrical = await snapshotAfterTick(room);
    expect(electrical.flags.pulsePresent).toBe(false);
    expect(electrical.vitals).toMatchObject({ hr: 70, spo2: null, systolic: null });

    await command(room, { type: "setPacingResponse", mechanicalCapture: true, pacedVitals: PACED });
    const changed = await snapshotAfterTick(room);
    expect(changed.flags.pulsePresent).toBe(true);
    expect(changed.vitals).toMatchObject({ spo2: 90, systolic: 80, diastolic: 40, mean: 53 });

    await command(room, {
      type: "setPacingResponse",
      pacedVitals: { systolic: 49, diastolic: 30, spo2: 90 },
    });
    const weak = await snapshotAfterTick(room);
    expect(weak.flags.pulsePresent).toBe(false);
    expect(weak.vitals).toMatchObject({ spo2: null, systolic: null });
  });
});
