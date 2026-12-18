import { describe, expect, it } from "vitest";

import { showPatient } from "../monitoring/rig.test-support.js";
import { messageKeys, send, snapshotOf } from "./harness.test-support.js";
import { energyOf, inManual, manualMachine, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** A device whose pads are off. */
function padsOff(): Harness {
  return manualMachine({ attachments: { pads: false } });
}

/** A device whose therapy cable is faulty. */
function cableFaulty(): Harness {
  const harness = manualMachine();
  send(harness, { type: "server.cableFault" });
  return harness;
}

/** A device in the Connect electrodes panel. */
function connectElectrodes(): Harness {
  const harness = padsOff();
  tap(harness, "charge");
  return harness;
}

/** A device in the Connect cable panel after CHARGE. */
function connectCable(): Harness {
  const harness = cableFaulty();
  tap(harness, "charge");
  return harness;
}

describe("charge refused", () => {
  it("TH074 L15-MAN-011 CHARGE with the pads off shows Connect electrodes without a tone or a voice", () => {
    const harness = padsOff();
    tap(harness, "charge");
    expect(inManual(harness, "connectElectrodes")).toBe(true);
    expect(harness.tones).toEqual(["tone-power-on"]);
    expect(harness.voices).toEqual([]);
    expect(messageKeys(harness)).not.toContain("cannotCharge");
  });

  it("TH074 L15-MAN-011 CHARGE in the energy dialog with the pads off shows Connect electrodes", () => {
    const harness = padsOff();
    tap(harness, "energyUp");
    tap(harness, "charge");
    expect(inManual(harness, "connectElectrodes")).toBe(true);
  });

  it("TH075 L15-MAN-017 CHARGE with the cable faulty shows Connect cable and Cannot Charge", () => {
    const harness = cableFaulty();
    tap(harness, "charge");
    expect(inManual(harness, "connectCable")).toBe(true);
    expect(messageKeys(harness)).toContain("cannotCharge");
  });

  it("TH075 L15-MAN-017 a faulty cable wins over pads that are off", () => {
    const harness = manualMachine({ attachments: { pads: false } });
    send(harness, { type: "server.cableFault" });
    tap(harness, "charge");
    expect(inManual(harness, "connectCable")).toBe(true);
  });

  it("TH076 L15-MAN-011 the pads put on close the panel and start no charge", () => {
    const harness = connectElectrodes();
    showPatient(harness);
    expect(inManual(harness, "idle")).toBe(true);
    expect(harness.tones).toEqual(["tone-power-on"]);
  });

  it("TH077 L15-MAN-017 the cable made ok closes the panel and removes Cannot Charge", () => {
    const harness = connectCable();
    send(harness, { type: "server.cableOk" });
    expect(inManual(harness, "idle")).toBe(true);
    expect(messageKeys(harness)).not.toContain("cannotCharge");
  });

  it("TH077 L15-MAN-017 the energy is not changed by the refused charge", () => {
    const harness = connectCable();
    send(harness, { type: "server.cableOk" });
    expect(energyOf(harness)).toBe(200);
  });

  it("TH092 L15-MAN-011 CHARGE in Connect electrodes shows the same panel again", () => {
    const harness = connectElectrodes();
    const since = snapshotOf(harness).context.therapy.panelSinceMs;
    harness.clock.advanceBy(500);
    tap(harness, "charge");
    expect(inManual(harness, "connectElectrodes")).toBe(true);
    expect(snapshotOf(harness).context.therapy.panelSinceMs).toBe(since);
  });

  it("TH092 L15-MAN-017 CHARGE in Connect cable keeps the panel and Cannot Charge", () => {
    const harness = connectCable();
    tap(harness, "charge");
    expect(inManual(harness, "connectCable")).toBe(true);
    expect(messageKeys(harness)).toContain("cannotCharge");
  });

  it("TH093 L15-MAN-005 ENERGY SELECT in Connect electrodes opens the energy dialog", () => {
    const harness = connectElectrodes();
    tap(harness, "energyUp");
    expect(inManual(harness, "energySelect")).toBe(true);
    expect(energyOf(harness)).toBe(200);
  });

  it("TH093 L15-MAN-005 ENERGY SELECT in Connect cable opens the dialog and removes Cannot Charge", () => {
    const harness = connectCable();
    tap(harness, "energyDown");
    expect(inManual(harness, "energySelect")).toBe(true);
    expect(messageKeys(harness)).not.toContain("cannotCharge");
  });

  it("TH094 L15-MAN-017 losing the cable in Connect electrodes shows Connect cable without Cannot Charge", () => {
    const harness = connectElectrodes();
    send(harness, { type: "server.cableFault" });
    expect(inManual(harness, "connectCable")).toBe(true);
    expect(messageKeys(harness)).not.toContain("cannotCharge");
  });
});

describe("patient adapter", () => {
  it("TH082 L15-MAN-020 raises padsOn and padsOff when the pads change", () => {
    const harness = manualMachine();
    harness.events.length = 0;
    showPatient(harness, { attachments: { pads: false } });
    showPatient(harness, { attachments: { pads: false } });
    showPatient(harness, { attachments: { pads: true } });
    expect(harness.events.filter((event) => event.startsWith("patient.pads"))).toEqual([
      "patient.padsOff",
      "patient.padsOn",
    ]);
  });

  it("L15-MAN-020 raises motionStart and motionStop when the motion flag changes", () => {
    const harness = manualMachine();
    harness.events.length = 0;
    showPatient(harness, { flags: { motion: true } });
    showPatient(harness, { flags: { motion: true } });
    showPatient(harness, { flags: { motion: false } });
    expect(harness.events.filter((event) => event.startsWith("patient.motion"))).toEqual([
      "patient.motionStart",
      "patient.motionStop",
    ]);
  });

  it("TH083 L15-MAN-017 raises cableOff and cableOn only when the cable state changes", () => {
    const harness = manualMachine();
    harness.events.length = 0;
    send(harness, { type: "server.cableFault" });
    send(harness, { type: "server.cableFault" });
    send(harness, { type: "server.cableOk" });
    send(harness, { type: "server.cableOk" });
    expect(harness.events.filter((event) => event.startsWith("patient.cable"))).toEqual([
      "patient.cableOff",
      "patient.cableOn",
    ]);
  });

  it("TH073 L15-MAN-010 a patient with the pads on from the start gives no padsOff event", () => {
    const harness = manualMachine();
    expect(harness.events).not.toContain("patient.padsOff");
    expect(harness.events).toContain("patient.padsOn");
  });
});
