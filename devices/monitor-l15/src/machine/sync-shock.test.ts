import { describe, expect, it } from "vitest";

import { showPatient } from "../monitoring/rig.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import {
  AUTO_DISARM_MS,
  DISARM_MS,
  ENERGY_DELIVERED_MS,
  GREY_TILES_MS,
  SYNC_BLANK_MS,
  SYNC_BLINK_MS,
  SYNC_DELIVERY_WINDOW_MS,
} from "./constants.js";
import { messageKeys, send, snapshotOf } from "./harness.test-support.js";
import { selectScreen } from "./screens.js";
import {
  chargedInSync,
  inSyncDischarge,
  isSyncArmed,
  ledIsLit,
  qrs,
  shockActions,
  syncAfterShockProfile,
  syncChanges,
  syncIsOn,
  syncMachine,
} from "./sync-rig.test-support.js";
import { CHARGE_200_MS, energyOf, inManual, shocksOf, tap } from "./therapy-rig.test-support.js";
import { tilesGrey } from "./therapy-view.js";

import type { SetupProfile } from "../setup-profile.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

/** SHOCK goes down and stays down. */
function holdShock(harness: Harness): void {
  send(harness, { type: "press.shock" });
}

function releaseShock(harness: Harness): void {
  send(harness, { type: "release.shock" });
}

/** A charged device in Sync mode with SHOCK held. */
function armed(): Harness {
  const harness = chargedInSync();
  holdShock(harness);
  return harness;
}

/** A synchronised shock: SHOCK held and a QRS sensed. */
function synchronisedShock(options: Parameters<typeof chargedInSync>[1] = {}): Harness {
  const harness = chargedInSync({}, options);
  holdShock(harness);
  harness.clock.advanceBy(20);
  qrs(harness, 20);
  return harness;
}

describe("held SHOCK in Sync mode", () => {
  it("TH107 L15-SYN-006 SHOCK held while charged waits for a QRS: nothing delivered, nothing changes", () => {
    const harness = chargedInSync();
    harness.tones.length = 0;
    harness.stoppedTones.length = 0;
    holdShock(harness);
    expect(isSyncArmed(harness)).toBe(true);
    expect(inManual(harness, "charged")).toBe(true);
    expect(shockActions(harness)).toEqual([]);
    expect(harness.stoppedTones).toEqual([]);
    expect(harness.tones).toEqual([]);
    expect(shocksOf(harness)).toBe(0);
  });

  it("TH107 L15-SYN-005 the SHOCK LED and the charged panel continue while SHOCK is held", () => {
    const harness = chargedInSync();
    const before = selectScreen(snapshotOf(harness));
    holdShock(harness);
    expect(selectScreen(snapshotOf(harness))).toBe(before);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-042");
    expect(snapshotOf(harness).context.therapy.chargedAtMs).toBeDefined();
    expect(ledIsLit(harness, "shock")).toBe(true);
  });

  it("L15-SYN-006 L15-MAN-022 SHOCK while charging does nothing", () => {
    const harness = syncMachine();
    tap(harness, "charge");
    holdShock(harness);
    expect(inManual(harness, "charging")).toBe(true);
    expect(isSyncArmed(harness)).toBe(false);
    harness.clock.advanceBy(CHARGE_200_MS);
    expect(isSyncArmed(harness)).toBe(false);
  });

  it("TH109 L15-SYN-006 OQ-141 releasing SHOCK before a QRS cancels and keeps the charge", () => {
    const harness = chargedInSync();
    harness.stoppedTones.length = 0;
    holdShock(harness);
    harness.clock.advanceBy(300);
    releaseShock(harness);
    expect(isSyncArmed(harness)).toBe(false);
    expect(inManual(harness, "charged")).toBe(true);
    expect(shockActions(harness)).toEqual([]);
    expect(syncIsOn(harness)).toBe(true);
    expect(harness.stoppedTones).toEqual([]);
  });

  it("TH109 L15-SYN-006 a QRS after the release delivers nothing and a new press arms again", () => {
    const harness = armed();
    releaseShock(harness);
    harness.clock.advanceBy(10);
    qrs(harness, 10);
    expect(shockActions(harness)).toEqual([]);
    holdShock(harness);
    expect(isSyncArmed(harness)).toBe(true);
    harness.clock.advanceBy(10);
    qrs(harness, 10);
    expect(shockActions(harness)).toHaveLength(1);
  });

  it("TH109 L15-SYN-006 a QRS that began before the press does not count", () => {
    const harness = chargedInSync();
    harness.clock.advanceBy(100);
    holdShock(harness);
    qrs(harness, 1);
    expect(isSyncArmed(harness)).toBe(true);
    expect(shockActions(harness)).toEqual([]);
  });

  it("TH108 L15-SYN-006 a QRS that begins at the instant of the press counts", () => {
    const harness = chargedInSync();
    harness.clock.advanceBy(100);
    holdShock(harness);
    qrs(harness, 0);
    expect(inSyncDischarge(harness)).toBe(true);
  });

  it("TH110 L15-SYN-007 without a QRS nothing happens: panel, tone and LEDs stay and no message is added", () => {
    const harness = armed();
    const messages = messageKeys(harness);
    harness.clock.advanceBy(AUTO_DISARM_MS / 2);
    expect(isSyncArmed(harness)).toBe(true);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-042");
    expect(ledIsLit(harness, "sync")).toBe(true);
    expect(messageKeys(harness)).toEqual(messages);
    expect(shockActions(harness)).toEqual([]);
  });

  it("TH110 L15-SYN-007 L15-MAN-020 the charge is removed 60 s after charge complete, SHOCK still held", () => {
    const harness = armed();
    harness.clock.advanceBy(AUTO_DISARM_MS - 1);
    expect(isSyncArmed(harness)).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "disarming")).toBe(true);
    expect(harness.logs.map((log) => log.text)).toContain("Charge removed");
    expect(syncIsOn(harness)).toBe(true);
    expect(shockActions(harness)).toEqual([]);
  });
});

