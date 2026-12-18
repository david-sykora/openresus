import { describe, expect, it } from "vitest";

import { countdownText, intervalText } from "../nibp/nibp-text.js";
import { click, profileWith, snapshotOf, startMachine } from "./harness.test-support.js";
import {
  nibpOf,
  nibpRig,
  nibpTexts,
  openNibp,
  openedRig,
  pressStart,
  REALISTIC_180_MS,
  changePatient,
} from "./nibp-rig.test-support.js";
import { softkeyLineOf } from "./selectors/softkeys.js";
import { statusOf } from "./selectors/status.js";

import type { Harness } from "./harness.test-support.js";

/** The devices' intervals in the order `Interv.` steps through them, as minutes. */
const FROM_FIVE = [10, 15, 30, 60, 1, 2, 3, 5] as const;

function measuredCount(harness: Harness): number {
  return harness.actions.filter((action) => action.type === "nibpMeasured").length;
}

/** How the label `Auto` looks. */
interface LabelLook {
  readonly inverted: boolean;
  readonly greyed: boolean;
}

function autoLabel(harness: Harness): LabelLook {
  const label = softkeyLineOf(snapshotOf(harness)).labels.at(3);
  return {
    inverted: label?.kind === "text" && label.inverted === true,
    greyed: label?.kind === "text" && label.greyed === true,
  };
}

function intervalGreyed(harness: Harness): boolean {
  const label = softkeyLineOf(snapshotOf(harness)).labels.at(2);
  return label?.kind === "text" && label.greyed === true;
}

