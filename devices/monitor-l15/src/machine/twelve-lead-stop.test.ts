import { describe, expect, it } from "vitest";

import { send, snapshotOf } from "./harness.test-support.js";
import { pacingNow } from "./pacer-rig.test-support.js";
import { tap } from "./therapy-rig.test-support.js";
import {
  acquisitionIs,
  changePatient,
  openMenuOf,
  patientMoves,
  pressDial,
  pressTwelveLead,
  startAcquisition,
  turnDial,
  twelveLeadMachine,
  twelveLeadMessages,
  twelveLeadOf,
  withTwelveLeadCable,
} from "./twelve-lead-rig.test-support.js";

import type { ControlId } from "./events.js";
import type { Harness } from "./harness.test-support.js";
import type { AcquisitionState } from "./twelve-lead-rig.test-support.js";

/** Brings a device to the open age prompt. */
function openAgePrompt(harness: Harness): void {
  pressTwelveLead(harness);
  harness.clock.advanceBy(1000);
}

/** Brings a device to the sex prompt. */
function openSexPrompt(harness: Harness): void {
  openAgePrompt(harness);
  pressDial(harness);
}

/** Brings a device to the pause for noise. */
function pauseForNoise(harness: Harness): void {
  startAcquisition(harness);
  patientMoves(harness);
}

/** Brings a device to the analysis. */
function startAnalysis(harness: Harness): void {
  startAcquisition(harness);
  harness.clock.advanceBy(11_000);
}

/** The states in which a 12-lead that has not finished can be, and how to bring a device there. */
const UNFINISHED: readonly (readonly [AcquisitionState, (harness: Harness) => void])[] = [
  ["age.opening", pressTwelveLead],
  ["age.open", openAgePrompt],
  ["sex", openSexPrompt],
  ["acquiring", startAcquisition],
  ["noisy", pauseForNoise],
  ["analyzing", startAnalysis],
];

/** A device in a state of an unfinished 12-lead. */
function inState(state: AcquisitionState, setup: (harness: Harness) => void): Harness {
  const harness = twelveLeadMachine();
  setup(harness);
  expect(acquisitionIs(harness, state)).toBe(true);
  return harness;
}

/** Runs on and checks that the 12-lead left no record, no request and no message. */
function expectNothingLeft(harness: Harness): void {
  harness.clock.advanceBy(60_000);
  expect(harness.twelveLeadRecords).toHaveLength(0);
  expect(harness.twelveLeadOpens).toHaveLength(0);
  expect(twelveLeadMessages(harness)).toEqual([]);
}

describe("PRINT and ANALYZE stop a 12-lead (AQ17, OQ-362, OQ-363)", () => {
  it.each(UNFINISHED)(
    "L15-L12-013 AQ17 PRINT in %s shows 12-Lead Stopped for 3 s, closes the prompts, makes no record and opens the Not Implemented panel",
    (state, setup) => {
      const harness = inState(state, setup);
      tap(harness, "print");
      expect(acquisitionIs(harness, "idle")).toBe(true);
      expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
      expect(openMenuOf(harness)).toBe("notImplemented");
      harness.clock.advanceBy(2999);
      expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
      harness.clock.advanceBy(1);
      expect(twelveLeadMessages(harness)).toEqual([]);
      expectNothingLeft(harness);
    },
  );

  it.each(UNFINISHED)(
    "L15-L12-013 AQ17 X06 ANALYZE in %s stops the 12-lead and enters the AED mode",
    (state, setup) => {
      const harness = inState(state, setup);
      tap(harness, "analyze");
      expect(acquisitionIs(harness, "idle")).toBe(true);
      expect(snapshotOf(harness).context.mode).toBe("aed");
      expect(openMenuOf(harness)).toBeUndefined();
      expectNothingLeft(harness);
    },
  );

  it("L15-L12-013 PC31 PRINT keeps the pacing dialog open and does not stop the 12-lead", () => {
    const harness = pacingNow(withTwelveLeadCable());
    startAcquisition(harness);
    tap(harness, "rateUp");
    expect(snapshotOf(harness).matches({ on: { pacer: { on: { view: "dialog" } } } })).toBe(true);
    tap(harness, "print");
    expect(snapshotOf(harness).matches({ on: { pacer: { on: { view: "dialog" } } } })).toBe(true);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["acquiringTwelveLead"]);
  });

  it("L15-L12-012 OQ-372 12-LEAD pressed again in the prompts has no effect", () => {
    const harness = inState("age.open", openAgePrompt);
    turnDial(harness, 1, 3);
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "age.open")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual([]);
    expect(twelveLeadOf(harness).shownAge).toBe(52);
    harness.clock.advanceBy(29_999);
    expect(acquisitionIs(harness, "age.open")).toBe(true);
  });

  it("L15-L12-012 OQ-372 12-LEAD pressed before the age prompt opens does not move its opening", () => {
    const harness = inState("age.opening", pressTwelveLead);
    harness.clock.advanceBy(500);
    pressTwelveLead(harness);
    harness.clock.advanceBy(499);
    expect(openMenuOf(harness)).toBeUndefined();
    harness.clock.advanceBy(1);
    expect(openMenuOf(harness)).toBe("twelveLeadAge");
  });

  it("L15-L12-003 OQ-371 a 12-lead stopped after the prompts has stored age and sex: the next 12-lead skips them", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness, 70);
    tap(harness, "print");
    harness.clock.advanceBy(3000);
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(twelveLeadOf(harness)).toMatchObject({ patientAge: 70, ageEntered: true });
  });

  it("L15-L12-003 OQ-371 a 12-lead stopped in a prompt stores nothing: the next 12-lead asks again", () => {
    const harness = inState("age.open", openAgePrompt);
    turnDial(harness, 1, 3);
    tap(harness, "home");
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "age.opening")).toBe(true);
    expect(twelveLeadOf(harness).stored).toBe(false);
  });
});

