import { afterEach, describe, expect, it } from "vitest";

import { audioNow, instanceNow, slotNow, statusNow } from "../alarm/alarm-rig.test-support.js";
import { catalogueText } from "../catalogue.test-support.js";
import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import { audioRigWithPanel } from "./alarm-panel-rig.test-support.js";
import {
  choiceTexts,
  controlOf,
  openAlarmsSetup,
  pageControls,
  stopMenuRigs,
  valueOf,
} from "./menu-rig.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";

afterEach(() => {
  stopMenuRigs();
  stopMonitoringRigs();
});

function activate(rig: MachineRig, control: string): void {
  rig.send({ type: "panel.activate", control });
}

function step(rig: MachineRig, control: string, delta: -1 | 1): void {
  rig.send({ type: "panel.step", control, delta });
}

function volumeOf(rig: MachineRig, key: "volumeHighMedium" | "volumeLow"): number {
  const { alarms } = rig.snapshot().context.settings;
  return key === "volumeLow" ? alarms.volumeLow : alarms.volumeHighMedium;
}

function previews(rig: MachineRig): readonly string[] {
  return rig.effects.flatMap((effect) =>
    effect.type === "previewVolume" ? [`${effect.preview} ${String(effect.volume)}`] : [],
  );
}

describe("MonitorB8 Audible & Visual: the controls (B8-ALM-169, B8-ALM-150)", () => {
  it("B8-ALM-169 the tab has the keys Activate All Audible Alarms and Pause All Audio for 5 min, the label and radio group Set audible alarms permanently Off, Alarm Volume for: with the two volume spinners, Alarm Light % and Close", () => {
    const rig = openAlarmsSetup("audibleVisual");
    const texts = pageControls(rig).map((control) => {
      if (control.kind === "button" || control.kind === "radio") {
        const text = control.labelKey === undefined ? "" : catalogueText("en", control.labelKey);
        return `${control.id}: ${(text ?? "").replace("\n", " ")}`;
      }
      return control.id;
    });
    expect(texts).toEqual([
      "activateAll: Activate All Audible Alarms",
      "pauseAll5: Pause All Audio for 5 min",
      "audioOffHeading",
      "audioOff.none: None",
      "audioOff.apnea: Apnea Audio Off",
      "audioOff.ecg: ECG Audio Off",
      "audioOff.apneaEcg: Apnea & ECG Audio Off",
      "audioOff.all: All Alarms Audio Off",
      "volumeHeading",
      "volumeHighMediumLabel",
      "volumeHighMedium",
      "volumeLowLabel",
      "volumeLow",
      "lightPercent",
    ]);
    const volume = controlOf(rig, "volumeHighMedium");
    const low = controlOf(rig, "volumeLow");
    const light = controlOf(rig, "lightPercent");
    expect([volume.kind, low.kind, light.kind]).toEqual(["volume", "volume", "spinner"]);
    expect(
      [volume, low].flatMap((control) => (control.kind === "volume" ? [control.symbol] : [])),
    ).toEqual(["bell", "bellLow"]);
    const heading = controlOf(rig, "audioOffHeading");
    expect(heading.kind === "text" && heading.labelKey).toBe(
      "device.monitorB8.menu.field.audioOffHeading",
    );
    expect(
      ["audioOff.none", "audioOff.apnea"].map((id) => {
        const radio = controlOf(rig, id);
        return radio.kind === "radio" && radio.heading;
      }),
    ).toEqual([undefined, undefined]);
    expect(rig.snapshot().context.focus).toBe("panel.control.activateAll");
  });

  it("B8-ALM-150 the five radio buttons are one group with exactly one selected: factory None, and each radio selects its own group", () => {
    const rig = openAlarmsSetup("audibleVisual");
    expect(valueOf(rig, "audioOffGroup")).toBe(0);
    for (const [index, group] of ["apnea", "ecg", "apneaEcg", "all", "none"].entries()) {
      activate(rig, `audioOff.${group}`);
      expect(rig.snapshot().context.settings.alarms.audioOffGroup).toBe(group);
      expect(valueOf(rig, "audioOffGroup"), group).toBe((index + 1) % 5);
    }
  });

  it("B8-ALM-150 B8-ALM-154 a radio button raises audio.groupSelect with its group and neither starts nor ends a pause", () => {
    const rig = audioRigWithPanel();
    rig.send({ type: "audio.pauseKey" });
    const before = audioNow(rig).pause;
    activate(rig, "audioOff.ecg");
    expect(rig.events.filter((event) => event.type === "audio.groupSelect")).toEqual([
      { type: "audio.groupSelect", group: "ecg" },
    ]);
    expect(audioNow(rig).pause).toEqual(before);
    expect(rig.snapshot().context.settings.alarms.audioOffGroup).toBe("ecg");
  });

  it("B8-ALM-133 Activate All Audible Alarms raises audio.activateAll: it ends a pause, restores the alarms and sets the group to None", () => {
    const rig = audioRigWithPanel();
    activate(rig, "audioOff.all");
    rig.send({ type: "audio.pauseKey" });
    expect(statusNow(rig, "t1High")).toBe("acknowledged");
    activate(rig, "activateAll");
    expect(rig.events.filter((event) => event.type === "audio.activateAll")).toHaveLength(1);
    expect(rig.snapshot().context.settings.alarms.audioOffGroup).toBe("none");
    expect(audioNow(rig).pause).toEqual({ status: "none" });
    expect(statusNow(rig, "t1High")).toBe("active");
    expect(valueOf(rig, "audioOffGroup")).toBe(0);
  });

  it("B8-ALM-132 Pause All Audio for 5 min raises audio.pauseAll5: a 5 min pause from any state that acknowledges the alarm and starts the countdown at 5:00", () => {
    const rig = audioRigWithPanel();
    activate(rig, "pauseAll5");
    expect(rig.events.filter((event) => event.type === "audio.pauseAll5")).toHaveLength(1);
    expect(slotNow(rig)).toEqual({ icon: "paused", countdown: "5:00", group: undefined });
    expect(statusNow(rig, "t1High")).toBe("acknowledged");
    expect(instanceNow(rig, "t1High")?.priority).toBe("medium");
    expect(rig.snapshot().context.panel).toMatchObject({
      menu: "alarmsSetup",
      tab: "audibleVisual",
    });
  });
});

