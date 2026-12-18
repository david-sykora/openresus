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

describe("the real runtime plays drowning", () => {
  it("drowning: ventilations first, PEA with adrenaline, ROSC with lung injury, stabilised and the handover", async () => {
    const room = await beginScenario(OPEN, "drowning");
    expect(await rhythmNow(room)).toBe("pea");
    expect((await lastSnapshot(room)).vitals.temperatureC).toBe(34);

    await markMet(room, "initial-ventilations", "start-cpr", "oxygen-airway");
    expect(await action(room, "analysisStarted")).toEqual({ ok: true });
    await markMet(room, "dry-chest-pads");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "pea-als" } });
    expect(await rhythmNow(room)).toBe("pea");
    await markMet(room, "vascular-access", "core-temperature", "advanced-airway", "adrenaline");
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(115);
    await markMet(
      room,
      "confirm-rosc",
      "oxygen-titration",
      "peep-ventilation",
      "temperature-control",
    );
    expect(
      await action(room, "twelveLeadAcquired", {
        reportId: "523e4567-e89b-42d3-a456-426614174004",
        windowStartMs: 0,
        ageYears: 22,
        ageDefaulted: false,
        sex: "male",
        sexDefaulted: false,
      }),
    ).toEqual({ ok: true });
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "stabilised" } });
    expect((await lastSnapshot(room)).vitals.temperatureC).toBe(35);
    await markMet(room, "destination", "pre-alert", "reassess");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["rescued", "pea-als", "rosc", "stabilised", "handover"]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("drowning: the instructor lets VF appear, a shock of 150 J leads to the same ROSC", async () => {
    const room = await beginScenario(OPEN, "drowning");

    await markMet(room, "initial-ventilations", "start-cpr", "dry-chest-pads");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "pea-als" } });
    expect(await send(room, { type: "fireTransition", transitionIndex: 2 })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("vf-coarse");
    await markMet(room, "continue-cpr");
    await shock(room, 150);
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["rescued", "pea-als", "vf-shockable", "rosc"]);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect(await lastProgress(room)).toMatchObject({ current: { id: "rosc" } });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("drowning: five minutes without ventilation and pads end in asystole", async () => {
    const room = await beginScenario(OPEN, "drowning");

    advance(room, 300_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["rescued", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