describe("delivery at a sensed QRS", () => {
  it("TH108 L15-SYN-006 L15-SYN-008 delivers at the sensed QRS with the energy, the number and synchronized true", () => {
    const harness = chargedInSync();
    holdShock(harness);
    harness.clock.advanceBy(20);
    const at = harness.clock.now();
    qrs(harness, 20);
    expect(inSyncDischarge(harness)).toBe(true);
    expect(shockActions(harness)).toEqual([
      { type: "defibrillate", energyJ: 200, synchronized: true, shockNumber: 1, at },
    ]);
    expect(shocksOf(harness)).toBe(1);
  });

  it("TH108 L15-SYN-008 OQ-333 logs Shock X, NNNJ without an annotation", () => {
    const harness = synchronisedShock();
    expect(harness.logs.map((log) => log.text)).toContain("Shock 1, 200J");
  });

  it("TH108 L15-SYN-006 OQ-337 delivers within 60 ms of the onset of the QRS", () => {
    const harness = chargedInSync();
    holdShock(harness);
    harness.clock.advanceBy(SYNC_DELIVERY_WINDOW_MS);
    qrs(harness, SYNC_DELIVERY_WINDOW_MS);
    expect(inSyncDischarge(harness)).toBe(true);
  });

  it("TH108 L15-SYN-006 OQ-337 does not deliver at a QRS that is reported 61 ms after its onset", () => {
    const harness = chargedInSync();
    holdShock(harness);
    harness.clock.advanceBy(SYNC_DELIVERY_WINDOW_MS + 1);
    qrs(harness, SYNC_DELIVERY_WINDOW_MS + 1);
    expect(isSyncArmed(harness)).toBe(true);
    expect(shockActions(harness)).toEqual([]);
  });

  it("TH108 L15-SYN-006 OQ-337 delivers at the next QRS that is in time", () => {
    const harness = chargedInSync();
    holdShock(harness);
    harness.clock.advanceBy(100);
    qrs(harness, 100);
    harness.clock.advanceBy(500);
    qrs(harness, 30);
    expect(inSyncDischarge(harness)).toBe(true);
    expect(shockActions(harness)).toHaveLength(1);
  });

  it("TH108 L15-SYN-004 does not deliver at a QRS while channel 1 has no ECG source", () => {
    const harness = chargedInSync();
    holdShock(harness);
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } });
    harness.clock.advanceBy(20);
    qrs(harness, 20);
    expect(isSyncArmed(harness)).toBe(true);
    expect(shockActions(harness)).toEqual([]);
  });

  it("TH108 L15-SYN-006 a QRS without SHOCK held delivers nothing", () => {
    const harness = chargedInSync();
    qrs(harness);
    expect(shockActions(harness)).toEqual([]);
    expect(inManual(harness, "charged")).toBe(true);
  });

  it("TH108 L15-SYN-008 stops the charged tone and turns the SHOCK LED off", () => {
    const harness = synchronisedShock();
    expect(harness.stoppedTones).toContain("tone-charged");
    expect(ledIsLit(harness, "shock")).toBe(false);
  });

  it("TH108 L15-MAN-024 the energy returns to the selected one and the next protocol energy", () => {
    const harness = synchronisedShock();
    expect(energyOf(harness)).toBe(200);
    expect(snapshotOf(harness).context.afterShock).toBe(true);
  });

  it("TH108 L15-MAN-026 channel 1 restarts at the delivery and the HR shows dashes", () => {
    const harness = synchronisedShock();
    expect(snapshotOf(harness).context.therapy.shockAtMs).toBe(harness.clock.now());
    expect(snapshotOf(harness).context.monitoring.ecg.hrReady).toBe(false);
  });
});

