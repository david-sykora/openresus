import { afterEach, describe, expect, it } from "vitest";

import { tapKey } from "./manual-rig.test-support.js";
import {
  detents,
  pacerOf,
  pacerRig,
  pacingChanges,
  pressKnob,
  startPacing,
} from "./pacer-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  rigs.splice(0).forEach((rig) => {
    rig.stop();
  });
});

/** A Pacer mode rig that the test stops at the end. */
function made(options: Parameters<typeof pacerRig>[0] = {}): MachineRig {
  const rig = pacerRig(options);
  rigs.push(rig);
  return rig;
}

/** The focus and the edit state of the machine. */
function cursorOf(rig: MachineRig): string {
  const { focus, edit } = rig.snapshot().context;
  return `${focus ?? "none"}${edit === undefined ? "" : " in edit"}`;
}

/** The count of `tone-key` plays. */
function keyTones(rig: MachineRig): number {
  return rig.sound.plays.filter((play) => play.id === "tone-key").length;
}

/** Moves the focus to a pacer field and puts it in edit. */
function editField(rig: MachineRig, field: "pacerMode" | "pacerRate" | "pacerOutput"): void {
  const order = ["pacerMode", "pacerRate", "pacerOutput"];
  const target = order.indexOf(field) - order.indexOf("pacerRate");
  detents(rig, Math.abs(target), target < 0 ? -1 : 1);
  pressKnob(rig);
}