describe("MonitorB8 Audible & Visual: volumes and Alarm Light % (B8-ALM-170, B8-ALM-171, B8-ALM-172)", () => {
  it("B8-ALM-170 OQ-1242 each volume spinner steps 1 to 10 by 1 from the factory 7, and the boundaries 1 and 10 stay", () => {
    const rig = openAlarmsSetup("audibleVisual");
    expect(choiceTexts(rig, "volumeHighMedium")).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
    ]);
    for (const [control, key] of [
      ["volumeHighMedium", "volumeHighMedium"],
      ["volumeLow", "volumeLow"],
    ] as const) {
      expect(valueOf(rig, control)).toBe(6);
      for (let count = 0; count < 3; count += 1) {
        step(rig, control, 1);
      }
      expect(volumeOf(rig, key)).toBe(10);
      step(rig, control, 1);
      expect(volumeOf(rig, key)).toBe(10);
      for (let count = 0; count < 10; count += 1) {
        step(rig, control, -1);
      }
      expect(volumeOf(rig, key)).toBe(1);
      step(rig, control, -1);
      expect(volumeOf(rig, key)).toBe(1);
    }
  });

  it("B8-ALM-170 B8-SND-014 B8-SND-020 each change of a volume asks for one preview at the new value, High & Medium Priority tone-alarm-medium and Low Priority tone-alarm-low; a step that changes nothing asks for none", () => {
    const rig = openAlarmsSetup("audibleVisual");
    step(rig, "volumeHighMedium", 1);
    step(rig, "volumeLow", -1);
    step(rig, "volumeHighMedium", -1);
    expect(previews(rig)).toEqual(["alarmHighMedium 8", "alarmLow 6", "alarmHighMedium 7"]);
    rig.take();
    for (let count = 0; count < 5; count += 1) {
      step(rig, "volumeLow", -1);
    }
    rig.take();
    step(rig, "volumeLow", -1);
    expect(previews(rig)).toEqual([]);
  });

  it("B8-ALM-171 OQ-1242 Alarm Light % steps 10 to 100 by 10 from the factory 100, the boundaries 10 and 100 stay, and the light of the front panel follows at once", () => {
    const rig = openAlarmsSetup("audibleVisual");
    expect(choiceTexts(rig, "lightPercent")).toEqual([
      "10",
      "20",
      "30",
      "40",
      "50",
      "60",
      "70",
      "80",
      "90",
      "100",
    ]);
    expect(valueOf(rig, "lightPercent")).toBe(9);
    step(rig, "lightPercent", 1);
    expect(rig.snapshot().context.settings.alarms.lightPercent).toBe(100);
    step(rig, "lightPercent", -1);
    expect(rig.snapshot().context.settings.alarms.lightPercent).toBe(90);
    for (let count = 0; count < 12; count += 1) {
      step(rig, "lightPercent", -1);
    }
    expect(rig.snapshot().context.settings.alarms.lightPercent).toBe(10);
    expect(valueOf(rig, "lightPercent")).toBe(0);
  });

  it("B8-ALM-172 every change applies at once without a confirmation and the setup profile is not changed; the profile comes back at the next switch-on", () => {
    const rig = openAlarmsSetup("audibleVisual");
    step(rig, "volumeLow", 1);
    step(rig, "lightPercent", -1);
    expect(rig.snapshot().context.settings.alarms.volumeLow).toBe(8);
    expect(rig.snapshot().context.profile.alarms.volumeLow).toBe(7);
    expect(rig.snapshot().context.profile.alarms.lightPercent).toBe(100);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("standby");
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("on");
    expect(rig.snapshot().context.settings.alarms.volumeLow).toBe(7);
    expect(rig.snapshot().context.settings.alarms.lightPercent).toBe(100);
  });
});
