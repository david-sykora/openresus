import { describe, expect, it } from "vitest";

import { showPatient } from "../monitoring/rig.test-support.js";
import { DISARM_MESSAGE_DELAY_MS, DISARM_MESSAGE_MS, DISARM_MS } from "./constants.js";
import {
  holdOnToPowerOff,
  messageKeys,
  powerOn,
  send,
  snapshotOf,
} from "./harness.test-support.js";
import {
  chargeUp,
  energyOf,
  inManual,
  manualMachine,
  tap,
  therapyTones,
} from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** A device charging for 2 s. */
function charging(): Harness {
  const harness = manualMachine();
  tap(harness, "charge");
  harness.clock.advanceBy(2000);
  return harness;
}

/** A device with the charge complete. */
function charged(): Harness {
  const harness = manualMachine();
  chargeUp(harness);
  return harness;
}

const STATES: readonly (readonly [string, () => Harness])[] = [
  ["charging", charging],
  ["charged", charged],
];

describe.each(STATES)("disarm while %s", (_name, start) => {
  it("TH079 L15-MAN-020 pressing the speed dial disarms", () => {
    const harness = start();
    send(harness, { type: "dial.press" });
    expect(inManual(harness, "disarming")).toBe(true);
  });

  it("TH081 L15-MAN-005 ENERGY SELECT up disarms, raises the energy one level and opens the dialog", () => {
    const harness = start();
    tap(harness, "energyUp");
    expect(inManual(harness, "disarming")).toBe(true);
    expect(energyOf(harness)).toBe(225);
    harness.clock.advanceBy(DISARM_MS);
    expect(inManual(harness, "energySelect")).toBe(true);
    expect(energyOf(harness)).toBe(225);
  });

  it("TH081 L15-MAN-005 ENERGY SELECT down disarms, lowers the energy one level and opens the dialog", () => {
    const harness = start();
    tap(harness, "energyDown");
    expect(energyOf(harness)).toBe(175);
    harness.clock.advanceBy(DISARM_MS);
    expect(inManual(harness, "energySelect")).toBe(true);
  });

  it("TH082 L15-MAN-020 removing the pads disarms", () => {
    const harness = start();
    showPatient(harness, { attachments: { pads: false } });
    expect(inManual(harness, "disarming")).toBe(true);
    harness.clock.advanceBy(DISARM_MS);
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH083 L15-MAN-020 losing the cable disarms and Connect cable follows without Cannot Charge", () => {
    const harness = start();
    send(harness, { type: "server.cableFault" });
    expect(inManual(harness, "disarming")).toBe(true);
    harness.clock.advanceBy(DISARM_MS - 1);
    expect(inManual(harness, "disarming")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "connectCable")).toBe(true);
    expect(messageKeys(harness)).not.toContain("cannotCharge");
  });

  it("TH084 L15-MAN-016 L15-MAN-020 PACER disarms (the pacer region starts the pacing at the same press)", () => {
    const harness = start();
    tap(harness, "pacer");
    expect(inManual(harness, "disarming")).toBe(true);
  });

  it("L15-MAN-020 every cause removes the tones, logs Charge removed and leaves the energy", () => {
    const harness = start();
    send(harness, { type: "dial.press" });
    expect(harness.stoppedTones).toContain("tone-charging");
    expect(harness.logs.map((log) => log.text)).toContain("Charge removed");
    expect(energyOf(harness)).toBe(200);
  });

  it("TH079 L15-MAN-020 the disarm ends with the idle state after 2.8 s", () => {
    const harness = start();
    send(harness, { type: "dial.press" });
    harness.clock.advanceBy(DISARM_MS - 1);
    expect(inManual(harness, "disarming")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH085 L15-MAN-020 Disarming... appears 0.4 s after the cause", () => {
    const harness = start();
    send(harness, { type: "dial.press" });
    expect(messageKeys(harness)).not.toContain("disarming");
    harness.clock.advanceBy(DISARM_MESSAGE_DELAY_MS - 1);
    expect(messageKeys(harness)).not.toContain("disarming");
    harness.clock.advanceBy(1);
    expect(messageKeys(harness)).toContain("disarming");
  });

  it("TH085 TH086 L15-MAN-020 Disarming... stays for 2.4 s and is gone when the sequence ends", () => {
    const harness = start();
    send(harness, { type: "dial.press" });
    harness.clock.advanceBy(DISARM_MESSAGE_DELAY_MS + DISARM_MESSAGE_MS - 1);
    expect(messageKeys(harness)).toContain("disarming");
    harness.clock.advanceBy(1);
    expect(messageKeys(harness)).not.toContain("disarming");
    expect(DISARM_MESSAGE_DELAY_MS + DISARM_MESSAGE_MS).toBe(DISARM_MS);
  });

  it("TH087 L15-MAN-005 ENERGY SELECT during the sequence opens the dialog with the energy unchanged", () => {
    const harness = start();
    send(harness, { type: "dial.press" });
    harness.clock.advanceBy(1000);
    tap(harness, "energyUp");
    expect(inManual(harness, "energySelect")).toBe(true);
    expect(energyOf(harness)).toBe(200);
  });

  it("TH087 L15-MAN-010 CHARGE during the sequence starts a new charge", () => {
    const harness = start();
    send(harness, { type: "dial.press" });
    harness.clock.advanceBy(1000);
    tap(harness, "charge");
    expect(inManual(harness, "charging")).toBe(true);
  });
});

