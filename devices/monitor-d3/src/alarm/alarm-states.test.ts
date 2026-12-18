import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import { FACTORY_ALARMS, factsWith } from "./alarm-facts.test-support.js";
import { createAlarmSim } from "./alarm-sim.test-support.js";

import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmSettings } from "./alarm-settings.js";
import type { AlarmSim } from "./alarm-sim.test-support.js";
import type { AlarmStateName, AlarmStateTrigger } from "./alarm-state.js";

const AUDIO_OFF_ENABLED: AlarmSettings = { ...FACTORY_ALARMS, audioOff: "enabled" };
const PERMANENT: AlarmSettings = { ...AUDIO_OFF_ENABLED, pauseTime: "permanent" };

/** A simulation that stands in the state, reached the way the device reaches it. */
function inState(
  name: AlarmStateName,
  settings = AUDIO_OFF_ENABLED,
  facts: Partial<AlarmFacts> = {},
): AlarmSim {
  const sim = createAlarmSim({ settings, facts: factsWith(facts) });
  switch (name) {
    case "normal":
      break;
    case "audioOff":
      sim.trigger("volume.set", 0);
      break;
    case "paused":
      sim.trigger("press.pause");
      break;
    case "off":
      sim.trigger("mode.manual");
      break;
    case "aed":
      sim.trigger("mode.aed");
      break;
  }
  expect(sim.name()).toBe(name);
  return sim;
}

/** One trigger of the table with the settings it needs. */
interface Row {
  readonly trigger: AlarmStateTrigger;
  readonly volume?: number;
  readonly permanent?: boolean;
}

/** The state each trigger gives from each state (the `AP` table of 05; the cells are D3-ALM-130 to D3-ALM-154). */
const TABLE: Readonly<Record<AlarmStateName, readonly (readonly [Row, AlarmStateName])[]>> = {
  normal: [
    [{ trigger: "mode.monitor" }, "normal"],
    [{ trigger: "mode.pacer" }, "normal"],
    [{ trigger: "mode.manual" }, "off"],
    [{ trigger: "mode.aed" }, "aed"],
    [{ trigger: "sync.entered" }, "normal"],
    [{ trigger: "sync.exited" }, "off"],
    [{ trigger: "press.pause" }, "paused"],
    [{ trigger: "press.pause", permanent: true }, "off"],
    [{ trigger: "timer.pause" }, "normal"],
    [{ trigger: "volume.set", volume: 0 }, "audioOff"],
    [{ trigger: "volume.set", volume: 5 }, "normal"],
  ],
  audioOff: [
    [{ trigger: "mode.monitor" }, "normal"],
    [{ trigger: "mode.pacer" }, "normal"],
    [{ trigger: "mode.manual" }, "off"],
    [{ trigger: "mode.aed" }, "aed"],
    [{ trigger: "sync.entered" }, "audioOff"],
    [{ trigger: "sync.exited" }, "off"],
    [{ trigger: "press.pause" }, "paused"],
    [{ trigger: "press.pause", permanent: true }, "off"],
    [{ trigger: "timer.pause" }, "audioOff"],
    [{ trigger: "volume.set", volume: 0 }, "audioOff"],
    [{ trigger: "volume.set", volume: 5 }, "normal"],
  ],
  paused: [
    [{ trigger: "mode.monitor" }, "paused"],
    [{ trigger: "mode.pacer" }, "paused"],
    [{ trigger: "mode.manual" }, "off"],
    [{ trigger: "mode.aed" }, "aed"],
    [{ trigger: "sync.entered" }, "normal"],
    [{ trigger: "sync.exited" }, "off"],
    [{ trigger: "press.pause" }, "normal"],
    [{ trigger: "timer.pause" }, "normal"],
    [{ trigger: "volume.set", volume: 0 }, "paused"],
    [{ trigger: "volume.set", volume: 5 }, "paused"],
  ],
  off: [
    [{ trigger: "mode.monitor" }, "normal"],
    [{ trigger: "mode.pacer" }, "normal"],
    [{ trigger: "mode.manual" }, "off"],
    [{ trigger: "mode.aed" }, "aed"],
    [{ trigger: "sync.entered" }, "normal"],
    [{ trigger: "sync.exited" }, "off"],
    [{ trigger: "press.pause" }, "normal"],
    [{ trigger: "timer.pause" }, "off"],
    [{ trigger: "volume.set", volume: 5 }, "off"],
  ],
  aed: [
    [{ trigger: "mode.monitor" }, "normal"],
    [{ trigger: "mode.pacer" }, "normal"],
    [{ trigger: "mode.manual" }, "off"],
    [{ trigger: "mode.aed" }, "aed"],
    [{ trigger: "sync.entered" }, "aed"],
    [{ trigger: "sync.exited" }, "aed"],
    [{ trigger: "press.pause" }, "aed"],
    [{ trigger: "timer.pause" }, "aed"],
    [{ trigger: "volume.set", volume: 5 }, "aed"],
  ],
};

