import { describe, expect, it } from "vitest";

import {
  click,
  dialPress,
  press,
  profileWith,
  release,
  rotate,
  snapshotOf,
} from "./harness.test-support.js";
import { chargeToReady, therapyOf } from "./manual-rig.test-support.js";
import {
  applyMode,
  highlightedRow,
  metronomeOf,
  metronomeRig,
  sentPatterns,
} from "./metronome-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function menuOf(harness: Harness): ReturnType<typeof snapshotOf>["context"]["ui"]["softkeyMenu"] {
  return snapshotOf(harness).context.ui.softkeyMenu;
}

function volumes(harness: Harness): readonly unknown[] {
  const { compression, ventilation } = snapshotOf(harness).context.sound.volumes;
  return [compression, ventilation];
}

/** Presses `Metronome`, turns the jog dial to the `Volume` row and presses it: the row is in edit. */
function editVolume(harness: Harness): void {
  click(harness, "soft1");
  rotate(harness, 1);
  dialPress(harness);
}

describe("opening and stepping", () => {
  it("C3-CPR-001 C3-SCR-056 opens the metronome menu with seven rows from Volume <n> to Off, Off highlighted while the metronome is off", () => {
    const harness = metronomeRig();
    click(harness, "soft1");
    const menu = menuOf(harness);
    expect(menu?.definition.id).toBe("metronome");
    expect(menu?.definition.entries.map((entry) => entry.id)).toEqual([
      "volume",
      "childContinuous",
      "child15to2",
      "child30to2",
      "adultContinuous",
      "adult30to2",
      "off",
    ]);
    expect(menu?.definition.entries.map((entry) => entry.textKey)).toEqual([
      "device.monitorC3.msg.metronomeVolume",
      "device.monitorC3.msg.metronomeChildCont",
      "device.monitorC3.msg.metronomeChild15",
      "device.monitorC3.msg.metronomeChild30",
      "device.monitorC3.msg.metronomeAdultCont",
      "device.monitorC3.msg.metronomeAdult30",
      "device.monitorC3.msg.metronomeMenuOff",
    ]);
    expect(highlightedRow(harness)).toBe("off");
    expect(menu?.definition.slot).toBe(1);
  });

  it("C3-CPR-001 opens on the running mode, and on the mode of a paused metronome", () => {
    const harness = metronomeRig();
    applyMode(harness, "child15to2");
    click(harness, "soft1");
    expect(highlightedRow(harness)).toBe("child15to2");
    click(harness, "back");
    chargeToReady(harness);
    expect(metronomeOf(harness).phase).toBe("paused");
    click(harness, "soft1");
    expect(highlightedRow(harness)).toBe("child15to2");
  });

  it("C3-CPR-001 C3-SET-108 shows the compression tone volume of the mission in the row Volume <n>", () => {
    const harness = metronomeRig({
      setup: profileWith({ metronome: { compressionToneVolume: 6 } }),
    });
    click(harness, "soft1");
    expect(menuOf(harness)?.definition.entries.at(0)?.edit).toEqual({ min: 3, max: 10, value: 6 });
  });

  it("C3-CPR-001 C3-SCR-056 opens the QRS menu, not the metronome menu, in monitoring mode", () => {
    const harness = metronomeRig();
    click(harness, "monitor");
    click(harness, "soft1");
    expect(menuOf(harness)?.definition.id).toBe("qrs");
  });

  it("C3-CPR-002 OQ-700 steps one mode row up with each further press, cyclic and skipping Volume", () => {
    const harness = metronomeRig();
    click(harness, "soft1");
    const seen: (string | undefined)[] = [highlightedRow(harness)];
    for (let press = 0; press < 7; press += 1) {
      click(harness, "soft1");
      seen.push(highlightedRow(harness));
    }
    expect(seen).toEqual([
      "off",
      "adult30to2",
      "adultContinuous",
      "child30to2",
      "child15to2",
      "childContinuous",
      "off",
      "adult30to2",
    ]);
  });

  it("C3-CPR-002 restarts the 3 s timeout with each further press", () => {
    const harness = metronomeRig();
    click(harness, "soft1");
    harness.clock.advanceBy(2900);
    click(harness, "soft1");
    harness.clock.advanceBy(2900);
    expect(menuOf(harness)).toBeDefined();
    harness.clock.advanceBy(100);
    expect(menuOf(harness)).toBeUndefined();
    expect(metronomeOf(harness).mode).toBe("adult30to2");
  });

  it("C3-CPR-003 CP04 moves one row per detent over all seven rows, clockwise down, and wraps: from Off clockwise to Volume", () => {
    const harness = metronomeRig();
    click(harness, "soft1");
    rotate(harness, 1);
    expect(highlightedRow(harness)).toBe("volume");
    rotate(harness, 1);
    expect(highlightedRow(harness)).toBe("childContinuous");
    rotate(harness, -1, 2);
    expect(highlightedRow(harness)).toBe("off");
    rotate(harness, -1);
    expect(highlightedRow(harness)).toBe("adult30to2");
    rotate(harness, 1, 7);
    expect(highlightedRow(harness)).toBe("adult30to2");
  });

  it("C3-CPR-003 CP05 applies the highlighted mode with a jog press and closes the menu", () => {
    const harness = metronomeRig();
    click(harness, "soft1");
    rotate(harness, -1, 2);
    expect(highlightedRow(harness)).toBe("adultContinuous");
    dialPress(harness);
    expect(menuOf(harness)).toBeUndefined();
    expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", mode: "adultContinuous" });
  });
});

