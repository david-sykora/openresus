import { describe, expect, it } from "vitest";

import type { DeviceAction } from "@openresus/protocol";

import { monitoringOf } from "../monitoring/rig.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import { DISCHARGE_DIM_MS, ENERGY_DELIVERED_MS, GREY_TILES_MS } from "./constants.js";
import { send, snapshotOf } from "./harness.test-support.js";
import {
  chargeUp,
  energyOf,
  inManual,
  manualMachine,
  shocksOf,
  tap,
} from "./therapy-rig.test-support.js";
import { tilesGrey } from "./therapy-view.js";

import type { SetupProfile } from "../setup-profile.js";
import type { MachineContext } from "./context.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

const PROTOCOL_PROFILE: SetupProfile = {
  ...factoryProfile,
  manual: { ...factoryProfile.manual, energyProtocolJ: [100, 150, 200] },
};

const NO_TONE_PROFILE: SetupProfile = {
  ...factoryProfile,
  manual: { ...factoryProfile.manual, shockTone: false },
};

/** The defibrillate actions the device sent. */
function shockActions(harness: Harness): readonly DeviceAction[] {
  return harness.actions.filter((action) => action.type === "defibrillate");
}

/** A charged device. */
function charged(options: HarnessOptions = {}): Harness {
  const harness = manualMachine({}, options);
  chargeUp(harness);
  return harness;
}

/** Charges and shocks. */
function shocked(options: HarnessOptions = {}): Harness {
  const harness = charged(options);
  tap(harness, "shock");
  return harness;
}