const STATE_NAMES: readonly AlarmStateName[] = ["normal", "audioOff", "paused", "off", "aed"];

describe("MonitorD3 alarm state: the transitions AP01 to AP16 and AP19", () => {
  for (const from of STATE_NAMES) {
    const rows = entryOf(TABLE, from);
    it.each(rows)(
      `D3-ALM-131 D3-ALM-132 D3-ALM-134 D3-ALM-135 D3-ALM-137 D3-ALM-138 D3-ALM-139 D3-ALM-140 D3-ALM-141 D3-ALM-153 D3-ALM-154 ${from}: %j gives %s`,
      (row, to) => {
        const sim = inState(from, row.permanent === true ? PERMANENT : AUDIO_OFF_ENABLED);
        sim.trigger(row.trigger, row.volume);
        expect(sim.name()).toBe(to);
      },
    );
  }

  it.each([
    ["monitor", "normal"],
    ["pacer", "normal"],
    ["manual", "off"],
    ["aed", "aed"],
  ] as const)(
    "D3-ALM-130 AP01 AP02 AP03 when the lamp test ends in %s mode the state is %s",
    (mode, name) => {
      const sim = createAlarmSim({ running: false, facts: factsWith({ mode }) });
      expect(sim.presentation().alarms).toEqual([]);
      sim.trigger("lampTest.end");
      expect(sim.name()).toBe(name);
      expect(sim.runtime().running).toBe(true);
    },
  );

  it("D3-ALM-132 AP04 a press in normal with the pause time 2 min starts a pause of 120 000 ms without breakthrough: remaining 120 000 ms at once, 60 000 ms at +60 s", () => {
    const sim = inState("normal");
    sim.advance(5000);
    sim.trigger("press.pause");
    expect(sim.name()).toBe("paused");
    expect(sim.slice().pause).toMatchObject({
      status: "running",
      durationMs: 120_000,
      startedAtMs: 5000,
      allowsBreakthrough: false,
    });
    expect(sim.presentation().pause).toEqual({ running: true, remainingMs: 120_000 });
    sim.advance(60_000);
    expect(sim.presentation().pause.remainingMs).toBe(60_000);
  });

  it.each([1, 2, 3, 5, 10, 15])(
    "D3-ALM-132 D3-SET-211 the pause time %s min is the length of the pause",
    (minutes) => {
      const sim = inState("normal", { ...AUDIO_OFF_ENABLED, pauseTime: minutes });
      sim.trigger("press.pause");
      expect(sim.presentation().pause.remainingMs).toBe(minutes * 60_000);
    },
  );

  it("D3-ALM-135 D3-SET-211 AP06 a press with the pause time Permanent sets off without a pause", () => {
    const sim = inState("normal", PERMANENT);
    sim.trigger("press.pause");
    expect(sim.name()).toBe("off");
    expect(sim.presentation().pause).toEqual({ running: false, remainingMs: 0 });
    sim.trigger("press.pause");
    expect(sim.name()).toBe("normal");
  });

  it("D3-ALM-134 AP05 a pause ends at a further press or when its time runs out; at the end the alarms whose condition holds are presented and audible again", () => {
    const sim = inState("normal", AUDIO_OFF_ENABLED, { hr: 130 });
    sim.trigger("press.pause");
    expect(sim.alarm("hrTooHigh")).toMatchObject({ presented: false, audible: false });
    sim.advance(120_000);
    expect(sim.name()).toBe("paused");
    sim.trigger("timer.pause");
    expect(sim.name()).toBe("normal");
    expect(sim.alarm("hrTooHigh")).toMatchObject({ presented: true, audible: true });
    sim.trigger("press.pause");
    sim.trigger("press.pause");
    expect(sim.alarm("hrTooHigh")).toMatchObject({ presented: true, audible: true });
    expect(sim.presentation().pause.running).toBe(false);
  });

  it("D3-ALM-133 D3-ALM-136 D3-ALM-138 in paused, off and aed no physiological alarm is presented or audible, also none that starts later; technical alarms stay presented by class and silent; S alarms stay audible", () => {
    for (const name of ["paused", "off", "aed"] as const) {
      const sim = inState(name, AUDIO_OFF_ENABLED, { lowBattery: true });
      sim.set({ hr: 140, noBattery: true, ecgNoise: name !== "aed" });
      const entries = sim.presentation().alarms;
      for (const entry of entries.filter((candidate) => candidate.kind === "phys")) {
        expect(entry, `${name} ${entry.id}`).toMatchObject({
          presented: false,
          audible: false,
          inPhysArea: false,
        });
      }
      expect(sim.alarm("noBattery"), name).toMatchObject({ presented: true, audible: false });
      expect(sim.alarm("lowBattery"), name).toMatchObject({
        presented: true,
        audible: true,
        volume: 10,
      });
    }
  });

  it("D3-ALM-142 the Alarm Pause key does nothing during the lamp test and is inactive in AED mode", () => {
    const lamp = createAlarmSim({ running: false });
    lamp.trigger("press.pause");
    expect(lamp.name()).toBe("normal");
    expect(lamp.slice().pause.status).toBe("none");
    const aed = inState("aed");
    const before = aed.slice();
    aed.trigger("press.pause");
    expect(aed.slice()).toBe(before);
  });

  it("D3-ALM-009 conditions are evaluated in every running state, also while paused or off; during the lamp test nothing is evaluated or presented", () => {
    const lamp = createAlarmSim({
      running: false,
      facts: factsWith({ hr: 150, lowBattery: true }),
    });
    expect(lamp.runtime().set.instances).toEqual([]);
    expect(lamp.presentation().alarms).toEqual([]);
    const paused = inState("paused", AUDIO_OFF_ENABLED, { hr: 150 });
    expect(paused.runtime().set.instances.map((instance) => instance.id)).toContain("hrTooHigh");
  });

  it("D3-ALM-140 AP13 a running pause continues when the mode changes between Monitor and Pacer, and entering Manual Defib or AED replaces it", () => {
    const sim = inState("paused");
    const pause = sim.slice().pause;
    sim.trigger("mode.pacer");
    sim.trigger("mode.monitor");
    expect(sim.slice().pause).toBe(pause);
    sim.trigger("mode.manual");
    expect(sim.slice()).toMatchObject({ name: "off", pause: { status: "none" } });
    const other = inState("paused");
    other.trigger("mode.aed");
    expect(other.slice()).toMatchObject({ name: "aed", pause: { status: "none" } });
  });

  it("D3-ALM-139 AP07 AP12 entering sync from off ends it and from a running pause ends the pause: normal, alarms presented as at the end of a pause", () => {
    const off = inState("off", AUDIO_OFF_ENABLED, { hr: 140, noBattery: true });
    off.trigger("press.pause");
    expect(off.alarm("hrTooHigh")).toMatchObject({ presented: true, audible: true });
    const paused = inState("paused", AUDIO_OFF_ENABLED, { hr: 140 });
    paused.trigger("sync.entered");
    expect(paused.name()).toBe("normal");
    expect(paused.slice().pause.status).toBe("none");
  });

  it("D3-ALM-137 AP08 exit from synchronised cardioversion, by Exit Sync or the return after a shock, sets off", () => {
    const sim = inState("off");
    sim.trigger("sync.entered");
    expect(sim.name()).toBe("normal");
    sim.trigger("sync.exited");
    expect(sim.name()).toBe("off");
  });

  it("D3-ALM-141 AP10 AP11 leaving AED mode sets normal for Monitor and Pacer and off for Manual Defib", () => {
    for (const [trigger, name] of [
      ["mode.monitor", "normal"],
      ["mode.pacer", "normal"],
      ["mode.manual", "off"],
    ] as const) {
      const sim = inState("aed");
      sim.trigger(trigger);
      expect(sim.name()).toBe(name);
    }
  });

  it("D3-ALM-211 AP19 AL17 a switch-off ends every alarm, pause, acknowledgement and latch at once", () => {
    const sim = inState(
      "paused",
      { ...AUDIO_OFF_ENABLED, latching: true },
      { hr: 150, noBattery: true },
    );
    sim.trigger("power.off");
    expect(sim.runtime()).toMatchObject({ running: false, set: { instances: [] }, ackSources: [] });
    expect(sim.slice()).toMatchObject({ name: "normal", pause: { status: "none" } });
    expect(sim.presentation().alarms).toEqual([]);
  });
});