describe("the blank screen and Energy delivered", () => {
  it("TH108 L15-SYN-008 SC-047 shows the blank screen for 0.35 s", () => {
    const harness = synchronisedShock();
    expect(selectScreen(snapshotOf(harness))).toBe("SC-047");
    harness.clock.advanceBy(SYNC_BLANK_MS - 1);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-047");
    harness.clock.advanceBy(1);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-044");
  });

  it("TH111 L15-SYN-008 L15-MAN-023 then Energy delivered shows for 2.5 s and the panel closes", () => {
    const harness = synchronisedShock();
    harness.clock.advanceBy(SYNC_BLANK_MS);
    expect(inManual(harness, "energyDelivered")).toBe(true);
    harness.clock.advanceBy(ENERGY_DELIVERED_MS - 1);
    expect(inManual(harness, "energyDelivered")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH111 L15-MAN-027 the battery tiles are grey for 1.0 s after the blank", () => {
    const harness = synchronisedShock();
    harness.clock.advanceBy(SYNC_BLANK_MS);
    expect(tilesGrey(snapshotOf(harness).context, harness.clock.now())).toBe(true);
    harness.clock.advanceBy(GREY_TILES_MS);
    expect(tilesGrey(snapshotOf(harness).context, harness.clock.now())).toBe(false);
  });

  it("TH108 L15-SYN-008 no control acts during the blank", () => {
    const harness = synchronisedShock();
    for (const control of ["charge", "shock", "sync", "analyze", "pacer", "energyUp"] as const) {
      tap(harness, control);
    }
    send(harness, { type: "dial.press" });
    expect(inSyncDischarge(harness)).toBe(true);
    expect(syncChanges(harness)).toEqual([true, false]);
    expect(shockActions(harness)).toHaveLength(1);
  });

  it("TH108 L15-SYN-008 the blank covers an open menu", () => {
    const harness = chargedInSync();
    holdShock(harness);
    send(harness, { type: "ui.open", id: "options" });
    harness.clock.advanceBy(20);
    qrs(harness, 20);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-047");
  });

  it("TH111 L15-SYN-008 the front-panel LEDs are not affected by the blank", () => {
    const harness = synchronisedShock(sourceOf(syncAfterShockProfile(factoryProfile)));
    harness.clock.advanceBy(SYNC_BLINK_MS);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-047");
    expect(ledIsLit(harness, "sync")).toBe(true);
  });
});

describe("Sync after the shock", () => {
  it("TH108 L15-SYN-009 turns Sync off at the discharge: message removed and LED off before Energy delivered", () => {
    const harness = synchronisedShock();
    expect(syncIsOn(harness)).toBe(false);
    expect(ledIsLit(harness, "sync")).toBe(false);
    expect(messageKeys(harness)).not.toContain("syncMode");
    expect(selectScreen(snapshotOf(harness))).toBe("SC-047");
  });

  it("TH108 L15-SYN-009 L15-SYN-011 reports the automatic turn-off after the shock", () => {
    const harness = synchronisedShock();
    expect(syncChanges(harness)).toEqual([true, false]);
    const kinds = harness.actions.map((action) => action.type);
    expect(kinds.indexOf("defibrillate")).toBeLessThan(kinds.lastIndexOf("syncChanged"));
    expect(harness.logs.map((log) => log.text)).toContain("Sync off");
  });

  it("TH090 L15-SYN-009 L15-MAN-024 Sync stays off when Energy delivered closes", () => {
    const harness = synchronisedShock();
    harness.clock.advanceBy(SYNC_BLANK_MS + ENERGY_DELIVERED_MS);
    expect(syncIsOn(harness)).toBe(false);
    expect(messageKeys(harness)).not.toContain("syncMode");
  });

  it("TH108 L15-SYN-009 OQ-285 with sync after shock Sync, the LED and Sync Mode remain", () => {
    const harness = synchronisedShock(sourceOf(syncAfterShockProfile(factoryProfile)));
    harness.clock.advanceBy(SYNC_BLINK_MS);
    expect(syncIsOn(harness)).toBe(true);
    expect(ledIsLit(harness, "sync")).toBe(true);
    expect(messageKeys(harness)).toContain("syncMode");
    expect(syncChanges(harness)).toEqual([true]);
    harness.clock.advanceBy(SYNC_BLANK_MS + ENERGY_DELIVERED_MS);
    expect(syncIsOn(harness)).toBe(true);
  });

  it("TH108 L15-SYN-009 with sync after shock the next charge is in Sync mode again", () => {
    const harness = synchronisedShock(sourceOf(syncAfterShockProfile(factoryProfile)));
    harness.clock.advanceBy(SYNC_BLANK_MS + ENERGY_DELIVERED_MS);
    tap(harness, "charge");
    harness.clock.advanceBy(5700);
    holdShock(harness);
    expect(isSyncArmed(harness)).toBe(true);
  });
});

/** Options of the harness with a setup profile. */
function sourceOf(setup: SetupProfile): HarnessOptions {
  return { setup };
}

describe("disarm while SHOCK is held", () => {
  it("TH112 L15-SYN-014 the speed dial disarms and Sync stays on", () => {
    const harness = armed();
    send(harness, { type: "dial.press" });
    expect(inManual(harness, "disarming")).toBe(true);
    expect(syncIsOn(harness)).toBe(true);
    harness.clock.advanceBy(DISARM_MS);
    expect(inManual(harness, "idle")).toBe(true);
    expect(syncIsOn(harness)).toBe(true);
  });

  it("TH112 L15-SYN-006 OQ-141 ENERGY SELECT disarms as in Manual mode", () => {
    const harness = armed();
    send(harness, { type: "press.energyUp" });
    expect(inManual(harness, "disarming")).toBe(true);
    expect(shockActions(harness)).toEqual([]);
  });

  it("TH112 L15-SYN-013 OQ-140 OQ-338 SYNC while SHOCK is held turns Sync off, keeps the charge and leaves the held state", () => {
    const harness = armed();
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(false);
    expect(isSyncArmed(harness)).toBe(false);
    expect(inManual(harness, "charged")).toBe(true);
    harness.clock.advanceBy(10);
    qrs(harness, 10);
    expect(shockActions(harness)).toEqual([]);
  });

  it("TH112 L15-SYN-014 the pads coming off disarm", () => {
    const harness = armed();
    send(harness, { type: "patient.padsOff" });
    expect(inManual(harness, "disarming")).toBe(true);
  });
});
