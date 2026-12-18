import { machineSetup } from "../machine-setup.js";

/**
 * The `power` region (PW01 to PW12): the supply, the level of the battery in
 * use and the charge. The batteries and auxiliary power are set at the top
 * level (TOP16, PW01); these three parallel parts read them and follow the
 * result with eventless transitions, so every change is evaluated at once.
 */
export const powerRegion = machineSetup.createStateConfig({
  type: "parallel",
  states: {
    /** PW07, PW08, PW06, PW12: battery or auxiliary supply. */
    supply: {
      initial: "battery",
      states: {
        battery: {
          entry: ["resetDrainClock", "raisePowerEvaluate"],
          always: { guard: "auxConnected", target: "aux" },
          after: {
            batteryTick: {
              guard: "drainEnabled",
              target: "battery",
              reenter: true,
              actions: "drainBattery",
            },
          },
          on: {
            "power.evaluate": {
              guard: "noUsableCapacity",
              actions: machineSetup.raise({ type: "power.exhausted" }),
            },
          },
        },
        aux: {
          always: { guard: "noAuxConnected", target: "battery" },
        },
      },
    },
    /** PW02 to PW05: the level of the battery in use and its messages. */
    level: {
      initial: "ok",
      states: {
        ok: {
          always: [
            { guard: { type: "levelIs", params: { kind: "low" } }, target: "low" },
            { guard: { type: "levelIs", params: { kind: "veryLow" } }, target: "veryLow" },
          ],
        },
        low: {
          entry: "announceLow",
          exit: "retractLow",
          always: [
            { guard: { type: "levelIs", params: { kind: "veryLow" } }, target: "veryLow" },
            { guard: { type: "levelIs", params: { kind: "ok" } }, target: "ok" },
            { guard: "announcedWellChanged", target: "low", reenter: true },
          ],
        },
        veryLow: {
          entry: "announceVeryLow",
          exit: "retractVeryLow",
          always: [
            { guard: { type: "levelIs", params: { kind: "ok" } }, target: "ok" },
            { guard: { type: "levelIs", params: { kind: "low" } }, target: "low" },
            { guard: "announcedWellChanged", target: "veryLow", reenter: true },
            /** PW04: the other battery takes over; the result is evaluated again. */
            { guard: "otherBatteryTakesOver", actions: "switchInUse" },
          ],
        },
      },
    },
    /** PW10, PW11: what the batteries do on auxiliary power. */
    charge: {
      initial: "none",
      states: {
        none: {
          always: [
            { guard: { type: "chargeIs", params: { kind: "charging" } }, target: "charging" },
            { guard: { type: "chargeIs", params: { kind: "full" } }, target: "full" },
            { guard: { type: "chargeIs", params: { kind: "failed" } }, target: "failed" },
          ],
        },
        charging: {
          entry: "markChargingStart",
          exit: "clearChargingStart",
          always: [
            { guard: { type: "chargeIs", params: { kind: "full" } }, target: "full" },
            { guard: { type: "chargeIs", params: { kind: "failed" } }, target: "failed" },
            { guard: { type: "chargeIs", params: { kind: "none" } }, target: "none" },
          ],
        },
        full: {
          always: [
            { guard: { type: "chargeIs", params: { kind: "charging" } }, target: "charging" },
            { guard: { type: "chargeIs", params: { kind: "failed" } }, target: "failed" },
            { guard: { type: "chargeIs", params: { kind: "none" } }, target: "none" },
          ],
        },
        failed: {
          entry: "announceChargeFailure",
          exit: "retractChargeFailure",
          always: [
            { guard: { type: "chargeIs", params: { kind: "charging" } }, target: "charging" },
            { guard: { type: "chargeIs", params: { kind: "full" } }, target: "full" },
            { guard: { type: "chargeIs", params: { kind: "none" } }, target: "none" },
            { guard: "chargeFailureChanged", target: "failed", reenter: true },
          ],
        },
      },
    },
  },
});