describe("shock", () => {
  it("TH088 L15-CTL-004 L15-MAN-021 SHOCK when charged delivers the energy and shows the discharge", () => {
    const harness = shocked();
    expect(inManual(harness, "discharge")).toBe(true);
    expect(shocksOf(harness)).toBe(1);
  });

  it("TH088 L15-MAN-021 sends the defibrillate action with the energy, the number and the time", () => {
    const harness = manualMachine();
    chargeUp(harness);
    const at = harness.clock.now();
    tap(harness, "shock");
    expect(shockActions(harness)).toHaveLength(1);
    const [action] = shockActions(harness);
    expect(action).toMatchObject({
      type: "defibrillate",
      energyJ: 200,
      synchronized: false,
      shockNumber: 1,
    });
    expect(snapshotOf(harness).context.therapy.shockAtMs).toBe(at);
  });

  it("TH088 L15-MAN-021 logs the shock with its number and energy", () => {
    const harness = shocked();
    expect(harness.logs.map((log) => log.text)).toContain("Shock 1, 200J");
  });

  it("TH088 L15-MAN-022 the shock counter grows with each shock and starts from 1", () => {
    const harness = shocked();
    harness.clock.advanceBy(DISCHARGE_DIM_MS + ENERGY_DELIVERED_MS);
    chargeUp(harness);
    tap(harness, "shock");
    expect(shocksOf(harness)).toBe(2);
    expect(harness.logs.map((log) => log.text)).toContain("Shock 2, 200J");
    expect(shockActions(harness)).toHaveLength(2);
  });

  it("TH088 L15-MAN-021 the charge and its tone end at the shock", () => {
    const harness = shocked();
    expect(harness.stoppedTones).toContain("tone-charged");
    expect(snapshotOf(harness).context.therapy.chargedAtMs).toBeUndefined();
  });

  it("TH088 L15-MAN-021 the shock removes no charge event: the log has no Charge removed", () => {
    const harness = shocked();
    expect(harness.logs.map((log) => log.text)).not.toContain("Charge removed");
  });

  it("TH089 L15-MAN-021 the discharge ends after exactly 0.3 s", () => {
    const harness = shocked();
    harness.clock.advanceBy(DISCHARGE_DIM_MS - 1);
    expect(inManual(harness, "discharge")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "energyDelivered")).toBe(true);
  });

  it("TH090 L15-MAN-021 Energy Delivered stays for exactly 2.5 s and the panel closes", () => {
    const harness = shocked();
    harness.clock.advanceBy(DISCHARGE_DIM_MS);
    harness.clock.advanceBy(ENERGY_DELIVERED_MS - 1);
    expect(inManual(harness, "energyDelivered")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH090 L15-MAN-024 OQ-285 the shock sets afterShock at once", () => {
    const harness = manualMachine();
    chargeUp(harness);
    expect(snapshotOf(harness).context.afterShock).toBe(false);
    tap(harness, "shock");
    expect(snapshotOf(harness).context.afterShock).toBe(true);
  });

  it("TH090 L15-MAN-021 the energy stays the selected one when there is no protocol", () => {
    const harness = shocked();
    harness.clock.advanceBy(DISCHARGE_DIM_MS + ENERGY_DELIVERED_MS);
    expect(energyOf(harness)).toBe(200);
  });

  it("TH090 L15-MAN-002 the energy of the next protocol entry is selected after the shock", () => {
    const harness = manualMachine({}, { setup: PROTOCOL_PROFILE });
    expect(energyOf(harness)).toBe(100);
    chargeUp(harness, 2900);
    tap(harness, "shock");
    harness.clock.advanceBy(DISCHARGE_DIM_MS + ENERGY_DELIVERED_MS);
    expect(energyOf(harness)).toBe(150);
    expect(shockActions(harness)[0]).toMatchObject({ energyJ: 100, shockNumber: 1 });
  });

  it("TH091 OQ-138 ENERGY SELECT during Energy Delivered opens the energy dialog", () => {
    const harness = shocked();
    harness.clock.advanceBy(DISCHARGE_DIM_MS + 500);
    tap(harness, "energyUp");
    expect(inManual(harness, "energySelect")).toBe(true);
  });

  it("TH091 OQ-138 CHARGE during Energy Delivered starts a new charge", () => {
    const harness = shocked();
    harness.clock.advanceBy(DISCHARGE_DIM_MS + 500);
    tap(harness, "charge");
    expect(inManual(harness, "charging")).toBe(true);
  });

  it("TH096 L15-CTL-004 L15-MAN-022 SHOCK does nothing outside the charged state", () => {
    const harness = manualMachine();
    tap(harness, "shock");
    expect(inManual(harness, "idle")).toBe(true);
    tap(harness, "energyUp");
    tap(harness, "shock");
    expect(inManual(harness, "energySelect")).toBe(true);
    tap(harness, "charge");
    harness.clock.advanceBy(1000);
    tap(harness, "shock");
    expect(inManual(harness, "charging")).toBe(true);
    expect(shockActions(harness)).toEqual([]);
    expect(shocksOf(harness)).toBe(0);
  });

  it("TH096 L15-MAN-022 SHOCK does nothing during the discharge and Energy Delivered", () => {
    const harness = shocked();
    tap(harness, "shock");
    harness.clock.advanceBy(DISCHARGE_DIM_MS);
    tap(harness, "shock");
    expect(shockActions(harness)).toHaveLength(1);
    expect(shocksOf(harness)).toBe(1);
  });

  it("TH088 L15-MAN-021 no control acts during the discharge", () => {
    const harness = shocked();
    tap(harness, "charge");
    tap(harness, "energyUp");
    send(harness, { type: "dial.press" });
    expect(inManual(harness, "discharge")).toBe(true);
  });

  it("TH089 L15-MAN-027 the battery tiles are grey for 1.0 s after the discharge ends", () => {
    const harness = shocked();
    harness.clock.advanceBy(DISCHARGE_DIM_MS);
    const context = (): MachineContext => snapshotOf(harness).context;
    expect(tilesGrey(context(), harness.clock.now())).toBe(true);
    harness.clock.advanceBy(GREY_TILES_MS - 1);
    expect(tilesGrey(context(), harness.clock.now())).toBe(true);
    harness.clock.advanceBy(1);
    expect(tilesGrey(context(), harness.clock.now())).toBe(false);
  });

  it("TH088 L15-MAN-026 OQ-288 the heart rate of the ECG shows dashes after the shock", () => {
    const harness = manualMachine();
    chargeUp(harness);
    send(harness, { type: "qrs.detected", at: harness.clock.now(), qrsMs: 90 });
    tap(harness, "shock");
    expect(monitoringOf(harness).ecg.hrReady).toBe(false);
  });
});

describe("shock tone", () => {
  it("L15-SND-010 the charged tone is not played when the setup switches the shock tone off", () => {
    const harness = manualMachine({}, { setup: NO_TONE_PROFILE });
    chargeUp(harness);
    expect(harness.tones).not.toContain("tone-charged");
    tap(harness, "shock");
    expect(harness.stoppedTones).not.toContain("tone-charged");
  });

  it("L15-SND-001 the charging tone plays also when the shock tone is off", () => {
    const harness = manualMachine({}, { setup: NO_TONE_PROFILE });
    tap(harness, "charge");
    expect(harness.tones).toContain("tone-charging");
  });
});