describe("the interval mode", () => {
  it("C3-NBP-014 NB19 Auto selects the interval mode: the softkey is inverted, Interv. is active and the countdown shows --:--", () => {
    const harness = openedRig();
    expect(intervalGreyed(harness)).toBe(true);
    expect(autoLabel(harness)).toEqual({ inverted: false, greyed: false });
    click(harness, "soft4");
    expect(nibpOf(harness)).toMatchObject({
      interval: "armed",
      intervalMin: 5,
      countdownSec: undefined,
    });
    expect(autoLabel(harness).inverted).toBe(true);
    expect(intervalGreyed(harness)).toBe(false);
    expect(countdownText(nibpOf(harness).countdownSec)).toBe("--:--");
    expect(intervalText(nibpOf(harness).intervalMin)).toBe("05:00");
  });

  it("C3-NBP-014 NB25 Auto again leaves the interval mode and removes the countdown", () => {
    const harness = openedRig();
    click(harness, "soft4");
    click(harness, "soft4");
    expect(nibpOf(harness)).toMatchObject({ interval: "off", countdownSec: undefined });
    expect(autoLabel(harness).inverted).toBe(false);
    expect(intervalGreyed(harness)).toBe(true);
  });

  it("C3-NBP-014 NB26 OQ-618 Interv. steps 01:00, 02:00, 03:00, 05:00, 10:00, 15:00, 30:00, 60:00 and wraps to 01:00", () => {
    const harness = openedRig();
    click(harness, "soft4");
    const seen = FROM_FIVE.map((): number => {
      click(harness, "soft3");
      return nibpOf(harness).intervalMin;
    });
    expect(seen).toEqual([...FROM_FIVE]);
  });

  it("C3-NBP-014 C3-SET-070 starts at the interval of the setup", () => {
    const harness = openedRig({}, { setup: profileWith({ nibp: { autoIntervalMin: 30 } }) });
    expect(nibpOf(harness).intervalMin).toBe(30);
    expect(intervalText(30)).toBe("30:00");
  });

  it("C3-NBP-014 NB20 NB21 Start in the interval mode measures at once and then counts down from the start of the measurement", () => {
    const harness = openedRig();
    click(harness, "soft4");
    const startedAt = harness.clock.now();
    pressStart(harness);
    expect(nibpOf(harness)).toMatchObject({
      interval: "running",
      measureKind: "auto",
      lastAutoStartAt: startedAt,
      countdownSec: undefined,
    });
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(nibpOf(harness)).toMatchObject({ interval: "counting", countdownSec: 264 });
    expect(countdownText(nibpOf(harness).countdownSec)).toBe("04:24");
    harness.clock.advanceBy(275);
    expect(nibpOf(harness).countdownSec).toBe(263);
    harness.clock.advanceBy(1000);
    expect(nibpOf(harness).countdownSec).toBe(262);
    harness.clock.advanceBy(8999);
    expect(nibpOf(harness).countdownSec).toBe(254);
    harness.clock.advanceBy(1);
    expect(nibpOf(harness).countdownSec).toBe(253);
  });

  it("C3-NBP-014 NB22 NB23 the next automatic measurement starts by itself 5:00 after the start of the last one, start to start", () => {
    const harness = openedRig();
    click(harness, "soft4");
    const startedAt = harness.clock.now();
    pressStart(harness);
    harness.clock.advanceBy(299_999);
    expect(measuredCount(harness)).toBe(1);
    expect(nibpOf(harness)).toMatchObject({ interval: "counting", meas: "idle", countdownSec: 1 });
    harness.clock.advanceBy(1);
    expect(harness.clock.now() - startedAt).toBe(300_000);
    expect(nibpOf(harness)).toMatchObject({
      interval: "running",
      meas: "inflate",
      measureKind: "auto",
      countdownSec: undefined,
      lastAutoStartAt: startedAt + 300_000,
    });
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(measuredCount(harness)).toBe(2);
  });

  it("C3-NBP-014 NB24 a manual measurement that runs at 00:00 holds the automatic one back until it is idle", () => {
    const harness = openedRig({}, { setup: profileWith({ nibp: { autoIntervalMin: 1 } }) });
    click(harness, "soft4");
    const startedAt = harness.clock.now();
    const advanceTo = (secondsSinceStart: number): void => {
      harness.clock.advanceBy(startedAt + secondsSinceStart * 1000 - harness.clock.now());
    };
    pressStart(harness);
    advanceTo(41.725);
    expect(nibpOf(harness)).toMatchObject({ interval: "counting", meas: "idle" });
    pressStart(harness);
    expect(nibpOf(harness)).toMatchObject({
      meas: "inflate",
      measureKind: "manual",
      lastAutoStartAt: startedAt,
    });
    advanceTo(60);
    expect(nibpOf(harness)).toMatchObject({
      interval: "counting",
      countdownSec: 0,
      meas: "deflate",
    });
    advanceTo(72);
    expect(nibpOf(harness)).toMatchObject({ countdownSec: 0, meas: "deflate" });
    advanceTo(73);
    expect(nibpOf(harness)).toMatchObject({
      meas: "lockout",
      interval: "counting",
      countdownSec: 0,
    });
    advanceTo(77.4);
    expect(nibpOf(harness).meas).toBe("lockout");
    advanceTo(77.6);
    expect(nibpOf(harness)).toMatchObject({
      interval: "running",
      meas: "inflate",
      measureKind: "auto",
    });
  });

  it("C3-NBP-014 OQ-629 a manual Start between two automatic measurements does not move the schedule", () => {
    const harness = openedRig();
    click(harness, "soft4");
    const startedAt = harness.clock.now();
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS + 5000);
    pressStart(harness);
    harness.clock.advanceBy(30_788);
    expect(nibpOf(harness)).toMatchObject({ interval: "counting", lastAutoStartAt: startedAt });
    harness.clock.advanceBy(startedAt + 300_000 - harness.clock.now());
    expect(nibpOf(harness)).toMatchObject({ interval: "running", measureKind: "auto" });
    expect(nibpOf(harness).lastAutoStartAt).toBe(startedAt + 300_000);
  });

  it("C3-NBP-014 OQ-618 a changed interval applies at once to the running countdown, start to start", () => {
    const harness = openedRig();
    click(harness, "soft4");
    const startedAt = harness.clock.now();
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS + 5000);
    expect(nibpOf(harness).interval).toBe("counting");
    click(harness, "soft3");
    expect(nibpOf(harness).intervalMin).toBe(10);
    const countdown = Math.ceil(600 - (harness.clock.now() - startedAt) / 1000);
    expect(nibpOf(harness).countdownSec).toBe(countdown);
    harness.clock.advanceBy(1000);
    expect(nibpOf(harness).countdownSec).toBe(countdown - 1);
  });

  it("C3-NBP-014 OQ-618 a changed interval is not below 00:00: the measurement starts at once", () => {
    const harness = openedRig();
    click(harness, "soft4");
    for (let press = 0; press < 4; press += 1) {
      click(harness, "soft3");
    }
    expect(nibpOf(harness).intervalMin).toBe(60);
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS + 100_000);
    expect(nibpOf(harness)).toMatchObject({ interval: "counting", meas: "idle" });
    click(harness, "soft3");
    expect(nibpOf(harness).intervalMin).toBe(1);
    expect(nibpOf(harness)).toMatchObject({
      interval: "running",
      meas: "inflate",
      measureKind: "auto",
    });
    expect(nibpOf(harness).lastAutoStartAt).toBe(harness.clock.now());
  });

  it("C3-NBP-014 NB25 leaving the interval mode during a measurement lets it continue and removes the countdown (OQ-629)", () => {
    const harness = openedRig();
    click(harness, "soft4");
    pressStart(harness);
    harness.clock.advanceBy(10_000);
    click(harness, "soft4");
    expect(nibpOf(harness)).toMatchObject({ interval: "off", meas: "deflate" });
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(measuredCount(harness)).toBe(1);
    expect(nibpOf(harness)).toMatchObject({ interval: "off", countdownSec: undefined });
    harness.clock.advanceBy(600_000);
    expect(measuredCount(harness)).toBe(1);
  });

  it("C3-NBP-014 Auto and Interv. work during a measurement and are greyed in the lockout (OQ-629)", () => {
    const harness = openedRig();
    pressStart(harness);
    click(harness, "soft4");
    expect(nibpOf(harness).interval).toBe("armed");
    click(harness, "soft3");
    expect(nibpOf(harness).intervalMin).toBe(10);
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(nibpOf(harness)).toMatchObject({ meas: "lockout", interval: "armed" });
    click(harness, "soft4");
    click(harness, "soft3");
    expect(nibpOf(harness)).toMatchObject({ interval: "armed", intervalMin: 10 });
    expect(autoLabel(harness)).toEqual({ inverted: true, greyed: true });
  });

  it("C3-NBP-012 NB27 Stop in the interval mode shows --:-- and no automatic measurement follows until Start (OQ-629)", () => {
    const harness = openedRig();
    click(harness, "soft4");
    pressStart(harness);
    harness.clock.advanceBy(5000);
    pressStart(harness);
    expect(nibpOf(harness)).toMatchObject({
      interval: "armed",
      meas: "idle",
      countdownSec: undefined,
    });
    harness.clock.advanceBy(900_000);
    expect(measuredCount(harness)).toBe(0);
    expect(nibpOf(harness).meas).toBe("idle");
    pressStart(harness);
    expect(nibpOf(harness)).toMatchObject({ interval: "running", measureKind: "auto" });
  });

  it("C3-NBP-012 NB27 Stop while counting returns to --:-- too", () => {
    const harness = openedRig();
    click(harness, "soft4");
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS + 5000);
    expect(nibpOf(harness).interval).toBe("counting");
    pressStart(harness);
    harness.clock.advanceBy(2000);
    expect(nibpOf(harness)).toMatchObject({
      meas: "inflate",
      measureKind: "manual",
      interval: "counting",
    });
    pressStart(harness);
    expect(nibpOf(harness)).toMatchObject({ interval: "armed", countdownSec: undefined });
  });

  it("C3-NBP-023 OQ-625 an automatic start without a cuff ends in the text and the schedule continues", () => {
    const harness = openedRig({ attachments: { nibpCuff: false } });
    click(harness, "soft4");
    const startedAt = harness.clock.now();
    pressStart(harness);
    expect(nibpOf(harness)).toMatchObject({ meas: "noCuff", interval: "running" });
    harness.clock.advanceBy(3000);
    expect(nibpTexts(harness)).toEqual(["nibpInflatingImpossible"]);
    expect(nibpOf(harness)).toMatchObject({ interval: "counting", countdownSec: 297 });
    harness.clock.advanceBy(startedAt + 300_000 - harness.clock.now());
    expect(nibpOf(harness)).toMatchObject({ interval: "running", meas: "noCuff" });
  });

  it("C3-NBP-028 OQ-758 a cuff taken off during an automatic measurement ends it and the schedule continues", () => {
    const harness = openedRig();
    click(harness, "soft4");
    pressStart(harness);
    harness.clock.advanceBy(10_000);
    changePatient(harness, { attachments: { nibpCuff: false } });
    expect(nibpOf(harness)).toMatchObject({
      meas: "idle",
      interval: "counting",
      countdownSec: 290,
    });
    expect(measuredCount(harness)).toBe(0);
  });

  it("C3-NBP-014 an initial edit holds the automatic measurement back until it ends (NB23)", () => {
    const harness = openedRig({}, { setup: profileWith({ nibp: { autoIntervalMin: 1 } }) });
    click(harness, "soft4");
    const startedAt = harness.clock.now();
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS + 5000);
    click(harness, "soft2");
    harness.clock.advanceBy(startedAt + 70_000 - harness.clock.now());
    expect(nibpOf(harness)).toMatchObject({ meas: "initialEdit", countdownSec: 0 });
    click(harness, "soft2");
    expect(nibpOf(harness)).toMatchObject({ meas: "inflate", interval: "running" });
  });
});

