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
import type { ScenarioRoom } from "./scenario-room.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

/** The time a pending transition needs to fire: the hold of 5 s and up to one second of the tick. */
const HOLD_MS = 7000;

/** The time of the `als-causes` phase before the hysterotomy phase comes by itself. */
const FOUR_MINUTES_MS = 240_000;

/**
 * Plays the first two phases: CPR with the uterus displaced, help called and the hysterotomy
 * prepared, then ALS until the team decides on the hysterotomy or, without a decision, the
 * hysterotomy phase comes after 4 minutes.
 */
async function reachHysterotomy(room: ScenarioRoom, decided: boolean): Promise<void> {
  await markMet(
    room,
    "start-cpr",
    "uterine-displacement",
    "call-obstetric-neonatal",
    "prepare-hysterotomy",
  );
  advance(room, HOLD_MS);
  expect(await lastProgress(room)).toMatchObject({ current: { id: "als-causes" } });
  await markMet(room, "adrenaline", "access-above-diaphragm", "early-intubation");
  if (decided) {
    await markMet(room, "hysterotomy-decision");
    advance(room, HOLD_MS);
  } else {
    advance(room, FOUR_MINUTES_MS + HOLD_MS);
  }
  expect(await lastProgress(room)).toMatchObject({ current: { id: "hysterotomy" } });
}

describe("the real runtime plays arrest-pregnancy", () => {
  it("arrest-pregnancy: displacement, help and the hysterotomy prepared, ALS, the decision, the transport, ROSC and the obstetric handover", async () => {
    const room = await beginScenario(OPEN, "arrest-pregnancy");
    expect(await rhythmNow(room)).toBe("pea");
    expect(await action(room, "analysisStarted")).toEqual({ ok: true });

    await reachHysterotomy(room, true);
    expect(await rhythmNow(room)).toBe("pea");
    await markMet(room, "transport-cpr", "pre-alert-maternal");
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(120);
    await markMet(
      room,
      "confirm-rosc",
      "keep-displacement",
      "oxygen-titration",
      "pressure-support",
    );
    expect(
      await action(room, "twelveLeadAcquired", {
        reportId: "523e4567-e89b-42d3-a456-426614174004",
        windowStartMs: 0,
        ageYears: 31,
        ageDefaulted: false,
        sex: "female",
        sexDefaulted: false,
      }),
    ).toEqual({ ok: true });
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["collapse-pea", "als-causes", "hysterotomy", "rosc", "handover"]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("arrest-pregnancy: the delivery at the scene by a qualified team brings ROSC", async () => {
    const room = await beginScenario(OPEN, "arrest-pregnancy");

    await reachHysterotomy(room, true);
    await markMet(room, "hysterotomy-scene");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["collapse-pea", "als-causes", "hysterotomy", "rosc"]);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
  });

  it("arrest-pregnancy: without a decision the hysterotomy phase comes after 4 minutes; the instructor lets VF appear, a shock of unchanged energy leads to the same ROSC", async () => {
    const room = await beginScenario(OPEN, "arrest-pregnancy");

    await reachHysterotomy(room, false);
    expect(await send(room, { type: "fireTransition", transitionIndex: 3 })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("vf-coarse");
    await markMet(room, "continue-cpr-displacement");
    await shock(room, 150);
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["collapse-pea", "als-causes", "hysterotomy", "vf", "rosc"]);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect(await lastProgress(room)).toMatchObject({ current: { id: "rosc" } });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("arrest-pregnancy: five minutes without displacement and help end in asystole", async () => {
    const room = await beginScenario(OPEN, "arrest-pregnancy");

    advance(room, 300_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["collapse-pea", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
