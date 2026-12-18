import { describe, expect, it } from "vitest";

import {
  BOOT_MS,
  holdOnToPowerOff,
  profileWith,
  snapshotOf,
  tapOn,
} from "./harness.test-support.js";
import {
  acquisitionIs,
  completeTwelveLead,
  openMenuOf,
  pressDial,
  pressTwelveLead,
  startAcquisition,
  turnDial,
  twelveLeadMachine,
  twelveLeadOf,
} from "./twelve-lead-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** A device whose age prompt is open. */
function agePromptOpen(options = {}): Harness {
  const harness = twelveLeadMachine({}, options);
  pressTwelveLead(harness);
  harness.clock.advanceBy(1000);
  return harness;
}

/** A device whose sex prompt is open after an age of 50. */
function sexPromptOpen(): Harness {
  const harness = agePromptOpen();
  turnDial(harness, 1);
  pressDial(harness);
  return harness;
}

describe("the age prompt (AQ03, AQ05, AQ06)", () => {
  it("L15-L12-003 AQ03 opens 999 ms after the press not yet and at 1000 ms with the cell showing ---", () => {
    const harness = twelveLeadMachine();
    pressTwelveLead(harness);
    harness.clock.advanceBy(999);
    expect(openMenuOf(harness)).toBeUndefined();
    harness.clock.advanceBy(1);
    expect(openMenuOf(harness)).toBe("twelveLeadAge");
    expect(twelveLeadOf(harness).shownAge).toBeUndefined();
  });

  it("L15-L12-003 AQ05 OQ-080 the first detent clockwise shows 50 and each further detent adds 1", () => {
    const harness = agePromptOpen();
    turnDial(harness, 1);
    expect(twelveLeadOf(harness).shownAge).toBe(50);
    turnDial(harness, 1, 12);
    expect(twelveLeadOf(harness).shownAge).toBe(62);
  });

  it("L15-L12-003 AQ05 OQ-080 the first detent counter-clockwise shows 50 and each further detent takes 1 off", () => {
    const harness = agePromptOpen();
    turnDial(harness, -1);
    expect(twelveLeadOf(harness).shownAge).toBe(50);
    turnDial(harness, -1);
    expect(twelveLeadOf(harness).shownAge).toBe(49);
  });

  it("L15-L12-003 AQ05 OQ-080 the age stops at 120 (max) and at 0 (min)", () => {
    const harness = agePromptOpen();
    turnDial(harness, 1, 1 + 69);
    expect(twelveLeadOf(harness).shownAge).toBe(119);
    turnDial(harness, 1);
    expect(twelveLeadOf(harness).shownAge).toBe(120);
    turnDial(harness, 1);
    expect(twelveLeadOf(harness).shownAge).toBe(120);
    turnDial(harness, -1, 119);
    expect(twelveLeadOf(harness).shownAge).toBe(1);
    turnDial(harness, -1);
    expect(twelveLeadOf(harness).shownAge).toBe(0);
    turnDial(harness, -1);
    expect(twelveLeadOf(harness).shownAge).toBe(0);
  });

  it("L15-L12-003 AQ06 a press accepts the shown age as entered and opens the sex prompt", () => {
    const harness = agePromptOpen();
    turnDial(harness, 1, 13);
    pressDial(harness);
    expect(twelveLeadOf(harness)).toMatchObject({ patientAge: 62, ageEntered: true });
    expect(acquisitionIs(harness, "sex")).toBe(true);
    expect(openMenuOf(harness)).toBe("twelveLeadSex");
  });

  it("L15-L12-003 AQ06 OQ-366 a press on --- takes 50 years marked as default", () => {
    const harness = agePromptOpen();
    pressDial(harness);
    expect(twelveLeadOf(harness)).toMatchObject({ patientAge: 50, ageEntered: false });
    expect(acquisitionIs(harness, "sex")).toBe(true);
  });

  it("L15-L12-003 AQ05 a turn before the prompt opens does not change the age", () => {
    const harness = twelveLeadMachine();
    pressTwelveLead(harness);
    harness.clock.advanceBy(500);
    turnDial(harness, 1);
    expect(twelveLeadOf(harness).shownAge).toBeUndefined();
    harness.clock.advanceBy(500);
    expect(twelveLeadOf(harness).shownAge).toBeUndefined();
  });

  it("L15-L12-003 UI14 AQ07 the 30 s timeout accepts the shown value: 29.999 s keeps the prompt, 30 s opens the sex prompt", () => {
    const harness = agePromptOpen();
    turnDial(harness, 1, 21);
    harness.clock.advanceBy(29_999);
    expect(openMenuOf(harness)).toBe("twelveLeadAge");
    harness.clock.advanceBy(1);
    expect(twelveLeadOf(harness)).toMatchObject({ patientAge: 70, ageEntered: true });
    expect(openMenuOf(harness)).toBe("twelveLeadSex");
  });

  it("L15-L12-003 UI14 AQ07 OQ-191 the timeout on --- takes 50 years marked as default", () => {
    const harness = agePromptOpen();
    harness.clock.advanceBy(30_000);
    expect(twelveLeadOf(harness)).toMatchObject({ patientAge: 50, ageEntered: false });
    expect(acquisitionIs(harness, "sex")).toBe(true);
  });

  it("L15-L12-003 AQ05 a turn of the dial starts the 30 s again", () => {
    const harness = agePromptOpen();
    harness.clock.advanceBy(20_000);
    turnDial(harness, 1);
    harness.clock.advanceBy(29_999);
    expect(openMenuOf(harness)).toBe("twelveLeadAge");
    harness.clock.advanceBy(1);
    expect(openMenuOf(harness)).toBe("twelveLeadSex");
  });

  it("L15-L12-003 L15-SCR-052 the timeout is 30 s whatever the menu timeout of the setup says", () => {
    const harness = agePromptOpen({ setup: profileWith({ menuTimeoutS: 5 }) });
    harness.clock.advanceBy(29_999);
    expect(openMenuOf(harness)).toBe("twelveLeadAge");
    harness.clock.advanceBy(1);
    expect(openMenuOf(harness)).toBe("twelveLeadSex");
  });

  it("L15-L12-003 UI14 the prompt records when it began to fade in and, when it closes, when it began to fade out", () => {
    const harness = twelveLeadMachine();
    pressTwelveLead(harness);
    harness.clock.advanceBy(1000);
    const openedAt = harness.clock.now();
    expect(twelveLeadOf(harness).promptSinceMs).toBe(openedAt);
    harness.clock.advanceBy(2000);
    pressDial(harness);
    expect(twelveLeadOf(harness).fade).toEqual({ prompt: "age", sinceMs: openedAt + 2000 });
    expect(twelveLeadOf(harness).promptSinceMs).toBe(openedAt + 2000);
  });
});

