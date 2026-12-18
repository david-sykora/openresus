import { describe, expect, it } from "vitest";

import {
  click,
  dialPress,
  effectsOfType,
  profileWith,
  release,
  press,
  rotate,
  snapshotOf,
} from "./harness.test-support.js";
import { monitoringRig, qrsNow, toneGains } from "./monitoring-rig.test-support.js";
import { menuModelOf } from "./selectors/menu-model.js";
import { softkeyLineOf } from "./selectors/softkeys.js";

import type { Harness } from "./harness.test-support.js";

function volume(harness: Harness): unknown {
  return snapshotOf(harness).context.sound.volumes.qrs;
}

function entry(harness: Harness): string | undefined {
  const model = menuModelOf(snapshotOf(harness));
  return model?.kind === "softkey" ? model.entries.at(model.highlightedEntry) : undefined;
}

function labelOfSlot1(harness: Harness): unknown {
  return softkeyLineOf(snapshotOf(harness)).labels.at(0);
}

function speakerOfSlot1(harness: Harness): string | undefined {
  const label = softkeyLineOf(snapshotOf(harness)).labels.at(0);
  return label?.kind === "text" ? label.speaker : undefined;
}

describe("the QRS softkey menu", () => {
  it("C3-ECG-024 MO01 opens with Off applied at the first press, whatever the volume was", () => {
    const harness = monitoringRig({});
    click(harness, "soft1");
    click(harness, "soft1");
    click(harness, "soft1");
    expect(volume(harness)).toBe(6);
    harness.clock.advanceBy(3000);
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeUndefined();
    click(harness, "soft1");
    expect(entry(harness)).toBe("off");
    expect(volume(harness)).toBe("off");
  });

  it("C3-ECG-024 MO02 steps one row up with each press and applies the volume at once: Off, 4, 6, 8, 10, Off", () => {
    const harness = monitoringRig({});
    const seen: unknown[] = [];
    for (let press = 0; press < 6; press += 1) {
      click(harness, "soft1");
      seen.push(volume(harness));
    }
    expect(seen).toEqual(["off", 4, 6, 8, 10, "off"]);
  });

  it("C3-ECG-024 MO04 moves with the jog dial, clockwise to a larger volume, applies at once and does not wrap", () => {
    const harness = monitoringRig({});
    click(harness, "soft1");
    const seen: unknown[] = [];
    for (let detent = 0; detent < 6; detent += 1) {
      rotate(harness, 1);
      seen.push(volume(harness));
    }
    expect(seen).toEqual([4, 6, 8, 10, 10, 10]);
    rotate(harness, -1, 10);
    expect(volume(harness)).toBe("off");
  });

  it("C3-ECG-024 MO03 closes the column 3 s after the last press and the volume stays", () => {
    const harness = monitoringRig({});
    click(harness, "soft1");
    click(harness, "soft1");
    harness.clock.advanceBy(2900);
    click(harness, "soft1");
    harness.clock.advanceBy(2900);
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeDefined();
    harness.clock.advanceBy(100);
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeUndefined();
    expect(volume(harness)).toBe(6);
  });

  it("C3-ECG-024 MO05 closes the column on a jog press and on Back and keeps the volume", () => {
    const harness = monitoringRig({});
    click(harness, "soft1");
    click(harness, "soft1");
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeUndefined();
    expect(volume(harness)).toBe(4);
    click(harness, "soft1");
    click(harness, "soft1");
    click(harness, "back");
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeUndefined();
    expect(volume(harness)).toBe(4);
  });

  it("C3-ECG-024 MO05 closes the column on a short press of Home and keeps the volume", () => {
    const harness = monitoringRig({});
    click(harness, "soft1");
    click(harness, "soft1");
    press(harness, "home");
    release(harness, "home");
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeUndefined();
    expect(volume(harness)).toBe(4);
  });

  it("C3-ECG-024 stops the tone with Off and lets the tone sound with the column open", () => {
    const harness = monitoringRig({});
    click(harness, "soft1");
    click(harness, "soft1");
    qrsNow(harness);
    expect(toneGains(harness)).toEqual([0.4]);
    click(harness, "soft1");
    click(harness, "soft1");
    click(harness, "soft1");
    click(harness, "soft1");
    expect(volume(harness)).toBe("off");
    expect(effectsOfType(harness, "stopTone").map((effect) => effect.id)).toContain("tone-qrs");
  });

  it("C3-SND-007 plays the volume steps 4, 6, 8 and 10 at 40, 60, 80 and 100 % of the device maximum", () => {
    const harness = monitoringRig({});
    const gains: number[] = [];
    for (let step = 0; step < 5; step += 1) {
      click(harness, "soft1");
      qrsNow(harness);
      harness.clock.advanceBy(10);
    }
    for (const gain of toneGains(harness)) {
      gains.push(gain);
    }
    expect(gains).toEqual([0.4, 0.6, 0.8, 1]);
  });
});

describe("the QRS/PT softkey label", () => {
  it("C3-ECG-023 shows the crossed speaker at every switch-on and the symbol of the volume in the frame it changes", () => {
    const harness = monitoringRig({});
    expect(labelOfSlot1(harness)).toMatchObject({ speaker: "crossed" });
    const levels: unknown[] = [];
    for (let press = 0; press < 5; press += 1) {
      click(harness, "soft1");
      levels.push(speakerOfSlot1(harness));
    }
    expect(levels).toEqual(["crossed", "plain", "oneWave", "twoWaves", "threeWaves"]);
  });

  it("C3-ECG-025 MO06 greys the label and ignores the press while qrsPulseTone.enabled is off", () => {
    const harness = monitoringRig({}, { setup: profileWith({ qrsPulseTone: { enabled: false } }) });
    expect(labelOfSlot1(harness)).toMatchObject({ greyed: true, speaker: "crossed" });
    click(harness, "soft1");
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeUndefined();
    expect(volume(harness)).toBe("off");
  });

  it("C3-ECG-025 C3-ECG-023 does not use the setup volume: the tone starts Off whatever qrsPulseTone.volume says", () => {
    const harness = monitoringRig({}, { setup: profileWith({ qrsPulseTone: { volume: 10 } }) });
    expect(volume(harness)).toBe("off");
    qrsNow(harness);
    expect(toneGains(harness)).toEqual([]);
  });
});
