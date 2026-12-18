import { describe, expect, it } from "vitest";

import { padsOff, padsOn } from "../machine/aed-rig.test-support.js";
import { BOOT_MS, powerOn, send, startMachine, tapOn } from "../machine/harness.test-support.js";
import { pacerMachine, pacingNow, pacingProfile } from "../machine/pacer-rig.test-support.js";
import { tap } from "../machine/therapy-rig.test-support.js";
import { monitoredMachine, showPatient } from "../monitoring/rig.test-support.js";
import { ASYSTOLE_RHYTHM } from "../screen/patient.test-support.js";

describe("sounds of the machine", () => {
  it("L15-SND-009 plays one tone-power-on when the status bar and tiles appear and no other sound during the self-test", () => {
    const harness = startMachine();
    tapOn(harness);
    harness.clock.advanceBy(BOOT_MS - 1);
    expect(harness.tones).toEqual([]);
    expect(harness.voices).toEqual([]);
    harness.clock.advanceBy(1);
    expect(harness.tones).toEqual(["tone-power-on"]);
  });

  it("L15-SND-009 plays tone-power-on once for each power on", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "press.on" });
    harness.clock.advanceBy(2000);
    send(harness, { type: "release.on" });
    powerOn(harness);
    expect(harness.tones).toEqual(["tone-power-on", "tone-power-on"]);
  });

  it("L15-SND-011 makes no sound for the SIZE and LEAD menus and their controls", () => {
    const harness = monitoredMachine();
    const before = harness.tones.length;
    send(harness, { type: "press.lead" });
    harness.clock.advanceBy(100);
    send(harness, { type: "press.lead" });
    send(harness, { type: "dial.rotate", delta: 1 });
    send(harness, { type: "dial.press" });
    send(harness, { type: "press.size" });
    send(harness, { type: "press.size" });
    send(harness, { type: "dial.rotate", delta: -1 });
    send(harness, { type: "press.home" });
    expect(harness.tones).toHaveLength(before);
    expect(harness.voices).toEqual([]);
  });

  it("L15-SND-011 makes no sound for CO2 Initializing", () => {
    const harness = monitoredMachine();
    const before = harness.tones.length;
    showPatient(harness, { attachments: { co2Line: true } });
    harness.clock.advanceBy(18_000);
    expect(harness.tones).toHaveLength(before);
  });

  it("L15-SND-011 makes no sound for a lead that comes off", () => {
    const harness = monitoredMachine();
    const before = harness.tones.length;
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: ["LL"] } } });
    harness.clock.advanceBy(1000);
    expect(harness.tones).toHaveLength(before);
  });

  it("L15-SND-001 plays the charging tone while the device charges and stops it at charge complete", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.charge" });
    send(harness, { type: "release.charge" });
    expect(harness.toneEffects.map((effect) => effect.id)).toContain("tone-charging");
    harness.clock.advanceBy(5699);
    expect(harness.stoppedTones).not.toContain("tone-charging");
    harness.clock.advanceBy(1);
    expect(harness.stoppedTones).toContain("tone-charging");
  });

  it("L15-SND-010 plays the charged tone from the moment the charge is complete", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.charge" });
    send(harness, { type: "release.charge" });
    harness.clock.advanceBy(5699);
    expect(harness.tones).not.toContain("tone-charged");
    harness.clock.advanceBy(1);
    expect(harness.tones).toContain("tone-charged");
  });

  it("L15-SND-010 stops the charged tone at the shock", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.charge" });
    harness.clock.advanceBy(5700);
    send(harness, { type: "press.shock" });
    expect(harness.stoppedTones).toContain("tone-charged");
  });

  it("L15-MAN-028 plays no voice prompt while charging, charged or after the shock", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.charge" });
    harness.clock.advanceBy(5700);
    send(harness, { type: "press.shock" });
    harness.clock.advanceBy(3000);
    expect(harness.voices).toEqual([]);
  });
});

describe("sounds of the pacer", () => {
  const ASYSTOLE = { rhythm: ASYSTOLE_RHYTHM } as const;

  it("L15-PAC-021 L15-PAC-023 L15-PAC-033 L15-SND-002 the refusals of ON, SYNC and CPR each play tone-alert once", () => {
    const harness = pacingNow(ASYSTOLE);
    harness.tones.length = 0;
    send(harness, { type: "press.on" });
    send(harness, { type: "release.on" });
    expect(harness.tones).toEqual(["tone-alert"]);
    tap(harness, "sync");
    expect(harness.tones).toEqual(["tone-alert", "tone-alert"]);
    tap(harness, "cpr");
    expect(harness.tones).toEqual(["tone-alert", "tone-alert", "tone-alert"]);
  });

  it("L15-PAC-030 L15-SND-002 PACER without a usable cable plays tone-alert and turns nothing on", () => {
    const harness = pacerMachine();
    send(harness, { type: "server.cableFault" });
    harness.tones.length = 0;
    tap(harness, "pacer");
    expect(harness.tones).toEqual(["tone-alert"]);
  });

  it("L15-PAC-011 PACER with the pads off plays tone-alert once and no electrodes-off sequence", () => {
    const harness = pacerMachine({ attachments: { pads: false } });
    harness.tones.length = 0;
    tap(harness, "pacer");
    harness.clock.advanceBy(60_000);
    expect(harness.tones).toEqual(["tone-alert"]);
  });

  it("L15-PAC-020 OQ-153 tone-priority3 plays once when the pads come off, every 30 s while the current is 0, and is silenced by the pads", () => {
    const harness = pacingNow(ASYSTOLE, { setup: pacingProfile({ currentMa: 40 }) });
    harness.tones.length = 0;
    padsOff(harness, ASYSTOLE);
    expect(harness.tones).toEqual(["tone-priority3"]);
    harness.clock.advanceBy(30_000);
    expect(harness.tones).toEqual(["tone-priority3", "tone-priority3"]);
    padsOn(harness, ASYSTOLE);
    expect(harness.stoppedTones).toContain("tone-priority3");
    harness.clock.advanceBy(30_000);
    expect(harness.tones).toHaveLength(3);
  });

  it("L15-PAC-035 OQ-153 no pulse click, no PACER tone and no beep at changes of rate, current or mode", () => {
    const harness = pacingNow(ASYSTOLE, { setup: pacingProfile({ currentMa: 40 }) });
    harness.tones.length = 0;
    tap(harness, "rateUp");
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    harness.clock.advanceBy(10_000);
    expect(harness.tones).toEqual([]);
    expect(harness.voices).toEqual([]);
  });
});
