import { describe, expect, it } from "vitest";

import { TWELVE_LEAD_WINDOW_MS, TwelveLeadError } from "@openresus/device-sdk/twelve-lead";
import type { SignalHistory } from "@openresus/device-sdk/twelve-lead";

import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { freezeWindow } from "./acquisition.js";
import { createDeviceHistory } from "./device-history.js";

import type { DeviceHistory } from "./device-history.js";

/** A history whose `freeze` throws what a test says; the rest of the interface is not used by `freezeWindow`. */
function throwingHistory(error: Error, coveredFromMs: number | undefined): DeviceHistory {
  const history: SignalHistory = {
    applyInputs: () => undefined,
    addPacePulse: () => undefined,
    setRefractoryMs: () => undefined,
    addShock: () => undefined,
    setLeadsOff: () => undefined,
    prune: () => undefined,
    freeze: () => {
      throw error;
    },
  };
  return {
    history,
    coveredFromMs: () => coveredFromMs,
    applyPatient: () => undefined,
    applyMachine: () => undefined,
  };
}

describe("OQ-845 C3-L12-026 freezeWindow", () => {
  it("OQ-845 freezes the window from the start by the machine when the history covers it", () => {
    const history = createDeviceHistory();
    history.applyPatient(1000, monitoredPatient());

    const window = freezeWindow(history, 1000);

    expect(window?.windowStartMs).toBe(1000);
    expect(window?.signal.segments.at(-1)?.toMs).toBe(1000 + TWELVE_LEAD_WINDOW_MS);
  });

  it("OQ-845 starts at the first whole millisecond the history covers when it began later, still 10 s long", () => {
    const history = createDeviceHistory();
    history.applyPatient(6000.4, monitoredPatient());

    const window = freezeWindow(history, 1000);

    expect(window?.windowStartMs).toBe(6001);
    expect(window?.signal.segments.at(0)?.fromMs).toBe(6001);
    expect(window?.signal.segments.at(-1)?.toMs).toBe(6001 + TWELVE_LEAD_WINDOW_MS);
  });

  it("OQ-845 gives no window when the history covers nothing yet", () => {
    expect(freezeWindow(createDeviceHistory(), 1000)).toBeUndefined();
  });

  it("OQ-845 gives no window when the history was pruned past the start (WINDOW_NOT_COVERED of the history)", () => {
    const stub = throwingHistory(new TwelveLeadError("WINDOW_NOT_COVERED", "pruned"), 500);

    expect(freezeWindow(stub, 1000)).toBeUndefined();
  });

  it("OQ-845 rethrows every other TwelveLeadError and every other error: they are defects", () => {
    expect(() =>
      freezeWindow(throwingHistory(new TwelveLeadError("INVALID_RANGE", "range"), 0), 0),
    ).toThrow(TwelveLeadError);
    expect(() => freezeWindow(throwingHistory(new Error("boom"), 0), 0)).toThrow("boom");
  });
});
