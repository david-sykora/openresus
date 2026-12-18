import { afterEach, describe, expect, it } from "vitest";

import { alarmStateNameOf } from "./alarm-selectors.js";
import { hold, letGo, tapKey } from "./manual-rig.test-support.js";
import {
  pacerOf,
  pacerRig,
  pacingChanges,
  showPatient,
  softWords,
  startPacing,
  statusKeyOf,
  stopPacing,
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

/** The tones the key presses played. */
function keyTones(rig: MachineRig): number {
  return rig.sound.plays.filter((play) => play.id === "tone-key").length;
}

describe("MonitorD3 pacer soft keys", () => {
  it("D3-PAC-026 stopped with every start condition met: Start Pacing, a blank soft2 and Alarm Reset", () => {
    expect(softWords(made())).toEqual(["startPacing", undefined, "alarmReset"]);
  });

  it("D3-PAC-026 soft3 reads Alarm Reset after the entry from Manual Defib mode, where the alarm state was off", () => {
    const rig = made({ position: "manual" });
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("off");
    expect(softWords(rig)[2]).toBeUndefined();
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("normal");
    expect(softWords(rig)[2]).toBe("alarmReset");
  });

  it("D3-PAC-027 stopped with the pads cable unplugged: soft1 and soft2 blank, soft3 as before", () => {
    const rig = made();
    rig.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    expect(softWords(rig)).toEqual([undefined, undefined, "alarmReset"]);
    expect(statusKeyOf(rig)).toBe("connectPadsCable");
  });

  it("D3-PAC-027 Start Pacing appears as soon as the last missing condition is met", () => {
    const rig = made({ pads: false });
    expect(softWords(rig)[0]).toBeUndefined();
    expect(statusKeyOf(rig)).toBe("applyPads");
    showPatient(rig, { attachments: { pads: true, ecgLeads: { set: "none", off: [] } } });
    expect(softWords(rig)[0]).toBeUndefined();
    expect(statusKeyOf(rig)).toBe("applyEcgElectrodes");
    showPatient(rig, { attachments: { pads: true } });
    expect(softWords(rig)[0]).toBe("startPacing");
    expect(statusKeyOf(rig)).toBeUndefined();
  });

  it("D3-PAC-027 pressing the blank soft1 while a condition is missing starts nothing and plays no tone", () => {
    const rig = made({ pads: false });
    const tones = keyTones(rig);
    tapKey(rig, "soft1");
    expect(pacerOf(rig).running).toBe(false);
    expect(keyTones(rig)).toBe(tones);
    expect(pacingChanges(rig)).toEqual([]);
  });

  it("D3-PAC-028 Start Pacing starts at once: status Pacing, soft keys Stop Pacing, 4:1 and Alarm Reset, with one tone-key", () => {
    const rig = made();
    const tones = keyTones(rig);
    startPacing(rig);
    expect(pacerOf(rig).running).toBe(true);
    expect(statusKeyOf(rig)).toBe("pacing");
    expect(softWords(rig)).toEqual(["stopPacing", "fourToOne", "alarmReset"]);
    expect(keyTones(rig) - tones).toBe(1);
  });

  it("D3-PAC-030 Stop Pacing stops at once, the soft keys of the stopped state return and the values stay", () => {
    const rig = made({ pacer: { rate: 90, output: 60 } });
    startPacing(rig);
    stopPacing(rig);
    expect(pacerOf(rig)).toMatchObject({ running: false, rate: 90, output: 60 });
    expect(statusKeyOf(rig)).toBeUndefined();
    expect(softWords(rig)).toEqual(["startPacing", undefined, "alarmReset"]);
    startPacing(rig);
    expect(pacerOf(rig)).toMatchObject({ running: true, rate: 90, output: 60 });
  });

  it("D3-PAC-030 after Stop Pacing no further pulse is delivered", () => {
    const rig = made({ pacer: { defaultMode: "fixed" } });
    startPacing(rig);
    rig.advance(1000);
    stopPacing(rig);
    const pulses = pacerOf(rig).pulses.length;
    rig.advance(10_000);
    expect(pacerOf(rig).pulses.length).toBe(pulses);
  });

  it("D3-PAC-033 4:1 pressed and held while pacing shows 4:1 Pacing, and the release returns to Pacing at once", () => {
    const rig = made();
    startPacing(rig);
    hold(rig, "soft2");
    expect(statusKeyOf(rig)).toBe("fourToOnePacing");
    expect(pacerOf(rig).rate).toBe(70);
    letGo(rig, "soft2");
    expect(statusKeyOf(rig)).toBe("pacing");
  });

  it("D3-PAC-034 soft2 is blank and does nothing while stopped: no tone, no report", () => {
    const rig = made();
    const tones = keyTones(rig);
    tapKey(rig, "soft2");
    expect(keyTones(rig)).toBe(tones);
    expect(pacerOf(rig).held).toBe(false);
    expect(pacingChanges(rig)).toEqual([]);
  });

  it("D3-PAC-034 a 4:1 hold ends when pacing stops, and a start while soft2 is still held paces at the set rate", () => {
    const rig = made();
    startPacing(rig);
    hold(rig, "soft2");
    stopPacing(rig);
    expect(pacerOf(rig).held).toBe(false);
    startPacing(rig);
    expect(pacerOf(rig).held).toBe(false);
    expect(statusKeyOf(rig)).toBe("pacing");
    const reports = pacingChanges(rig).length;
    letGo(rig, "soft2");
    expect(pacingChanges(rig)).toHaveLength(reports);
    expect(pacerOf(rig).held).toBe(false);
  });

  it("D3-PAC-017 the soft keys act while a menu panel is open over the lower screen, and the panel stays open", () => {
    const rig = made();
    tapKey(rig, "menu");
    const panel = rig.snapshot().context.panel;
    expect(panel).toBeDefined();
    startPacing(rig);
    expect(pacerOf(rig).running).toBe(true);
    expect(rig.snapshot().context.panel).toBeDefined();
    stopPacing(rig);
    expect(pacerOf(rig).running).toBe(false);
  });

  it("D3-PAC-024 a soft key ends a rate edit, keeps the value reached, and then acts normally", () => {
    const rig = made();
    rig.send({ type: "navKnob.press" });
    rig.send({ type: "navKnob.rotateCw" });
    expect(pacerOf(rig).rate).toBe(75);
    expect(rig.snapshot().context.edit).toBeDefined();
    startPacing(rig);
    expect(rig.snapshot().context.edit).toBeUndefined();
    expect(pacerOf(rig).rate).toBe(75);
    expect(pacerOf(rig).running).toBe(true);
  });

  it("D3-PAC-058 D3-SND-021 pacing plays no tone of its own: nothing at start, stop, 4:1, a value change or a pulse; only tone-key per key", () => {
    const rig = made({ pacer: { defaultMode: "fixed" } });
    startPacing(rig);
    hold(rig, "soft2");
    letGo(rig, "soft2");
    rig.send({ type: "pacer.setRate", rate: 90 });
    rig.send({ type: "pacer.setOutput", output: 80 });
    rig.advance(5000);
    stopPacing(rig);
    expect(new Set(rig.sound.plays.map((play) => play.id))).toEqual(
      new Set(["tone-startup", "tone-key"]),
    );
    expect(keyTones(rig)).toBe(3);
  });
});