describe("disarm only", () => {
  it("TH080 L15-MAN-019 the automatic disarm after 60 s shows Disarming... and ends idle", () => {
    const harness = charged();
    harness.clock.advanceBy(60_000);
    expect(inManual(harness, "disarming")).toBe(true);
    expect(therapyTones(harness)).toContain("tone-charged");
    expect(harness.stoppedTones).toContain("tone-charged");
    harness.clock.advanceBy(DISARM_MS);
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH087 L15-MAN-020 OQ-283 Disarming... stays for its 2.4 s when the sequence is left early", () => {
    const harness = charged();
    send(harness, { type: "dial.press" });
    harness.clock.advanceBy(1000);
    tap(harness, "energyUp");
    expect(inManual(harness, "energySelect")).toBe(true);
    expect(messageKeys(harness)).toContain("disarming");
    harness.clock.advanceBy(DISARM_MESSAGE_DELAY_MS + DISARM_MESSAGE_MS - 1000 - 1);
    expect(messageKeys(harness)).toContain("disarming");
    harness.clock.advanceBy(1);
    expect(messageKeys(harness)).not.toContain("disarming");
  });

  it("TH087 L15-MAN-020 OQ-283 shows no Disarming... when the sequence is left within 0.4 s", () => {
    const harness = charged();
    send(harness, { type: "dial.press" });
    harness.clock.advanceBy(100);
    tap(harness, "energyUp");
    harness.clock.advanceBy(5000);
    expect(messageKeys(harness)).not.toContain("disarming");
  });

  it("TH083 L15-MAN-020 the cable lost during the sequence leads to Connect cable after the message", () => {
    const harness = charged();
    send(harness, { type: "dial.press" });
    harness.clock.advanceBy(1000);
    send(harness, { type: "server.cableFault" });
    expect(inManual(harness, "disarming")).toBe(true);
    harness.clock.advanceBy(DISARM_MS - 1000);
    expect(inManual(harness, "connectCable")).toBe(true);
  });

  it("TH079 X16 the dial press disarms only while no menu is open over the panel", () => {
    const harness = charged();
    tap(harness, "options");
    send(harness, { type: "dial.press" });
    expect(snapshotOf(harness).context.menu).toBeDefined();
    expect(inManual(harness, "charged")).toBe(true);
  });

  it("TOP11 L15-MAN-020 ON held for 2 s removes the charge silently", () => {
    const harness = charged();
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(harness.logs.map((log) => log.text)).not.toContain("Charge removed");
    expect(harness.stoppedTones).toContain("tone-charged");
    expect(snapshotOf(harness).context.therapy.chargedAtMs).toBeUndefined();
  });

  it("TOP11 L15-MAN-020 a device switched on again is not charged", () => {
    const harness = charged();
    holdOnToPowerOff(harness);
    powerOn(harness);
    showPatient(harness);
    expect(inManual(harness, "idle")).toBe(true);
    expect(messageKeys(harness)).not.toContain("disarming");
  });
});
