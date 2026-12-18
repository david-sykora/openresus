import { afterEach, describe, expect, it } from "vitest";

import { ERROR_LEVEL, loggedAt } from "../fixtures.test-support.js";
import { send } from "../run-record-fixtures.test-support.js";
import {
  action,
  advance,
  beginScenario,
  lastProgress,
  lastSnapshot,
  markMet,
  pathOf,
  rhythmNow,
} from "./scenario-room.test-support.js";

import type { GatewayHarness } from "../fixtures.test-support.js";
import type { ScenarioRoom } from "./scenario-room.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

/** The time a pending transition needs to fire: the hold of 5 s and up to one second of the tick. */
const HOLD_MS = 7000;

/**
 * The team paces the patient: the instructor attaches the pads, the device switches pacing on at
 * 70/min with a current above the capture threshold of the patient (70 mA), and the next snapshot
 * of the patient makes the server write `pacingCaptureChanged` with `captured: true`.
 */
async function pace(room: ScenarioRoom): Promise<void> {
  expect(
    await send(room, { type: "setAttachment", attachment: "pads", value: true }),
  ).toMatchObject({ ok: true });
  expect(
    await action(room, "pacingChanged", {
      on: true,
      rateBpm: 70,
      currentMa: 80,
      mode: "demand",
      paused: false,
    }),
  ).toEqual({ ok: true });
}

describe("the real runtime plays bradycardia-pacing", () => {
  it("bradycardia-pacing: no atropine, pacing captures on the device, the patient stabilises and is handed over", async () => {
    const room = await beginScenario(OPEN, "bradycardia-pacing");
    expect(await rhythmNow(room)).toBe("av-block-3");
    expect((await lastSnapshot(room)).vitals.hr).toBe(32);

    await markMet(room, "adverse-features", "oxygen-if-hypoxic", "iv-access");
    expect(
      await action(room, "twelveLeadAcquired", {
        reportId: "623e4567-e89b-42d3-a456-426614174005",
        windowStartMs: 0,
        ageYears: 74,
        ageDefaulted: false,
        sex: "male",
        sexDefaulted: false,
      }),
    ).toEqual({ ok: true });
    await markMet(room, "no-atropine", "pacing-decision");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "pacing-preparation" } });
    expect(await rhythmNow(room)).toBe("av-block-3");
    expect((await lastSnapshot(room)).vitals.hr).toBe(30);

    await markMet(
      room,
      "risk-of-asystole",
      "second-line-drug",
      "analgesia-sedation",
      "prepare-pacing",
    );
    await pace(room);
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "pacing-capture" } });
    expect(await rhythmNow(room)).toBe("av-block-3");
    expect(await lastSnapshot(room)).toMatchObject({
      vitals: { hr: 70 },
      flags: { pacingCaptured: true },
    });

    await markMet(room, "mechanical-capture", "output-margin", "reassess-after-capture");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "stabilised" } });
    await markMet(room, "cause-search", "pacing-centre-alert", "transport-on-pacer");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "unstable-bradycardia",
      "pacing-preparation",
      "pacing-capture",
      "stabilised",
      "handover",
    ]);
    expect(await rhythmNow(room)).toBe("av-block-3");
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("bradycardia-pacing: pacing that captures in the first phase skips the preparation phase", async () => {
    const room = await beginScenario(OPEN, "bradycardia-pacing");

    await pace(room);
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["unstable-bradycardia", "pacing-capture"]);
    expect(await rhythmNow(room)).toBe("av-block-3");
    expect(await lastSnapshot(room)).toMatchObject({
      vitals: { hr: 70 },
      flags: { pacingCaptured: true },
    });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("SC-OQ-51 bradycardia-pacing: the pressure falls to that of the block when pacing stops capturing", async () => {
    const room = await beginScenario(OPEN, "bradycardia-pacing");

    await pace(room);
    advance(room, HOLD_MS);
    expect(pathOf(room)).toEqual(["unstable-bradycardia", "pacing-capture"]);
    expect(await lastSnapshot(room)).toMatchObject({
      vitals: { systolic: 104, diastolic: 62, spo2: 96 },
      flags: { pacingCaptured: true },
    });

    expect(
      await action(room, "pacingChanged", {
        on: false,
        rateBpm: 70,
        currentMa: 80,
        mode: "demand",
        paused: false,
      }),
    ).toEqual({ ok: true });
    advance(room, HOLD_MS);

    expect(await lastSnapshot(room)).toMatchObject({
      vitals: { hr: 32, systolic: 72, diastolic: 40, spo2: 93 },
      flags: { pacingCaptured: false },
    });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("bradycardia-pacing: eight minutes without effective treatment end in asystole", async () => {
    const room = await beginScenario(OPEN, "bradycardia-pacing");

    advance(room, 480_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["unstable-bradycardia", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