describe("the sex prompt (AQ08, AQ09)", () => {
  it("L15-L12-003 AQ08 shows --- at opening; the first detent gives Female", () => {
    const harness = sexPromptOpen();
    expect(twelveLeadOf(harness).shownSex).toBeUndefined();
    turnDial(harness, 1);
    expect(twelveLeadOf(harness).shownSex).toBe("female");
  });

  it("L15-L12-003 AQ08 OQ-368 the first detent counter-clockwise gives Female too", () => {
    const harness = sexPromptOpen();
    turnDial(harness, -1);
    expect(twelveLeadOf(harness).shownSex).toBe("female");
  });

  it("L15-L12-003 AQ08 OQ-368 each further detent in either direction changes between Female and Male, and --- does not return", () => {
    const harness = sexPromptOpen();
    turnDial(harness, 1, 2);
    expect(twelveLeadOf(harness).shownSex).toBe("male");
    turnDial(harness, 1);
    expect(twelveLeadOf(harness).shownSex).toBe("female");
    turnDial(harness, -1);
    expect(twelveLeadOf(harness).shownSex).toBe("male");
    turnDial(harness, -1);
    expect(twelveLeadOf(harness).shownSex).toBe("female");
  });

  it("L15-L12-003 AQ09 a press accepts the sex as entered and starts the acquisition", () => {
    const harness = sexPromptOpen();
    turnDial(harness, 1);
    pressDial(harness);
    expect(twelveLeadOf(harness)).toMatchObject({ patientSex: "female", sexEntered: true });
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(openMenuOf(harness)).toBeUndefined();
  });

  it("L15-L12-003 AQ09 OQ-366 a press on --- takes male marked as default", () => {
    const harness = sexPromptOpen();
    pressDial(harness);
    expect(twelveLeadOf(harness)).toMatchObject({ patientSex: "male", sexEntered: false });
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
  });

  it("L15-L12-003 UI14 AQ07 the 30 s timeout accepts the shown sex: 29.999 s keeps the prompt, 30 s starts the acquisition", () => {
    const harness = sexPromptOpen();
    turnDial(harness, 1, 2);
    harness.clock.advanceBy(29_999);
    expect(openMenuOf(harness)).toBe("twelveLeadSex");
    harness.clock.advanceBy(1);
    expect(twelveLeadOf(harness)).toMatchObject({ patientSex: "male", sexEntered: true });
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
  });

  it("L15-L12-003 UI14 AQ07 OQ-191 the timeout on --- takes male marked as default", () => {
    const harness = sexPromptOpen();
    harness.clock.advanceBy(30_000);
    expect(twelveLeadOf(harness)).toMatchObject({ patientSex: "male", sexEntered: false });
  });

  it("L15-L12-003 UI14 the age prompt fades out while the sex prompt fades in", () => {
    const harness = agePromptOpen();
    const closedAt = harness.clock.now();
    pressDial(harness);
    expect(twelveLeadOf(harness).fade).toEqual({ prompt: "age", sinceMs: closedAt });
    expect(twelveLeadOf(harness).promptSinceMs).toBe(closedAt);
  });
});

