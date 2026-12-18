import { describe, expect, it } from "vitest";

import { TwelveLeadError } from "@openresus/device-sdk/twelve-lead";
import type {
  SignalHistory,
  TwelveLeadPublication,
  TwelveLeadSignal,
} from "@openresus/device-sdk/twelve-lead";
import { DeviceInstanceIdSchema } from "@openresus/protocol";
import type { DeviceAction } from "@openresus/protocol";

import {
  completeTwelveLead,
  startAcquisition,
  twelveLeadMachine,
} from "../machine/twelve-lead-rig.test-support.js";
import { freezeWindow, startTwelveLeadRecords } from "./acquisition.js";
import { createDeviceHistory } from "./device-history.js";

import type { DeviceHistory } from "./device-history.js";

const DEVICE_INSTANCE_ID = DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077");

/** A history that does nothing and freezes with a function the test gives. */
function fakeHistory(
  freeze: (windowStartMs: number) => TwelveLeadSignal,
  coveredFromMs: number | undefined,
): DeviceHistory {
  const signalHistory: SignalHistory = {
    applyInputs: () => undefined,
    addPacePulse: () => undefined,
    setRefractoryMs: () => undefined,
    addShock: () => undefined,
    setLeadsOff: () => undefined,
    prune: () => undefined,
    freeze,
  };
  return {
    current: () => signalHistory,
    coveredFromMs: () => coveredFromMs,
    applyPatient: () => undefined,
    applyMachine: () => undefined,
  };
}

/** A frozen signal without segments, for the tests that look at the start of the window only. */
const EMPTY_SIGNAL: TwelveLeadSignal = {
  segments: [],
  pulses: [],
  shockTimesMs: [],
  leadsOff: [],
  mainsHz: 60,
  cprRateCpm: 0,
  motionIntensity: 0,
  mainsAmplitudeMv: 0,
};

function noCoverage(windowStartMs: number): TwelveLeadSignal {
  throw new TwelveLeadError("WINDOW_NOT_COVERED", `Nothing covers ${String(windowStartMs)} ms`);
}

function brokenHistory(): TwelveLeadSignal {
  throw new Error("The history is broken");
}

/** A device that runs a 12-lead over a given history, and what the host received. */
interface RunningDevice {
  readonly publication: TwelveLeadPublication;
  readonly sent: DeviceAction[];
  /** Runs a whole 12-lead and the second after it. */
  readonly run: () => void;
}

/** A device that runs a 12-lead whose history is the given one. */
function twelveLeadWith(history: DeviceHistory): RunningDevice {
  const harness = twelveLeadMachine();
  const sent: DeviceAction[] = [];
  const publication = startTwelveLeadRecords({
    actor: harness.actor,
    context: { deviceInstanceId: DEVICE_INSTANCE_ID, sendAction: (action) => sent.push(action) },
    history,
  });
  return {
    publication,
    sent,
    run: (): void => {
      startAcquisition(harness);
      completeTwelveLead(harness);
      harness.clock.advanceBy(1000);
    },
  };
}

describe("startTwelveLeadRecords", () => {
  it("L15-L12-015 OQ-369 a history that covers nothing yet leaves no record, no action and no request", () => {
    const device = twelveLeadWith(createDeviceHistory(60));
    device.run();
    expect(device.publication.records()).toEqual([]);
    expect(device.publication.openRequest()).toBeUndefined();
    expect(device.sent).toEqual([]);
  });

  it("L15-L12-015 OQ-369 a history that cannot freeze the window leaves no record, no action and no request", () => {
    const device = twelveLeadWith(fakeHistory(noCoverage, 0));
    device.run();
    expect(device.publication.records()).toEqual([]);
    expect(device.publication.openRequest()).toBeUndefined();
    expect(device.sent).toEqual([]);
  });

  it("L15-L12-015 OQ-369 a fractional start of the history rounds up to a whole millisecond", () => {
    const requested: number[] = [];
    const device = twelveLeadWith(
      fakeHistory((windowStartMs) => {
        requested.push(windowStartMs);
        return noCoverage(windowStartMs);
      }, 20_000.4),
    );
    device.run();
    expect(requested).toEqual([20_001]);
  });
});

describe("freezeWindow", () => {
  it("L15-L12-015 OQ-369 starts at the start of the history when that began later than the window, else where the machine says", () => {
    const requested: number[] = [];
    const history = fakeHistory((windowStartMs) => {
      requested.push(windowStartMs);
      return EMPTY_SIGNAL;
    }, 9000);
    expect(freezeWindow(history, 4000)).toEqual({ windowStartMs: 9000, signal: EMPTY_SIGNAL });
    expect(freezeWindow(history, 9000)).toEqual({ windowStartMs: 9000, signal: EMPTY_SIGNAL });
    expect(freezeWindow(history, 12_000)).toEqual({ windowStartMs: 12_000, signal: EMPTY_SIGNAL });
    expect(requested).toEqual([9000, 9000, 12_000]);
  });

  it("L15-L12-015 OQ-369 rethrows every error but a window that is not covered", () => {
    expect(() => freezeWindow(fakeHistory(brokenHistory, 0), 0)).toThrow("The history is broken");
  });
});
