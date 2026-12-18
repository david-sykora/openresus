import { afterEach, describe, expect, it } from "vitest";

import { audioNow, listedIds } from "../alarm/alarm-rig.test-support.js";
import { tachyRig } from "../alarm/audio-rig.test-support.js";
import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import { noticeShown } from "./menu-rig.test-support.js";

import type { MachineEffect } from "../machine/effects.js";
import type { MachineRig } from "../machine/machine-rig.test-support.js";

afterEach(stopMonitoringRigs);

/** The notice stays 3.0 s (B8-OPT-003). */
const NOTICE_MS = 3000;

/** One entry point of the alarm menus that shows the notice, and how a test reaches it. */
interface NoticeEntry {
  readonly name: string;
  /** Opens the menu where the entry is, then triggers it. */
  readonly trigger: (rig: MachineRig) => void;
}

const ENTRIES: readonly NoticeEntry[] = [
  {
    name: "the tab Arrhythmia of Alarms Setup (B8-ALM-161)",
    trigger: (rig): void => {
      rig.send({ type: "panel.open", menu: "alarmsSetup", tab: "alarmLimits" });
      rig.send({ type: "panel.tab", level: "tab", id: "arrhythmia" });
    },
  },
  {
    name: "the tab Pause Monitoring of Alarms Setup (B8-ALM-161)",
    trigger: (rig): void => {
      rig.send({ type: "panel.open", menu: "alarmsSetup", tab: "alarmLimits" });
      rig.send({ type: "panel.tab", level: "tab", id: "pauseMonitoring" });
    },
  },
  {
    name: "the group Invasive Pressures of Alarm Priorities (B8-ALM-167)",
    trigger: (rig): void => {
      rig.send({ type: "panel.open", menu: "alarmsSetup", tab: "alarmPriorities" });
      rig.send({ type: "panel.activate", control: "group.invasive" });
    },
  },
  {
    name: "Delays Info > of the tab HR/PR Alarms of the ECG menu (B8-ALM-189)",
    trigger: (rig): void => {
      rig.send({ type: "panel.open", menu: "ecg", tab: "hrPrAlarms" });
      rig.send({ type: "panel.activate", control: "delaysInfo" });
    },
  },
  {
    name: "Delays Info > of the tab Alarms of the SpO2 menu (B8-ALM-189)",
    trigger: (rig): void => {
      rig.send({ type: "panel.open", menu: "spo2", tab: "alarms" });
      rig.send({ type: "panel.activate", control: "delaysInfo" });
    },
  },
];

/** The ids of the tones that start in the effects. */
function tonesIn(effects: readonly MachineEffect[]): readonly string[] {
  return effects.flatMap((effect) => (effect.type === "playTone" ? [effect.id] : []));
}

describe("MonitorB8 alarm menus: entry points that show the Not Implemented notice (B8-OPT-062)", () => {
  it.each(ENTRIES)(
    "B8-OPT-062 B8-OPT-003 B8-SND-022 $name shows the notice for 3.0 s, changes no alarm, no alarm setting and no audio state, and starts no tone",
    ({ trigger }) => {
      const rig = tachyRig();
      const before = {
        instances: rig.snapshot().context.alarms.set.instances,
        settings: rig.snapshot().context.settings.alarms,
        audio: audioNow(rig),
        listed: listedIds(rig),
      };
      rig.take();
      trigger(rig);
      expect(noticeShown(rig)).toBe(true);
      expect(tonesIn(rig.take())).toEqual([]);
      rig.advance(NOTICE_MS - 1);
      expect(noticeShown(rig)).toBe(true);
      rig.advance(1);
      expect(noticeShown(rig)).toBe(false);
      expect(rig.snapshot().context.alarms.set.instances).toEqual(before.instances);
      expect(rig.snapshot().context.settings.alarms).toEqual(before.settings);
      expect(audioNow(rig)).toEqual(before.audio);
      expect(listedIds(rig)).toEqual(before.listed);
    },
  );
});