describe("closing", () => {
  it("C3-CPR-004 CP06 applies the highlighted mode when the menu closes 3 s after the last input", () => {
    const harness = metronomeRig();
    click(harness, "soft1");
    click(harness, "soft1");
    harness.clock.advanceBy(2999);
    expect(metronomeOf(harness).phase).toBe("off");
    harness.clock.advanceBy(1);
    expect(menuOf(harness)).toBeUndefined();
    expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", mode: "adult30to2" });
  });

  it("C3-CPR-004 CP06 closes with Volume highlighted without a change", () => {
    const harness = metronomeRig();
    applyMode(harness, "child30to2");
    click(harness, "soft1");
    rotate(harness, 1, 4);
    expect(highlightedRow(harness)).toBe("volume");
    harness.clock.advanceBy(3000);
    expect(menuOf(harness)).toBeUndefined();
    expect(metronomeOf(harness).mode).toBe("child30to2");
    expect(sentPatterns(harness)).toHaveLength(1);
  });

  it("C3-CPR-004 CP12 closes without applying on Back and on a short press of Home", () => {
    const harness = metronomeRig();
    click(harness, "soft1");
    click(harness, "soft1");
    click(harness, "back");
    expect(menuOf(harness)).toBeUndefined();
    click(harness, "soft1");
    click(harness, "soft1");
    press(harness, "home");
    release(harness, "home");
    expect(menuOf(harness)).toBeUndefined();
    expect(metronomeOf(harness).phase).toBe("off");
    harness.clock.advanceBy(10_000);
    expect(metronomeOf(harness).phase).toBe("off");
  });

  it("C3-CPR-004 applies Off from the opening position at the timeout without sending a stop for a metronome that is off", () => {
    const harness = metronomeRig();
    click(harness, "soft1");
    harness.clock.advanceBy(3000);
    expect(sentPatterns(harness)).toEqual([]);
  });

  it("C3-CPR-022 opens the menu while charging and while ready", () => {
    const harness = metronomeRig();
    click(harness, "charge");
    click(harness, "soft1");
    expect(menuOf(harness)?.definition.id).toBe("metronome");
    click(harness, "back");
    harness.clock.advanceBy(10_000);
    expect(therapyOf(harness).phase).toBe("ready");
    click(harness, "soft1");
    expect(menuOf(harness)?.definition.id).toBe("metronome");
  });
});