describe("the ECG cable stops a 12-lead (AQ17, X19)", () => {
  it.each(UNFINISHED)(
    "L15-L12-013 AQ17 the cable disconnected in %s stops the 12-lead",
    (state, setup) => {
      const harness = inState(state, setup);
      changePatient(harness, { attachments: { ecgLeads: { set: "none", off: [] } } });
      expect(acquisitionIs(harness, "idle")).toBe(true);
      expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
      expect(openMenuOf(harness)).toBeUndefined();
      harness.clock.advanceBy(3000);
      expectNothingLeft(harness);
    },
  );

  it("L15-L12-013 OQ-362 a change to the 5-wire cable stops the 12-lead", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    changePatient(harness, { attachments: { ecgLeads: { set: "limb5", off: [] } } });
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
  });
});

describe("keys that stop only the prompts (AQ17, X16)", () => {
  const PROMPT_STATES = UNFINISHED.filter(([state]) => state.startsWith("age") || state === "sex");
  const RUNNING_STATES = UNFINISHED.filter(
    ([state]) => !state.startsWith("age") && state !== "sex",
  );

  it.each(PROMPT_STATES)("L15-L12-013 AQ17 HOME SCREEN in %s stops the 12-lead", (state, setup) => {
    const harness = inState(state, setup);
    tap(harness, "home");
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
    expect(openMenuOf(harness)).toBeUndefined();
    expectNothingLeft(harness);
  });

  it.each([
    ["options", "options"],
    ["event", "notImplemented"],
    ["eventSummary", "notImplemented"],
    ["transmit", "transmit"],
    ["cpr", "cpr"],
    ["lead", "lead"],
    ["size", "size"],
  ] as const)(
    "L15-L12-013 AQ17 X16 %s while a prompt shows stops the 12-lead and the key acts as usual",
    (control, menu) => {
      for (const [state, setup] of PROMPT_STATES) {
        const harness = inState(state, setup);
        tap(harness, control);
        // The Lead menu opens 0.1 s after the key (EC01).
        harness.clock.advanceBy(100);
        expect(acquisitionIs(harness, "idle"), `${control} in ${state}`).toBe(true);
        expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
        expect(openMenuOf(harness), `${control} in ${state}`).toBe(menu);
      }
    },
  );

  it.each(["charge", "energyUp", "energyDown", "pacer"] as const)(
    "L15-L12-013 AQ17 X16 %s in Manual mode while the age prompt shows closes the prompt and stops the 12-lead",
    (control) => {
      const harness = inState("age.open", openAgePrompt);
      tap(harness, control);
      expect(acquisitionIs(harness, "idle")).toBe(true);
      expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
      expect(openMenuOf(harness)).toBeUndefined();
    },
  );

  it.each(RUNNING_STATES)(
    "L15-L12-013 OQ-362 HOME SCREEN in %s does not stop the 12-lead",
    (state, setup) => {
      const harness = inState(state, setup);
      tap(harness, "home");
      expect(acquisitionIs(harness, state)).toBe(true);
    },
  );

  it.each<ControlId>(["options", "event", "size", "cpr"])(
    "L15-L12-013 OQ-362 %s does not stop an acquisition that runs",
    (control) => {
      const harness = twelveLeadMachine();
      startAcquisition(harness);
      tap(harness, control);
      expect(acquisitionIs(harness, "acquiring")).toBe(true);
      harness.clock.advanceBy(11_000);
      harness.clock.advanceBy(1200);
      expect(harness.twelveLeadRecords).toHaveLength(1);
    },
  );

  it("L15-L12-013 UI14 a stopped prompt starts to fade out when it closes", () => {
    const harness = inState("age.open", openAgePrompt);
    harness.clock.advanceBy(2000);
    tap(harness, "home");
    expect(twelveLeadOf(harness).fade).toEqual({ prompt: "age", sinceMs: harness.clock.now() });
  });

  it("L15-L12-013 a dial turn after the stop moves the outline of the home screen, not an age", () => {
    const harness = inState("age.open", openAgePrompt);
    tap(harness, "home");
    turnDial(harness, 1);
    expect(snapshotOf(harness).context.outline).toBe("channel1");
    expect(twelveLeadOf(harness).shownAge).toBeUndefined();
    send(harness, { type: "dial.press" });
    expect(acquisitionIs(harness, "idle")).toBe(true);
  });
});
