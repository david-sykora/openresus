import { describe, expect, it } from "vitest";

import { selectMessages } from "../messages/select-messages.js";
import { shownMessages } from "../monitoring/rig.test-support.js";
import { DISARM_MESSAGE_DELAY_MS, DISCHARGE_DIM_MS } from "./constants.js";
import { messageKeys, send, snapshotOf } from "./harness.test-support.js";
import {
  PACING_MACHINE,
  chargedInSync,
  ledIsLit,
  settledManual,
  syncChanges,
  syncIsOn,
  syncMachine,
} from "./sync-rig.test-support.js";
import { CHARGE_200_MS, chargeUp, energyOf, inManual, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The rows of the message area as message keys. */
interface RowKeys {
  readonly upper?: string;
  readonly lower?: string;
}

function rows(harness: Harness): RowKeys {
  const { upper, lower } = selectMessages(snapshotOf(harness).context.messages);
  return {
    ...(upper === undefined ? {} : { upper: upper.key }),
    ...(lower === undefined ? {} : { lower: lower.key }),
  };
}

describe("SYNC in Manual mode", () => {
  it("TH100 L15-SYN-001 L15-CTL-009 L15-CTL-084 turns Sync on with the LED lit and Sync Mode in message row 2", () => {
    const harness = settledManual();
    expect(ledIsLit(harness, "sync")).toBe(false);
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(true);
    expect(ledIsLit(harness, "sync")).toBe(true);
    expect(rows(harness)).toEqual({ lower: "syncMode" });
  });

  it("TH100 L15-SYN-001 is silent", () => {
    const harness = settledManual();
    tap(harness, "sync");
    expect(harness.tones.filter((tone) => tone !== "tone-power-on")).toEqual([]);
    expect(harness.voices).toEqual([]);
  });

  it("TH101 L15-SYN-001 turns Sync off with the LED off and the message removed", () => {
    const harness = syncMachine();
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(false);
    expect(ledIsLit(harness, "sync")).toBe(false);
    expect(shownMessages(harness)).toEqual([]);
  });

  it("TH100 TH101 L15-SYN-011 sends syncChanged and logs every change", () => {
    const harness = settledManual();
    tap(harness, "sync");
    tap(harness, "sync");
    expect(syncChanges(harness)).toEqual([true, false]);
    expect(harness.logs.map((log) => log.text).filter((text) => text.startsWith("Sync"))).toEqual([
      "Sync on",
      "Sync off",
    ]);
  });

  it("TH100 L15-SYN-011 stamps syncChanged with the session time of the press", () => {
    const harness = settledManual();
    harness.clock.advanceBy(1234);
    tap(harness, "sync");
    const action = harness.actions.find((candidate) => candidate.type === "syncChanged");
    expect(action).toMatchObject({ type: "syncChanged", on: true, at: harness.clock.now() });
  });

  it("TH100 L15-SYN-001 works in the energy dialog", () => {
    const harness = settledManual();
    send(harness, { type: "press.energyUp" });
    expect(inManual(harness, "energySelect")).toBe(true);
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(true);
    expect(inManual(harness, "energySelect")).toBe(true);
  });
});

describe("SYNC in the other Manual states", () => {
  it("TH100 L15-SYN-001 turns Sync on during Energy delivered", () => {
    const harness = settledManual();
    chargeUp(harness);
    tap(harness, "shock");
    harness.clock.advanceBy(DISCHARGE_DIM_MS);
    expect(inManual(harness, "energyDelivered")).toBe(true);
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(true);
    expect(inManual(harness, "energyDelivered")).toBe(true);
  });

  it("TH100 L15-SYN-001 turns Sync on in the disarm sequence", () => {
    const harness = settledManual();
    chargeUp(harness);
    send(harness, { type: "dial.press" });
    expect(inManual(harness, "disarming")).toBe(true);
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(true);
    expect(inManual(harness, "disarming")).toBe(true);
  });

  it("TH100 L15-SYN-001 has no effect during the 0.3 s discharge of an asynchronous shock", () => {
    const harness = settledManual();
    chargeUp(harness);
    tap(harness, "shock");
    expect(inManual(harness, "discharge")).toBe(true);
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(false);
  });

  it("TH100 L15-SYN-001 turns Sync on on the connect electrodes panel", () => {
    const harness = settledManual({ attachments: { pads: false } });
    tap(harness, "charge");
    expect(inManual(harness, "connectElectrodes")).toBe(true);
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(true);
  });
});

describe("SYNC while the pacer is on", () => {
  it("TH102 L15-SYN-002 OQ-070 refuses Sync with the alert tone and Pacing in Progress", () => {
    const harness = settledManual({}, { machine: PACING_MACHINE });
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(false);
    expect(harness.tones).toContain("tone-alert");
    expect(messageKeys(harness)).toContain("pacingInProgress");
    expect(syncChanges(harness)).toEqual([]);
    expect(ledIsLit(harness, "sync")).toBe(false);
  });

  it("TH102 L15-SYN-002 the message goes after 3 s", () => {
    const harness = settledManual({}, { machine: PACING_MACHINE });
    tap(harness, "sync");
    harness.clock.advanceBy(3000);
    expect(messageKeys(harness)).not.toContain("pacingInProgress");
  });
});

describe("SYNC while charging or charged", () => {
  it("TH106 L15-SYN-013 OQ-140 turns Sync on while charging and keeps the charge", () => {
    const harness = settledManual();
    tap(harness, "charge");
    harness.clock.advanceBy(1000);
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(true);
    expect(inManual(harness, "charging")).toBe(true);
    harness.clock.advanceBy(CHARGE_200_MS);
    expect(inManual(harness, "charged")).toBe(true);
  });

  it("TH106 L15-SYN-013 OQ-140 turns Sync on while charged and keeps the charge, the panel and the tone", () => {
    const harness = settledManual();
    chargeUp(harness);
    harness.stoppedTones.length = 0;
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(true);
    expect(inManual(harness, "charged")).toBe(true);
    expect(harness.stoppedTones).toEqual([]);
    expect(syncChanges(harness)).toEqual([true]);
  });

  it("TH106 L15-SYN-013 OQ-140 turns Sync off while charged and keeps the charge", () => {
    const harness = chargedInSync();
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(false);
    expect(inManual(harness, "charged")).toBe(true);
    expect(syncChanges(harness)).toEqual([true, false]);
    expect(shownMessages(harness)).toEqual([]);
  });

  it("L15-SYN-013 a SHOCK after SYNC uses the new mode", () => {
    const harness = chargedInSync();
    tap(harness, "sync");
    tap(harness, "shock");
    expect(inManual(harness, "discharge")).toBe(true);
    expect(harness.actions.find((action) => action.type === "defibrillate")).toMatchObject({
      synchronized: false,
    });
  });
});

describe("energy and charge in Sync mode", () => {
  it("L15-SYN-005 selects the energy as in Manual mode and keeps Sync Mode", () => {
    const harness = syncMachine();
    send(harness, { type: "press.energyUp" });
    send(harness, { type: "press.energyUp" });
    // The first press opens the dialog with the energy unchanged (OQ-136).
    expect(energyOf(harness)).toBe(225);
    expect(rows(harness)).toEqual({ lower: "syncMode" });
  });

  it("TH104 L15-SYN-005 charges as in Manual mode with Sync Mode kept", () => {
    const harness = syncMachine();
    tap(harness, "charge");
    expect(inManual(harness, "charging")).toBe(true);
    expect(harness.tones).toContain("tone-charging");
    harness.clock.advanceBy(CHARGE_200_MS);
    expect(inManual(harness, "charged")).toBe(true);
    expect(harness.tones).toContain("tone-charged");
    expect(syncIsOn(harness)).toBe(true);
    expect(rows(harness)).toEqual({ lower: "syncMode" });
  });

  it("TH074 L15-SYN-005 CHARGE with Sync on and the pads off shows the connect electrodes panel", () => {
    const harness = syncMachine({
      attachments: { pads: false, ecgLeads: { set: "limb5", off: [] } },
    });
    tap(harness, "charge");
    expect(inManual(harness, "connectElectrodes")).toBe(true);
    expect(syncIsOn(harness)).toBe(true);
  });
});

describe("Sync Mode in the message area", () => {
  it("L15-SYN-014 OQ-147 Sync Mode moves to row 1 while Disarming... uses row 2", () => {
    const harness = chargedInSync();
    send(harness, { type: "dial.press" });
    harness.clock.advanceBy(DISARM_MESSAGE_DELAY_MS);
    expect(rows(harness)).toEqual({ upper: "syncMode", lower: "disarming" });
    harness.clock.advanceBy(2400);
    expect(rows(harness)).toEqual({ lower: "syncMode" });
  });

  it("L15-SYN-014 OQ-147 Sync Mode moves to row 1 while Cannot Charge uses row 2", () => {
    const harness = syncMachine();
    send(harness, { type: "server.cableFault" });
    tap(harness, "charge");
    expect(rows(harness)).toEqual({ upper: "syncMode", lower: "cannotCharge" });
  });

  it("L15-SYN-014 OQ-147 Sync Mode moves back to row 2 when the other message goes", () => {
    const harness = syncMachine();
    send(harness, { type: "msg.add", key: "disarming", durationMs: 500 });
    expect(rows(harness)).toEqual({ upper: "syncMode", lower: "disarming" });
    harness.clock.advanceBy(500);
    expect(rows(harness)).toEqual({ lower: "syncMode" });
  });
});