describe("the row Volume", () => {
  it("C3-CPR-006 CP07 starts editing with a jog press on the row; CP08 changes the value by one per detent and stops at 3 and 10", () => {
    const harness = metronomeRig({
      setup: profileWith({ metronome: { compressionToneVolume: 9 } }),
    });
    editVolume(harness);
    expect(menuOf(harness)?.editing).toBe(9);
    rotate(harness, 1);
    expect(menuOf(harness)?.editing).toBe(10);
    rotate(harness, 1, 3);
    expect(menuOf(harness)?.editing).toBe(10);
    rotate(harness, -1, 7);
    expect(menuOf(harness)?.editing).toBe(3);
    rotate(harness, -1, 3);
    expect(menuOf(harness)?.editing).toBe(3);
  });

  it("C3-CPR-006 C3-SND-015 CP09 CP24 a jog press confirms the value for the compression and the ventilation tones and closes the menu", () => {
    const harness = metronomeRig();
    editVolume(harness);
    rotate(harness, -1, 3);
    dialPress(harness);
    expect(menuOf(harness)).toBeUndefined();
    expect(volumes(harness)).toEqual([7, 7]);
  });

  it("C3-CPR-006 C3-SET-109 CP24 leaves the ventilation tone off when the setup has it off", () => {
    const harness = metronomeRig({
      setup: profileWith({ metronome: { ventilationToneVolume: "off" } }),
    });
    editVolume(harness);
    rotate(harness, -1, 4);
    dialPress(harness);
    expect(volumes(harness)).toEqual([6, "off"]);
  });

  it("C3-CPR-006 C3-SND-015 plays the metronome tones at the volume of the menu", () => {
    const harness = metronomeRig();
    editVolume(harness);
    rotate(harness, -1, 5);
    dialPress(harness);
    const gains: number[] = [];
    harness.actor.on("playTone", (effect) => {
      gains.push(effect.gain);
    });
    applyMode(harness, "adult30to2");
    expect(gains).toEqual([0.5]);
  });

  it("C3-CPR-006 C3-SND-015 keeps the volume of the menu when the metronome stops and starts again, and when the menu opens again", () => {
    const harness = metronomeRig();
    editVolume(harness);
    rotate(harness, -1, 2);
    dialPress(harness);
    applyMode(harness, "adult30to2");
    applyMode(harness, "off");
    click(harness, "soft1");
    expect(menuOf(harness)?.definition.entries.at(0)?.edit?.value).toBe(8);
  });

  it("C3-CPR-006 CP10 Back leaves the editing with the old value and keeps the menu open", () => {
    const harness = metronomeRig();
    editVolume(harness);
    rotate(harness, -1, 2);
    click(harness, "back");
    expect(menuOf(harness)).toBeDefined();
    expect(menuOf(harness)?.editing).toBeUndefined();
    expect(volumes(harness)).toEqual([10, 10]);
    dialPress(harness);
    expect(menuOf(harness)?.editing).toBe(10);
  });

  it("C3-CPR-006 OQ-701 CP11 the timeout closes the menu in edit with the old value", () => {
    const harness = metronomeRig();
    editVolume(harness);
    rotate(harness, -1, 2);
    harness.clock.advanceBy(3000);
    expect(menuOf(harness)).toBeUndefined();
    expect(volumes(harness)).toEqual([10, 10]);
    expect(metronomeOf(harness).phase).toBe("off");
  });

  it("C3-CPR-006 CP12 a short press of Home closes the menu in edit with the old value", () => {
    const harness = metronomeRig();
    editVolume(harness);
    rotate(harness, -1, 2);
    press(harness, "home");
    release(harness, "home");
    expect(menuOf(harness)).toBeUndefined();
    expect(volumes(harness)).toEqual([10, 10]);
  });

  it("C3-CPR-006 restarts the 3 s timeout with each detent of the edit", () => {
    const harness = metronomeRig();
    editVolume(harness);
    harness.clock.advanceBy(2900);
    rotate(harness, -1);
    harness.clock.advanceBy(2900);
    expect(menuOf(harness)?.editing).toBe(9);
    harness.clock.advanceBy(100);
    expect(menuOf(harness)).toBeUndefined();
  });
});

describe("the keys while the menu is open", () => {
  it("C3-CTL-057 C3-SCR-058 UI35 a softkey whose function changes the softkey labels closes the menu without applying, then acts", () => {
    const harness = metronomeRig();
    click(harness, "charge");
    click(harness, "soft1");
    click(harness, "soft1");
    expect(highlightedRow(harness)).toBe("adult30to2");
    click(harness, "soft7");
    expect(menuOf(harness)).toBeUndefined();
    expect(metronomeOf(harness).phase).toBe("off");
    expect(therapyOf(harness).phase).toBe("idle");
  });

  it("C3-CTL-057 C3-SCR-058 Charge acts and the menu stays open with its timer running (C3-MAN-028)", () => {
    const harness = metronomeRig();
    click(harness, "soft1");
    click(harness, "soft1");
    click(harness, "charge");
    expect(therapyOf(harness).phase).toBe("charging");
    expect(menuOf(harness)).toBeDefined();
    harness.clock.advanceBy(3000);
    expect(menuOf(harness)).toBeUndefined();
    expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", mode: "adult30to2" });
  });

  it("C3-CTL-057 C3-SCR-058 UI36 the Pacer key closes the menu without applying and then switches the mode", () => {
    const harness = metronomeRig();
    click(harness, "soft1");
    click(harness, "soft1");
    click(harness, "pacer");
    expect(menuOf(harness)).toBeUndefined();
    expect(metronomeOf(harness).phase).toBe("off");
    harness.clock.advanceBy(10_000);
    expect(metronomeOf(harness).phase).toBe("off");
  });

  it("C3-CTL-057 C3-SCR-058 UI36 On/Off closes the menu without applying", () => {
    const harness = metronomeRig();
    click(harness, "soft1");
    click(harness, "soft1");
    click(harness, "on");
    expect(menuOf(harness)).toBeUndefined();
    expect(metronomeOf(harness).phase).toBe("off");
  });

  it("C3-CTL-057 C3-SCR-058 the jog dial moves the menu and not the energy while the menu is open", () => {
    const harness = metronomeRig();
    const before = therapyOf(harness).energyJ;
    click(harness, "soft1");
    rotate(harness, 1, 3);
    expect(therapyOf(harness).energyJ).toBe(before);
    expect(therapyOf(harness).jogOnEnergy).toBe(true);
  });
});