describe("the stored age and sex (AQ04, OQ-366)", () => {
  it("L15-L12-003 AQ04 OQ-366 OQ-371 a later 12-lead of the patient record skips both prompts and reuses the values with their marks", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness, 62);
    completeTwelveLead(harness);
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(openMenuOf(harness)).toBeUndefined();
    harness.clock.advanceBy(5000);
    expect(openMenuOf(harness)).toBeUndefined();
    expect(twelveLeadOf(harness)).toMatchObject({
      patientAge: 62,
      ageEntered: true,
      patientSex: "female",
      sexEntered: true,
    });
  });

  it("L15-L12-003 AQ04 OQ-366 values that were defaulted stay marked as default in a later 12-lead", () => {
    const harness = twelveLeadMachine();
    pressTwelveLead(harness);
    harness.clock.advanceBy(1000);
    pressDial(harness);
    pressDial(harness);
    completeTwelveLead(harness);
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(twelveLeadOf(harness)).toMatchObject({
      patientAge: 50,
      ageEntered: false,
      patientSex: "male",
      sexEntered: false,
    });
  });

  it("L15-L12-003 TOP01 a power on after 29.999 s off keeps the stored age and sex", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness, 62);
    completeTwelveLead(harness);
    holdOnToPowerOff(harness);
    harness.clock.advanceBy(29_999);
    tapOn(harness);
    harness.clock.advanceBy(BOOT_MS);
    expect(twelveLeadOf(harness)).toMatchObject({
      stored: true,
      patientAge: 62,
      twelveLeadCount: 1,
    });
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
  });

  it("L15-L12-003 L15-PWR-005 TOP02 a power on after 30 s off clears the stored age and sex, so the prompts come again", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness, 62);
    completeTwelveLead(harness);
    holdOnToPowerOff(harness);
    harness.clock.advanceBy(30_000);
    tapOn(harness);
    harness.clock.advanceBy(BOOT_MS);
    expect(twelveLeadOf(harness)).toMatchObject({
      stored: false,
      patientAge: 50,
      ageEntered: false,
      twelveLeadCount: 0,
    });
    expect(snapshotOf(harness).context.patient).toBeDefined();
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "age.opening")).toBe(true);
  });
});
