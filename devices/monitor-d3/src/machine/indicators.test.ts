import { afterEach, describe, expect, it } from "vitest";

import { SetupProfileIdSchema, monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { NO_ALARM, alarmDriveOf } from "./alarm-drive.js";
import { indicatorsOf, lampOf } from "./indicators.js";
import { createRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { SHOCK_LIGHT_OFF, shockLightOf, shockLitAt } from "./shock-light.js";

import type { Indicators } from "./indicators.js";
import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

function rigOf(setup: MonitorD3SetupProfile): MachineRig {
  const rig = createRig({ setup });
  rigs.push(rig);
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The status window of a rig at the current time, as `ac battery service ok`. */
function window(rig: MachineRig): string {
  const light = indicatorsOf(rig.snapshot(), rig.clock.now());
  return [light.ledAc, light.ledBattery, light.ledService, light.ledOk].join(" ");
}

/** The status window of the supplies in the state `off`, as `ac battery service ok`. */
const OFF_ROWS = [
  ["mains off, battery 100 (factory)", false, 100, "false off false false"],
  ["mains on, battery 100 (als-training)", true, 100, "true green false true"],
  ["mains on, battery 84", true, 84, "true amber false true"],
  ["mains on, battery 0 % present", true, 0, "true amber false true"],
  ["mains off, battery 50", false, 50, "false off false false"],
  ["mains on, no battery, indicator on", true, "absent", "true off true false"],
] as const;

describe("MonitorD3 indicators: the status window", () => {
  it.each(OFF_ROWS)(
    "D3-PWR-060 D3-PWR-061 D3-PWR-062 D3-PWR-063 D3-CTL-071 off: %s",
    (_name, mains, battery, expected) => {
      const rig = rigOf(withBattery(battery, withMains(mains)));
      expect(window(rig)).toBe(expected);
    },
  );

  it("D3-PWR-060 ledAc is lit while mains is on and unlit while mains is off, in every power state", () => {
    const rig = rigOf(withBattery(100, withMains(true)));
    const ac = (): boolean => indicatorsOf(rig.snapshot(), rig.clock.now()).ledAc;
    const seen: boolean[] = [ac()];
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    seen.push(ac());
    rig.advance(4000);
    seen.push(ac());
    rig.send({ type: "modeKnob.turn", position: "off" });
    seen.push(ac());
    rig.advance(10_000);
    seen.push(ac());
    rig.advance(2500);
    seen.push(ac());
    expect(seen).toEqual([true, true, true, true, true, true]);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(ac()).toBe(false);
  });

  it("D3-PWR-061 ledBattery on battery: green while switched on, starting and the shut-down phases included, unlit in off and noPower", () => {
    const rig = rigOf(withBattery(50, withMains(false)));
    const battery = (): string => indicatorsOf(rig.snapshot(), rig.clock.now()).ledBattery;
    const seen = [battery()];
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    seen.push(battery());
    rig.advance(4000);
    seen.push(battery());
    rig.send({ type: "modeKnob.turn", position: "off" });
    seen.push(battery());
    rig.advance(10_500);
    seen.push(battery());
    rig.advance(2000);
    seen.push(battery());
    expect(seen).toEqual(["off", "green", "green", "green", "green", "off"]);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.send({ type: "server.setBattery", level: 0, source: "instructor" });
    expect(rig.power()).toBe("noPower");
    expect(battery()).toBe("off");
  });

  it("D3-PWR-061 ledBattery on mains is amber below 100 % and green at 100 %", () => {
    const rig = rigOf(withBattery(99.9, withMains(true)));
    const battery = (): string => indicatorsOf(rig.snapshot(), rig.clock.now()).ledBattery;
    expect(battery()).toBe("amber");
    rig.send({ type: "server.setBattery", level: 100, source: "instructor" });
    expect(battery()).toBe("green");
  });

  it("D3-PWR-063 ledOk is lit while mains is on or the device is switched on, and unlit otherwise", () => {
    const rig = rigOf(withBattery(50, withMains(false)));
    const ok = (): boolean => indicatorsOf(rig.snapshot(), rig.clock.now()).ledOk;
    expect(ok()).toBe(false);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(ok()).toBe(true);
    rig.advance(4000);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_500);
    expect(rig.power()).toBe("off");
    expect(ok()).toBe(false);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(ok()).toBe(true);
  });
});

describe("MonitorD3 indicators: ledService", () => {
  it("D3-PWR-062 D3-CTL-072 OQ-2402 ledService flashes 0.5 s red and 0.5 s unlit from the moment the condition began, the red phase first", () => {
    const rig = rigOf(withBattery("absent", withMains(true)));
    const lit = (): boolean => indicatorsOf(rig.snapshot(), rig.clock.now()).ledService;
    const phases = [0, 250, 499, 500, 999, 1000, 1499, 1500].map((ms) => {
      rig.advance(ms - rig.clock.now());
      return lit();
    });
    expect(phases).toEqual([true, true, true, false, false, true, true, false]);
  });

  it("D3-PWR-062 OQ-2402 the red phase starts when the condition begins, not at time 0: a battery taken out at 700 ms is red from 700 ms to 1200 ms", () => {
    const rig = rigOf(withBattery(80, withMains(true)));
    rig.advance(700);
    rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
    const lit = (ms: number): boolean => {
      rig.advance(ms - rig.clock.now());
      return indicatorsOf(rig.snapshot(), rig.clock.now()).ledService;
    };
    expect([700, 1199, 1200, 1699, 1700].map(lit)).toEqual([true, true, false, false, true]);
    rig.send({ type: "server.setBattery", level: 90, source: "instructor" });
    expect(lit(1800)).toBe(false);
    expect(rig.snapshot().context.serviceFlashFrom).toBeUndefined();
  });

  it("D3-PWR-062 ledService flashes in every power state while the condition holds: off, starting, on, the shut-down phases", () => {
    const rig = rigOf(withBattery("absent", withMains(true)));
    const flashing = (): boolean => rig.snapshot().context.serviceFlashFrom !== undefined;
    const seen = [flashing()];
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    seen.push(flashing());
    rig.advance(4000);
    seen.push(flashing());
    rig.send({ type: "modeKnob.turn", position: "off" });
    seen.push(flashing());
    rig.advance(10_500);
    seen.push(flashing());
    rig.advance(2000);
    seen.push(flashing());
    expect(seen).toEqual([true, true, true, true, true, true]);
    expect(rig.snapshot().context.serviceFlashFrom).toBe(0);
  });

  it("D3-SET-035 D3-PWR-062 alarms.noBatteryStatusIndicator off: no flashing without a battery, ledOk stays lit on mains", () => {
    const rig = rigOf({
      ...withBattery("absent", withMains(true)),
      alarms: { ...monitorD3FactoryProfile.alarms, noBatteryStatusIndicator: false },
    });
    expect(window(rig)).toBe("true off false true");
    expect(rig.snapshot().context.serviceFlashFrom).toBeUndefined();
  });

  it("D3-SET-035 the setting is a field of the profile in force: a pending profile takes it at the next switch-on", () => {
    const rig = rigOf(withBattery("absent", withMains(true)));
    expect(rig.snapshot().context.serviceFlashFrom).toBe(0);
    rig.send({
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: {
        ...withBattery("absent", withMains(true)),
        alarms: { ...monitorD3FactoryProfile.alarms, noBatteryStatusIndicator: false },
      },
    });
    expect(rig.snapshot().context.serviceFlashFrom).toBe(0);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.snapshot().context.serviceFlashFrom).toBeUndefined();
  });

  it("D3-PWR-063 ledOk is unlit while ledService flashes, in both phases of the flashing", () => {
    const rig = rigOf(withBattery("absent", withMains(true)));
    expect(indicatorsOf(rig.snapshot(), 100).ledOk).toBe(false);
    expect(indicatorsOf(rig.snapshot(), 600).ledOk).toBe(false);
    expect(indicatorsOf(rig.snapshot(), 100).ledService).toBe(true);
    expect(indicatorsOf(rig.snapshot(), 600).ledService).toBe(false);
  });
});

describe("MonitorD3 indicators: the alarm lamp and the key lights", () => {
  it("D3-PWR-064 D3-CTL-070 the lamp is unlit in off, noPower, starting and shuttingDown; the lamp test lights it yellow and red; afterwards the alarms drive it (steady yellow for the low ECG Lead Off of the unconnected patient)", () => {
    const rig = rigOf(withMains(true));
    const lamp = (): string => lampOf(rig.snapshot(), rig.clock.now()).colour;
    const seen = [lamp()];
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    seen.push(lamp());
    rig.advance(2500);
    seen.push(lamp());
    rig.advance(1000);
    seen.push(lamp());
    rig.advance(1000);
    seen.push(lamp());
    rig.send({ type: "modeKnob.turn", position: "off" });
    seen.push(lamp());
    rig.advance(10_500);
    seen.push(lamp());
    expect(seen).toEqual(["none", "none", "yellow", "red", "yellow", "none", "none"]);
  });

  it("D3-CTL-075 the key-row symbols are backlit in Monitor, Manual Defib and Pacer mode, also during the lamp test, and unlit in AED mode and in off, noPower, starting and shuttingDown", () => {
    const backlit = (rig: MachineRig): boolean =>
      indicatorsOf(rig.snapshot(), rig.clock.now()).keyBacklight;
    const results: string[] = [];
    for (const position of ["monitor", "manual", "pacer", "aed"] as const) {
      const rig = rigOf(withMains(true));
      results.push(`off ${String(backlit(rig))}`);
      rig.send({ type: "modeKnob.turn", position });
      results.push(`${position} starting ${String(backlit(rig))}`);
      rig.advance(2500);
      results.push(`${position} lamp test ${String(backlit(rig))}`);
      rig.advance(2000);
      results.push(`${position} running ${String(backlit(rig))}`);
      rig.send({ type: "modeKnob.turn", position: "off" });
      results.push(`${position} countdown ${String(backlit(rig))}`);
    }
    const byMode = results.filter((line) => line.startsWith("monitor") || line.startsWith("aed"));
    expect(byMode).toEqual([
      "monitor starting false",
      "monitor lamp test true",
      "monitor running true",
      "monitor countdown false",
      "aed starting false",
      "aed lamp test false",
      "aed running false",
      "aed countdown false",
    ]);
    expect(results.filter((line) => /^(manual|pacer) (lamp test|running)/.test(line))).toEqual([
      "manual lamp test true",
      "manual running true",
      "pacer lamp test true",
      "pacer running true",
    ]);
    expect(results.filter((line) => line.startsWith("off"))).toEqual([
      "off false",
      "off false",
      "off false",
      "off false",
    ]);
  });

  it("D3-CTL-076 the keys without a light state have no field in the indicators", () => {
    const rig = rigOf(withMains(true));
    const keys = Object.keys(indicatorsOf(rig.snapshot(), 0)).sort();
    expect(keys).toEqual([
      "alarmPauseLit",
      "keyBacklight",
      "lamp",
      "ledAc",
      "ledBattery",
      "ledOk",
      "ledService",
      "shockLit",
    ]);
  });

  it("D3-CTL-073 D3-CTL-074 the Shock key and the Alarm Pause key are unlit while no mode drives them: in Manual Defib mode the alarms are off, so the Alarm Pause key is the one lit red (D3-ALM-113)", () => {
    const rig = rigOf(withMains(true));
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.advance(4000);
    const light: Indicators = indicatorsOf(rig.snapshot(), rig.clock.now());
    expect([light.shockLit, light.alarmPauseLit]).toEqual([false, true]);
    expect(alarmDriveOf(rig.snapshot())).toMatchObject({ audible: "none", pauseBacklight: true });
    expect(shockLightOf(rig.snapshot())).toBe(SHOCK_LIGHT_OFF);
  });

  it("D3-CTL-073 a flashing Shock key is lit 0.25 s and dark 0.25 s from its origin, a light that does not flash is never lit", () => {
    const light = { flashing: true, originMs: 1000 };
    expect([1000, 1249, 1250, 1499, 1500, 1750].map((ms) => shockLitAt(light, ms))).toEqual([
      true,
      true,
      false,
      false,
      true,
      false,
    ]);
    expect([0, 100, 5000].map((ms) => shockLitAt(SHOCK_LIGHT_OFF, ms))).toEqual([
      false,
      false,
      false,
    ]);
  });

  it("D3-CTL-070 the alarm drive points are no alarm: the lamp unlit and not flashing, no backlight, nothing audible, no special flag", () => {
    expect(NO_ALARM).toEqual({
      lamp: { colour: "none", flashing: false },
      pauseBacklight: false,
      audible: "none",
      special: false,
    });
  });
});
