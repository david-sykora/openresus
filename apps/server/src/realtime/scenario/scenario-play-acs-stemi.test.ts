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

/** The device acquires the 12-lead ECG of the patient (the content is not looked at by the scenario). */
async function twelveLead(room: ScenarioRoom): Promise<void> {
  expect(
    await action(room, "twelveLeadAcquired", {
      reportId: "723e4567-e89b-42d3-a456-426614174006",
      windowStartMs: 0,
      ageYears: 58,
      ageDefaulted: false,
      sex: "male",
      sexDefaulted: false,
    }),
  ).toEqual({ ok: true });
}

describe("the real runtime plays acs-stemi", () => {
  it("acs-stemi: the 12-lead ECG makes the diagnosis, the catheter laboratory is alerted and the patient is handed over for PCI", async () => {
    const room = await beginScenario(OPEN, "acs-stemi");
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals.hr).toBe(92);

    await markMet(room, "abcde-monitoring", "pads-precaution", "aspirin", "iv-access");
    await twelveLead(room);
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "stemi-diagnosed" } });
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(58);

    await markMet(room, "read-ecg", "nitrate", "analgesia", "oxygen-only-if-low", "pci-alert");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "treatment-transport" } });
    await markMet(room, "antithrombotics", "reperfusion-window", "transport-monitoring");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "chest-pain",
      "stemi-diagnosed",
      "treatment-transport",
      "handover",
    ]);
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("acs-stemi: the ventricular fibrillation trap, a shock, ROSC with hypotension and the same handover", async () => {
    const room = await beginScenario(OPEN, "acs-stemi");

    await twelveLead(room);
    advance(room, HOLD_MS);
    expect(await send(room, { type: "fireTransition", transitionIndex: 1 })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("vf-coarse");
    await markMet(room, "start-cpr");
    await shock(room, 150);
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(54);
    await markMet(room, "confirm-rosc", "post-rosc-care", "repeat-twelve-lead", "pci-after-arrest");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "chest-pain",
      "stemi-diagnosed",
      "vf-arrest",
      "rosc-hypotension",
      "handover",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("acs-stemi: ventricular fibrillation without a shock for five minutes ends in asystole", async () => {
    const room = await beginScenario(OPEN, "acs-stemi");

    expect(await send(room, { type: "fireTransition", transitionIndex: 1 })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect(await send(room, { type: "fireTransition", transitionIndex: 1 })).toEqual({ ok: true });
    advance(room, 300_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["chest-pain", "stemi-diagnosed", "vf-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