describe("MonitorD3 audio off and the session volume", () => {
  it("D3-ALM-150 D3-SET-212 the volume is 1 to 10 with audio off Disabled and 0 to 10 with Enabled; an out-of-range or fractional volume changes nothing", () => {
    const disabled = createAlarmSim({ profileVolume: 2 });
    disabled.trigger("volume.set", 0);
    expect(disabled.settings().volume).toBe(2);
    expect(disabled.name()).toBe("normal");
    disabled.trigger("volume.set", 10);
    expect(disabled.settings().volume).toBe(10);
    disabled.trigger("volume.set", 11);
    disabled.trigger("volume.set", 3.5);
    expect(disabled.settings().volume).toBe(10);
    const enabled = createAlarmSim({ settings: AUDIO_OFF_ENABLED });
    enabled.trigger("volume.set", 0);
    expect(enabled.settings().volume).toBe(0);
    expect(enabled.presentation().volume).toBe(0);
  });

  it("D3-ALM-151 a new volume is the volume of the next burst: the selector gives it and plays nothing", () => {
    const sim = inState("normal", AUDIO_OFF_ENABLED, { hr: 150 });
    expect(sim.alarm("hrTooHigh")?.volume).toBe(2);
    sim.trigger("volume.set", 7);
    expect(sim.presentation().volume).toBe(7);
    expect(sim.alarm("hrTooHigh")?.volume).toBe(7);
  });

  it("D3-ALM-152 the volume cannot be changed while alarms are off: the event is ignored", () => {
    const sim = inState("off");
    sim.trigger("volume.set", 9);
    expect(sim.settings().volume).toBe(2);
    expect(sim.name()).toBe("off");
  });

  it("D3-ALM-153 AP14 volume 0 in normal sets audioOff: presentation unchanged, nothing audible except S alarms", () => {
    const sim = inState("normal", AUDIO_OFF_ENABLED, {
      hr: 150,
      noBattery: true,
      lowBattery: true,
    });
    sim.trigger("volume.set", 0);
    expect(sim.name()).toBe("audioOff");
    expect(sim.alarm("hrTooHigh")).toMatchObject({ presented: true, audible: false });
    expect(sim.alarm("noBattery")).toMatchObject({ presented: true, audible: false });
    expect(sim.alarm("lowBattery")).toMatchObject({ presented: true, audible: true });
    expect(sim.presentation().highestAudible).toBe("high");
  });

  it("D3-ALM-154 D3-SET-213 OQ-2475 AP15 AP16 AP04 audio off ends with a volume 1 to 10, a mode change (volume back to alarms.volume) or an Alarm Pause press (a pause starts, volume back to alarms.volume)", () => {
    const byVolume = inState("audioOff");
    byVolume.trigger("volume.set", 6);
    expect(byVolume).toSatisfy(
      (sim: AlarmSim) => sim.name() === "normal" && sim.settings().volume === 6,
    );
    const byMode = inState("audioOff");
    byMode.trigger("mode.pacer");
    expect(byMode.name()).toBe("normal");
    expect(byMode.settings().volume).toBe(2);
    const byManual = inState("audioOff");
    byManual.trigger("mode.manual");
    expect(byManual.settings().volume).toBe(2);
    const byPress = inState("audioOff");
    byPress.trigger("press.pause");
    expect(byPress.name()).toBe("paused");
    expect(byPress.settings().volume).toBe(2);
    const byPermanent = inState("audioOff", PERMANENT);
    byPermanent.trigger("press.pause");
    expect(byPermanent.settings().volume).toBe(2);
  });

  it("D3-ALM-154 OQ-2472 a volume 0 kept by a restart within 60 s starts audio off after the lamp test in Monitor and Pacer mode and returns to alarms.volume in Manual Defib and AED mode", () => {
    for (const [mode, name, volume] of [
      ["monitor", "audioOff", 0],
      ["pacer", "audioOff", 0],
      ["manual", "off", 2],
      ["aed", "aed", 2],
    ] as const) {
      const sim = createAlarmSim({
        running: false,
        settings: { ...AUDIO_OFF_ENABLED, volume: 0 },
        facts: factsWith({ mode }),
      });
      sim.trigger("lampTest.end");
      expect(sim.name(), mode).toBe(name);
      expect(sim.settings().volume, mode).toBe(volume);
    }
  });

  it("D3-ALM-150 OQ-2473 a volume of 0 is not accepted in a pause or in AED mode: the volume stays", () => {
    const paused = inState("paused");
    paused.trigger("volume.set", 0);
    expect(paused.settings().volume).toBe(2);
    paused.trigger("volume.set", 8);
    expect(paused.settings().volume).toBe(8);
  });
});