describe("the first opening", () => {
  it("C3-NBP-015 C3-SET-071 C3-SET-152 selects Auto at the first opening of the mission when nibp.autoEnabled is on", () => {
    const harness = nibpRig({}, { setup: profileWith({ nibp: { autoEnabled: true } }) });
    expect(nibpOf(harness).interval).toBe("off");
    openNibp(harness);
    expect(nibpOf(harness)).toMatchObject({ interval: "armed", opened: true });
    expect(autoLabel(harness).inverted).toBe(true);
    pressStart(harness);
    expect(nibpOf(harness)).toMatchObject({
      interval: "running",
      meas: "inflate",
      measureKind: "auto",
    });
  });

  it("C3-NBP-015 selects Auto at the first opening only", () => {
    const harness = nibpRig({}, { setup: profileWith({ nibp: { autoEnabled: true } }) });
    openNibp(harness);
    click(harness, "soft4");
    click(harness, "soft7");
    openNibp(harness);
    expect(nibpOf(harness).interval).toBe("off");
  });

  it("C3-NBP-015 leaves Auto off when nibp.autoEnabled is off", () => {
    const harness = openedRig();
    expect(nibpOf(harness).interval).toBe("off");
  });
});

describe("the clock symbol", () => {
  it("C3-NBP-016 OQ-619 swaps the clock and the alarm-off symbol every second while the interval mode is selected", () => {
    const harness = openedRig();
    click(harness, "soft4");
    const seen = [nibpOf(harness).clockShown];
    for (let second = 0; second < 4; second += 1) {
      harness.clock.advanceBy(999);
      seen.push(nibpOf(harness).clockShown);
      harness.clock.advanceBy(1);
      seen.push(nibpOf(harness).clockShown);
    }
    expect(seen).toEqual([true, true, false, false, true, true, false, false, true]);
  });

  it("C3-NBP-016 stops the alternation when the interval mode is left", () => {
    const harness = openedRig();
    click(harness, "soft4");
    harness.clock.advanceBy(1000);
    click(harness, "soft4");
    expect(nibpOf(harness).clockShown).toBe(true);
    harness.clock.advanceBy(5000);
    expect(nibpOf(harness).clockShown).toBe(true);
  });
});

describe("the status", () => {
  it("C3-PWR-065 C3-NBP-021 reports nibp { measuring, intervalMin } while the device is on (OQ-766)", () => {
    const harness = openedRig();
    expect(statusOf(snapshotOf(harness)).nibp).toEqual({ measuring: false, intervalMin: null });
    click(harness, "soft4");
    expect(statusOf(snapshotOf(harness)).nibp).toEqual({ measuring: false, intervalMin: 5 });
    click(harness, "soft3");
    pressStart(harness);
    expect(statusOf(snapshotOf(harness)).nibp).toEqual({ measuring: true, intervalMin: 10 });
    harness.clock.advanceBy(REALISTIC_180_MS + 5000);
    expect(statusOf(snapshotOf(harness)).nibp).toEqual({ measuring: false, intervalMin: 10 });
    click(harness, "soft4");
    expect(statusOf(snapshotOf(harness)).nibp).toEqual({ measuring: false, intervalMin: null });
  });

  it("C3-PWR-065 reports no nibp while the device is off", () => {
    expect(statusOf(snapshotOf(startMachine())).nibp).toBeUndefined();
  });
});