describe("MonitorD3 pacer fields and the navigation knob", () => {
  it("D3-PAC-018 D3-SCR-061 the focus order is mode, rate, output, clockwise; with no field in edit a detent moves the focus", () => {
    const rig = made();
    expect(cursorOf(rig)).toBe("pacerRate");
    detents(rig, 1);
    expect(cursorOf(rig)).toBe("pacerOutput");
    detents(rig, 1, -1);
    detents(rig, 1, -1);
    expect(cursorOf(rig)).toBe("pacerMode");
  });

  it("D3-PAC-018 the ECG blocks follow the pacer fields in the focus order (D3-SCR-061)", () => {
    const rig = made();
    detents(rig, 2);
    expect(cursorOf(rig)).toBe("ecgBlock");
  });

  it("D3-PAC-020 a press on Pacer Rate puts it in edit, each detent steps 5 ppm and applies at once, the next press ends the edit", () => {
    const rig = made();
    pressKnob(rig);
    expect(cursorOf(rig)).toBe("pacerRate in edit");
    detents(rig, 2);
    expect(pacerOf(rig).rate).toBe(80);
    detents(rig, 1, -1);
    expect(pacerOf(rig).rate).toBe(75);
    pressKnob(rig);
    expect(cursorOf(rig)).toBe("pacerRate");
    expect(pacerOf(rig).rate).toBe(75);
  });

  it("D3-PAC-020 OQ-2464 a press on Pacer Output starts its edit and each detent steps by pacer.outputStep", () => {
    const rig = made();
    editField(rig, "pacerOutput");
    detents(rig, 3);
    expect(pacerOf(rig).output).toBe(45);
    detents(rig, 1, -1);
    expect(pacerOf(rig).output).toBe(40);
  });

  it("D3-PAC-021 the rate stops at 30 and 210 ppm: a detent beyond a limit changes nothing and plays no tone", () => {
    const rig = made({ pacer: { rate: 205 } });
    pressKnob(rig);
    detents(rig, 1);
    expect(pacerOf(rig).rate).toBe(210);
    const tones = keyTones(rig);
    detents(rig, 3);
    expect(pacerOf(rig).rate).toBe(210);
    expect(keyTones(rig)).toBe(tones);
    detents(rig, 50, -1);
    expect(pacerOf(rig).rate).toBe(30);
  });

  it.each([
    [1, 31],
    [2, 32],
    [5, 35],
  ] as const)(
    "D3-PAC-022 D3-SET-502 with the output step %i mA a detent changes the output by that step (30 mA to %i mA)",
    (outputStep, up) => {
      const rig = made({ pacer: { outputStep } });
      editField(rig, "pacerOutput");
      detents(rig, 1);
      expect(pacerOf(rig).output).toBe(up);
    },
  );

  it("D3-PAC-022 D3-SET-502 the output stops at 0 and 200 mA: 199 mA + 2 mA is 200 mA, then a detent changes nothing", () => {
    const rig = made({ pacer: { output: 199, outputStep: 2 } });
    editField(rig, "pacerOutput");
    detents(rig, 1);
    expect(pacerOf(rig).output).toBe(200);
    const tones = keyTones(rig);
    detents(rig, 1);
    expect(pacerOf(rig).output).toBe(200);
    expect(keyTones(rig)).toBe(tones);
    detents(rig, 200, -1);
    expect(pacerOf(rig).output).toBe(0);
  });

  it("D3-PAC-023 a press on the pacer mode starts its edit, a detent in either direction shows the other mode and the next press confirms it", () => {
    const rig = made();
    editField(rig, "pacerMode");
    expect(cursorOf(rig)).toBe("pacerMode in edit");
    expect(pacerOf(rig).mode).toBe("demand");
    detents(rig, 1);
    expect(rig.snapshot().context.edit?.index).toBe(1);
    expect(pacerOf(rig).mode).toBe("demand");
    detents(rig, 1);
    expect(rig.snapshot().context.edit?.index).toBe(0);
    detents(rig, 1, -1);
    expect(rig.snapshot().context.edit?.index).toBe(1);
    pressKnob(rig);
    expect(pacerOf(rig).mode).toBe("fixed");
    expect(cursorOf(rig)).toBe("pacerMode");
  });

  it("D3-PAC-023 a soft key, another key or the mode knob discards the shown choice", () => {
    const first = made();
    editField(first, "pacerMode");
    detents(first, 1);
    tapKey(first, "soft1");
    expect(pacerOf(first).mode).toBe("demand");
    expect(first.snapshot().context.edit).toBeUndefined();

    const second = made();
    editField(second, "pacerMode");
    detents(second, 1);
    tapKey(second, "gain");
    expect(pacerOf(second).mode).toBe("demand");

    const third = made();
    editField(third, "pacerMode");
    detents(third, 1);
    third.send({ type: "modeKnob.turn", position: "monitor" });
    third.send({ type: "modeKnob.turn", position: "pacer" });
    expect(pacerOf(third).mode).toBe("demand");
    expect(third.snapshot().context.edit).toBeUndefined();
  });

  it("D3-PAC-024 any key other than the navigation knob ends a rate edit and keeps the value reached, then the key acts normally", () => {
    const rig = made();
    pressKnob(rig);
    detents(rig, 3);
    expect(pacerOf(rig).rate).toBe(85);
    const gain = rig.snapshot().context.traineeSettings.ecg.gain1;
    tapKey(rig, "gain");
    expect(rig.snapshot().context.edit).toBeUndefined();
    expect(pacerOf(rig).rate).toBe(85);
    expect(rig.snapshot().context.traineeSettings.ecg.gain1).not.toBe(gain);
  });

  it("D3-PAC-024 an output edit ends by a soft key too, and the mode knob ends it keeping the value", () => {
    const rig = made();
    editField(rig, "pacerOutput");
    detents(rig, 2);
    tapKey(rig, "soft2");
    expect(rig.snapshot().context.edit).toBeDefined();
    tapKey(rig, "soft1");
    expect(rig.snapshot().context.edit).toBeUndefined();
    expect(pacerOf(rig).output).toBe(40);
  });

  it("D3-PAC-025 a rate change while pacing applies to the next pulse and pacing continues", () => {
    const rig = made({ pacer: { defaultMode: "fixed", rate: 60 } });
    startPacing(rig);
    const startedAt = rig.clock.now();
    pressKnob(rig);
    detents(rig, 2);
    expect(pacerOf(rig)).toMatchObject({ running: true, rate: 70 });
    rig.advance(900);
    expect(pacerOf(rig).pulses.map((pulse) => Math.round(pulse.atMs - startedAt))).toEqual([
      0, 857,
    ]);
  });

  it("D3-PAC-025 an output change while pacing applies at once, one report per detent, and the pulses go on", () => {
    const rig = made({ pacer: { defaultMode: "fixed", rate: 60 } });
    startPacing(rig);
    editField(rig, "pacerOutput");
    detents(rig, 2);
    expect(pacerOf(rig)).toMatchObject({ running: true, output: 40 });
    expect(pacingChanges(rig).map((change) => change.currentMa)).toEqual([30, 35, 40]);
    rig.advance(2100);
    expect(pacerOf(rig).pulses).toHaveLength(3);
    expect(pacerOf(rig).overlay?.currentMa).toBe(40);
  });

  it("D3-PAC-025 the mode confirmed while pacing applies at the confirming press and pacing continues", () => {
    const rig = made({ pacer: { rate: 60 } });
    startPacing(rig);
    editField(rig, "pacerMode");
    detents(rig, 1);
    expect(pacerOf(rig).mode).toBe("demand");
    pressKnob(rig);
    expect(pacerOf(rig)).toMatchObject({ running: true, mode: "fixed" });
    expect(pacingChanges(rig).map((change) => change.mode)).toEqual(["demand", "nonDemand"]);
  });

  it("D3-PAC-025 changes while pacing is stopped apply to the next start and send nothing", () => {
    const rig = made();
    pressKnob(rig);
    detents(rig, 4);
    expect(pacerOf(rig).rate).toBe(90);
    expect(pacingChanges(rig)).toEqual([]);
    pressKnob(rig);
    startPacing(rig);
    expect(pacingChanges(rig).map((change) => [change.on, change.rateBpm])).toEqual([[true, 90]]);
  });
});
