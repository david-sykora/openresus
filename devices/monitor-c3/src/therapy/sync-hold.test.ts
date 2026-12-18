import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import {
  finishSyncDelay,
  finishSyncWindow,
  followSyncMode,
  onSyncQrs,
  pressShockKey,
  releaseShockKey,
} from "./sync-hold.js";
import { draftOf } from "./therapy-draft.js";
import { freshTherapy } from "./therapy-model.js";

import type { TherapyInput } from "./therapy-effects.js";
import type { ManualPhase, TherapyState } from "./therapy-model.js";

const INPUT: TherapyInput = {
  nowMs: 10_000,
  setup: monitorC3FactoryProfile,
  cableConnected: true,
  padsOn: true,
  batteryLow: false,
  menuOpen: false,
  syncMode: "sync",
  ecgValid: true,
  patient: undefined,
  decisionOverride: "auto",
};

function stateIn(phase: ManualPhase, patch: Partial<TherapyState> = {}): TherapyState {
  return { ...freshTherapy(), phase, energyJ: 200, padsContact: true, ...patch };
}

describe("the steps of the sync hold outside their stage", () => {
  it("C3-SYN-009 the Shock key does nothing outside the ready stage, whatever the mode", () => {
    for (const phase of ["idle", "charging", "syncHold", "shockHold", "aborting"] as const) {
      const draft = draftOf(stateIn(phase));
      expect(pressShockKey(draft, INPUT)).toEqual(draft);
    }
  });

  it("C3-SYN-009 SY13 the release changes nothing outside the holds, and not once the QRS has come", () => {
    for (const phase of ["idle", "charging", "ready", "aborting"] as const) {
      const draft = draftOf(stateIn(phase));
      expect(releaseShockKey(draft)).toEqual(draft);
    }
    const releasing = draftOf(stateIn("syncHold", { syncReleasing: true }));
    expect(releaseShockKey(releasing)).toEqual(releasing);
  });

  it("C3-SYN-008 a QRS without a valid ECG on channel 1 does not start the shock", () => {
    const draft = draftOf(stateIn("syncHold"));
    expect(onSyncQrs(draft, { ...INPUT, ecgValid: false })).toEqual(draft);
  });

  it("C3-SYN-009 a QRS outside the sync hold, and a second QRS in the 15 ms, change nothing", () => {
    for (const state of [stateIn("ready"), stateIn("syncHold", { syncReleasing: true })]) {
      const draft = draftOf(state);
      expect(onSyncQrs(draft, INPUT)).toEqual(draft);
    }
  });

  it("C3-SYN-009 the end of the 15 ms delivers only a hold whose QRS has come", () => {
    const waiting = draftOf(stateIn("syncHold"));
    expect(finishSyncDelay(waiting, INPUT)).toEqual(waiting);
    const ready = draftOf(stateIn("ready", { syncReleasing: true }));
    expect(finishSyncDelay(ready, INPUT)).toEqual(ready);
  });

  it("C3-SYN-011 the end of the window delivers only an Auto Sync hold that waits for a QRS", () => {
    const waiting = draftOf(stateIn("syncHold"));
    expect(finishSyncWindow(waiting, INPUT)).toEqual(waiting);
    const releasing = draftOf(stateIn("syncHold", { syncReleasing: true }));
    expect(finishSyncWindow(releasing, { ...INPUT, syncMode: "autoSync" })).toEqual(releasing);
    const ready = draftOf(stateIn("ready"));
    expect(finishSyncWindow(ready, { ...INPUT, syncMode: "autoSync" })).toEqual(ready);
  });

  it("C3-SYN-014 OQ-801 a mode applied outside a hold that waits for a QRS changes nothing", () => {
    for (const state of [
      stateIn("ready"),
      stateIn("shockHold"),
      stateIn("syncHold", { syncReleasing: true }),
    ]) {
      const draft = draftOf(state);
      for (const mode of ["async", "sync", "autoSync"] as const) {
        expect(followSyncMode(draft, mode)).toEqual(draft);
      }
    }
  });
});
