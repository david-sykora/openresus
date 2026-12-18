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
  shock,
} from "./scenario-room.test-support.js";

import type { GatewayHarness } from "../fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

/** The time a pending transition needs to fire: the hold of 5 s and up to one second of the tick. */
const HOLD_MS = 7000;

describe("the real runtime plays hypothermic-arrest", () => {
  it("hypothermic-arrest: three shocks and one adrenaline below 30 °C, the ECLS transport, 30 °C, a shock, ROSC and the handover", async () => {
    const room = await beginScenario(OPEN, "hypothermic-arrest");
    expect(await rhythmNow(room)).toBe("vf-coarse");

    await markMet(room, "signs-of-life", "start-cpr", "core-temperature");
    await shock(room, 150);
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "vf-below-thirty" } });
    await markMet(
      room,
      "second-shock",
      "third-shock",
      "adrenaline-once",
      "withhold-amiodarone",
      "pause-shocks",
    );
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "transport-decision" } });
    await markMet(room, "ecls-alert", "continuous-cpr");
    expect(await send(room, { type: "fireTransition", transitionIndex: 1 })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("vf-coarse");
    await markMet(room, "adrenaline-doubled", "amiodarone");
    await shock(room, 200);
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(48);
    await markMet(
      room,
      "confirm-rosc",
      "continue-rewarming",
      "ventilation-targets",
      "tolerate-bradycardia",
    );
    expect(
      await action(room, "twelveLeadAcquired", {
        reportId: "523e4567-e89b-42d3-a456-426614174004",
        windowStartMs: 0,
        ageYears: 45,
        ageDefaulted: false,
        sex: "male",
        sexDefaulted: false,
      }),
    ).toEqual({ ok: true });
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "found-in-vf",
      "vf-below-thirty",
      "transport-decision",
      "vf-above-thirty",
      "rosc",
      "handover",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("hypothermic-arrest: all transport tasks done hands the patient over in arrest, still in VF", async () => {
    const room = await beginScenario(OPEN, "hypothermic-arrest");

    await shock(room, 150);
    advance(room, HOLD_MS);
    await markMet(room, "third-shock", "adrenaline-once", "withhold-amiodarone", "pause-shocks");
    advance(room, HOLD_MS);
    await markMet(room, "ecls-alert", "continuous-cpr", "horizontal-move", "prognosis-data");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "found-in-vf",
      "vf-below-thirty",
      "transport-decision",
      "ecls-handover",
    ]);
    expect(await rhythmNow(room)).toBe("vf-fine");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("hypothermic-arrest: five minutes without a shock end in asystole", async () => {
    const room = await beginScenario(OPEN, "hypothermic-arrest");

    advance(room, 300_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["found-in-vf", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
