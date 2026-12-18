import { describe, expect, it } from "vitest";

import { alarmStateNameOf } from "./alarm-selectors.js";
import { manualRig, softLabels, tapKey, therapyOf } from "./manual-rig.test-support.js";
import { modeOf } from "./selectors.js";

import type { MachineRig } from "./machine-rig.test-support.js";

/** The dialog that is open. */
function dialogOf(rig: MachineRig): string | undefined {
  return rig.snapshot().context.dialog?.kind;
}

describe("MonitorD3 sync dialogs", () => {
  it("D3-SYN-001 Enter Sync with sync off opens the Prompt dialog with Are you sure to enter [SYNC]?; Confirm has the focus", () => {
    const rig = manualRig();
    tapKey(rig, "soft2");
    const { dialog } = rig.snapshot().context;
    expect(dialog).toMatchObject({
      kind: "answers",
      titleKey: "device.monitorD3.screen.prompt",
      messageKey: "device.monitorD3.msg.areYouSureEnterSync",
      focus: 0,
    });
    expect(therapyOf(rig).manual?.sync.on).toBe(false);
  });

  it("D3-SYN-002 Confirm on soft2 switches sync on and closes the dialog; syncChanged on is sent once", () => {
    const rig = manualRig();
    tapKey(rig, "soft2");
    tapKey(rig, "soft2");
    expect(dialogOf(rig)).toBeUndefined();
    expect(therapyOf(rig).manual?.sync.on).toBe(true);
    expect(rig.actions.filter((action) => action.type === "syncChanged")).toMatchObject([
      { on: true },
    ]);
  });

  it("D3-SYN-002 the navigation knob moves the focus between Confirm and Cancel, and a press acts as that soft key", () => {
    const rig = manualRig();
    tapKey(rig, "soft2");
    rig.send({ type: "navKnob.rotateCw" });
    expect(rig.snapshot().context.dialog).toMatchObject({ focus: 1 });
    rig.send({ type: "navKnob.rotateCcw" });
    rig.send({ type: "navKnob.press" });
    expect(therapyOf(rig).manual?.sync.on).toBe(true);
  });

  it("D3-SYN-002 Cancel on soft3 and the knob press on it close the dialog with sync off; the dialog has no timeout", () => {
    const rig = manualRig();
    tapKey(rig, "soft2");
    rig.advance(10 * 60_000);
    expect(dialogOf(rig)).toBe("answers");
    tapKey(rig, "soft3");
    expect(dialogOf(rig)).toBeUndefined();
    expect(therapyOf(rig).manual?.sync.on).toBe(false);
    tapKey(rig, "soft2");
    rig.send({ type: "navKnob.rotateCw" });
    rig.send({ type: "navKnob.press" });
    expect(dialogOf(rig)).toBeUndefined();
    expect(therapyOf(rig).manual?.sync.on).toBe(false);
    expect(rig.actions.some((action) => action.type === "syncChanged")).toBe(false);
  });

  it("D3-SYN-003 with the dialog open the energy keys, charge and shock keep their effects and the dialog stays", () => {
    const rig = manualRig();
    tapKey(rig, "soft2");
    tapKey(rig, "energyUp");
    tapKey(rig, "charge");
    rig.advance(4400);
    tapKey(rig, "shock");
    expect(rig.actions.filter((action) => action.type === "defibrillate")).toMatchObject([
      { energyJ: 300, synchronized: false },
    ]);
    expect(dialogOf(rig)).toBe("answers");
  });

  it("D3-SYN-003 D3-SYN-019 leaving the mode closes the dialog with sync off, without syncChanged", () => {
    const rig = manualRig();
    tapKey(rig, "soft2");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(dialogOf(rig)).toBeUndefined();
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(therapyOf(rig).manual?.sync.on).toBe(false);
    expect(rig.actions.some((action) => action.type === "syncChanged")).toBe(false);
  });

  it("D3-SYN-021 D3-SET-491 with Remote Sync on Enter Sync opens Select Sync Mode; the focus starts on Local and the soft keys are blank", () => {
    const rig = manualRig({ manual: { remoteSync: true } });
    tapKey(rig, "soft2");
    expect(rig.snapshot().context.dialog).toEqual({ kind: "syncSource", focus: 0 });
    expect(softLabels(rig)).toEqual([undefined, undefined, undefined]);
  });

  it("D3-SYN-021 the knob moves the focus over Local, Remote and Exit and wraps", () => {
    const rig = manualRig({ manual: { remoteSync: true } });
    tapKey(rig, "soft2");
    const focuses: number[] = [];
    for (let detent = 0; detent < 4; detent += 1) {
      rig.send({ type: "navKnob.rotateCw" });
      focuses.push(rig.snapshot().context.dialog?.focus ?? -1);
    }
    expect(focuses).toEqual([1, 2, 0, 1]);
  });

  it("D3-SYN-022 Local switches sync on directly, without a confirmation dialog", () => {
    const rig = manualRig({ manual: { remoteSync: true } });
    tapKey(rig, "soft2");
    rig.send({ type: "navKnob.press" });
    expect(dialogOf(rig)).toBeUndefined();
    expect(therapyOf(rig).manual?.sync.on).toBe(true);
    expect(rig.actions.filter((action) => action.type === "syncChanged")).toMatchObject([
      { on: true },
    ]);
  });

  it("D3-SYN-022 Exit closes the dialog with sync off", () => {
    const rig = manualRig({ manual: { remoteSync: true } });
    tapKey(rig, "soft2");
    rig.send({ type: "navKnob.rotateCcw" });
    rig.send({ type: "navKnob.press" });
    expect(dialogOf(rig)).toBeUndefined();
    expect(therapyOf(rig).manual?.sync.on).toBe(false);
    expect(rig.snapshot().context.alarmState.name).toBe("off");
  });

  it("D3-SYN-022 D3-OPT-018 Remote closes the dialog with sync off and shows the Not Implemented notice; Remote Sync never appears", () => {
    const rig = manualRig({ manual: { remoteSync: true } });
    tapKey(rig, "soft2");
    rig.send({ type: "navKnob.rotateCw" });
    rig.send({ type: "navKnob.press" });
    expect(dialogOf(rig)).toBeUndefined();
    expect(therapyOf(rig).manual?.sync.on).toBe(false);
    expect(rig.snapshot().matches({ on: { notice: "shown" } })).toBe(true);
    rig.advance(3000);
    expect(rig.snapshot().matches({ on: { notice: "none" } })).toBe(true);
  });

  it("D3-SYN-019 sync exists only in Manual Defib mode: the sync events do nothing in the other modes", () => {
    const rig = manualRig({ position: "monitor" });
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(rig.snapshot().context.dialog).toBeUndefined();
    expect(rig.snapshot().context.therapy.manual).toBeUndefined();
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("normal");
  });

  it("D3-SND-021 Enter Sync, Confirm, Cancel and Exit Sync play tone-key only: sync has no sound of its own", () => {
    const rig = manualRig();
    tapKey(rig, "soft2");
    tapKey(rig, "soft3");
    tapKey(rig, "soft2");
    tapKey(rig, "soft2");
    tapKey(rig, "soft2");
    expect(rig.sound.plays.map((play) => play.id)).toEqual([
      "tone-startup",
      "tone-key",
      "tone-key",
      "tone-key",
      "tone-key",
      "tone-key",
    ]);
  });
});
