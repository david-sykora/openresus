import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { createTestHost } from "../host.test-support.js";
import { ASYSTOLE, SINUS_60, monitoredPatient } from "../monitoring/patient.test-support.js";
import { createMonitorB8Runtime } from "../runtime.js";
import { TONE_IDS } from "../sound/tone-table.js";

import type { TestHost } from "../host.test-support.js";
import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { MonitorB8Runtime } from "../runtime.js";

const runtimes: MonitorB8Runtime[] = [];

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

/** The factory profile with the instant start and changes of the alarms. */
function profile(
  alarms: Partial<MonitorB8SetupProfile["alarms"]> = {},
  simulation: Partial<MonitorB8SetupProfile["simulation"]> = {},
  sounds: Partial<MonitorB8SetupProfile["sounds"]> = {},
): MonitorB8SetupProfile {
  return {
    ...monitorB8FactoryProfile,
    alarms: { ...monitorB8FactoryProfile.alarms, ...alarms },
    sounds: { ...monitorB8FactoryProfile.sounds, ...sounds },
    simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant", ...simulation },
  };
}

/** A device on the test host with every tone verified, the patient given before the switch-on. */
interface Started {
  readonly host: TestHost;
  readonly runtime: MonitorB8Runtime;
}

function start(
  setup: MonitorB8SetupProfile,
  patient: PatientSnapshot = monitoredPatient(),
  status: () => "verified" | "unsure" = () => "verified",
): Started {
  const host = createTestHost(setup);
  host.setPatient(patient);
  const runtime = createMonitorB8Runtime(host.context, { soundStatus: status });
  runtimes.push(runtime);
  runtime.send({ type: "press.power" });
  return { host, runtime };
}

/** What the audio service got of the alarm tones, oldest first: `play <id> <gain>` and `stop <id>`. */
function alarmCalls(host: TestHost): readonly string[] {
  return host.audio.calls.flatMap((call) => {
    if (call.type === "playTone" && call.definition.id.startsWith("tone-alarm-")) {
      return [`play ${call.definition.id} ${String(call.definition.gain)}`];
    }
    return call.type === "stopTone" && call.id.startsWith("tone-alarm-") ? [`stop ${call.id}`] : [];
  });
}

/** The patient with changes; every sensor attached. */
function patientWith(overrides: PatientOverrides): PatientSnapshot {
  return monitoredPatient(overrides);
}

/** The HR alarms are off: a patient without beats would raise `Brady` after 30 s. */
const NO_HR = { hr: { enabled: false, high: 150, low: 50 } } as const;

const HOT: PatientOverrides = { vitals: { temperatureC: 41 } };
const NO_CABLE: PatientOverrides = { attachments: { ecgLeads: { set: "none", off: [] } } };

describe("MonitorB8 alarm tones: the pattern of the highest audible priority", () => {
  it("B8-ALM-112 B8-ALM-115 B8-SET-224 B8-SND-019 B8-SND-020 a medium alarm plays tone-alarm-medium once and lets it repeat, at alarms.volumeHighMedium: 7 gives 0.7, 3 gives 0.3", () => {
    for (const [volume, gain] of [
      [7, "0.7"],
      [3, "0.3"],
    ] as const) {
      const { host } = start(profile({ volumeHighMedium: volume }), patientWith(HOT));
      host.clock.advanceBy(10_000);
      expect(alarmCalls(host)).toEqual([`play tone-alarm-medium ${gain}`]);
      runtimes.pop()?.dispose();
    }
  });

  it("B8-ALM-111 B8-ALM-115 B8-SET-224 a high alarm plays tone-alarm-high at alarms.volumeHighMedium", () => {
    const { host } = start(
      profile({ ...NO_HR, volumeHighMedium: 5 }),
      patientWith({ rhythm: ASYSTOLE }),
    );
    host.clock.advanceBy(34_999);
    expect(alarmCalls(host)).toEqual([]);
    host.clock.advanceBy(1);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-high 0.5"]);
  });

  it("B8-ALM-115 B8-SND-019 a volume of 0 is silent: the alarm is signalled and nothing is sent to the audio service", () => {
    const { host, runtime } = start(profile({ volumeHighMedium: 0 }), patientWith(HOT));
    host.clock.advanceBy(10_000);
    expect(runtime.snapshot().context.alarms.set.instances).toHaveLength(1);
    expect(alarmCalls(host)).toEqual([]);
  });

  it("B8-ALM-114 B8-SND-005 a higher audible priority stops the running lower pattern at once and starts its own; when the higher one ends the lower one starts from its beginning", () => {
    const { host } = start(
      profile({ ...NO_HR, latching: "none" }),
      patientWith({ ...HOT, rhythm: ASYSTOLE }),
    );
    host.clock.advanceBy(10_000);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-medium 0.7"]);
    host.clock.advanceBy(25_000);
    expect(alarmCalls(host)).toEqual([
      "play tone-alarm-medium 0.7",
      "stop tone-alarm-medium",
      "play tone-alarm-high 0.7",
    ]);
    host.clock.advanceBy(10_000);
    expect(alarmCalls(host)).toHaveLength(3);
    host.setPatient(patientWith({ ...HOT, rhythm: SINUS_60 }));
    expect(alarmCalls(host).slice(3)).toEqual([
      "stop tone-alarm-high",
      "play tone-alarm-medium 0.7",
    ]);
  });

  it("B8-ALM-114 the same highest priority continues: a further medium alarm does not restart the pattern", () => {
    const { host } = start(profile(), patientWith(HOT));
    host.clock.advanceBy(5000);
    host.setPatient(patientWith({ ...HOT, ...NO_CABLE }));
    host.clock.advanceBy(5000);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-medium 0.7"]);
  });

  it("B8-ALM-118 B8-ALM-110 informational messages and the countdown make no sound: the Not Implemented notice and a pause key press play nothing", () => {
    const { host, runtime } = start(profile());
    host.clock.advanceBy(5000);
    runtime.send({ type: "notice.show" });
    runtime.send({ type: "audio.pauseKey" });
    host.clock.advanceBy(10_000);
    expect(alarmCalls(host)).toEqual([]);
    expect(runtime.snapshot().context.alarms.audio.pause.status).toBe("running");
  });

  it("B8-ALM-116 B8-SET-301 the tone set is the fixed Legacy set: the factory profile says legacy and no tone of another set exists", () => {
    expect(monitorB8FactoryProfile.sounds.alarmToneSet).toBe("legacy");
    expect(TONE_IDS.filter((id) => id.startsWith("tone-alarm-"))).toEqual([
      "tone-alarm-high",
      "tone-alarm-medium",
      "tone-alarm-low",
      "tone-alarm-reminder",
    ]);
  });
});

describe("MonitorB8 alarm tones: the low beep", () => {
  const LOW = {
    priority: { ...monitorB8FactoryProfile.alarms.priority, temperature: "low" },
  } as const;

  it("B8-ALM-113 B8-SND-006 B8-SET-225 B8-SET-231 a low alarm plays tone-alarm-low once at alarms.volumeLow and, with lowToneRepeat once, never again", () => {
    const { host } = start(profile({ ...LOW, volumeLow: 4 }), patientWith(HOT));
    host.clock.advanceBy(120_000);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-low 0.4"]);
  });

  it("B8-ALM-113 B8-SET-231 OQ-1422 with lowToneRepeat every25s the low beep repeats every 25 s while the low alarm stays audible and highest, and stops with the alarm", () => {
    const { host } = start(profile({ ...LOW, lowToneRepeat: "every25s" }), patientWith(HOT));
    host.clock.advanceBy(1000);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-low 0.7"]);
    host.clock.advanceBy(24_999);
    expect(alarmCalls(host)).toHaveLength(1);
    host.clock.advanceBy(1);
    expect(alarmCalls(host)).toHaveLength(2);
    host.clock.advanceBy(25_000);
    expect(alarmCalls(host)).toHaveLength(3);
    host.setPatient(monitoredPatient());
    host.clock.advanceBy(100_000);
    expect(alarmCalls(host)).toHaveLength(3);
  });

  it("B8-ALM-114 B8-SND-006 B8-SND-007 a low alarm that starts while a medium pattern sounds plays nothing, and does not beep when the medium alarm has ended", () => {
    const { host } = start(profile({ ...LOW, latching: "none" }));
    host.clock.advanceBy(2000);
    host.setPatient(patientWith(NO_CABLE));
    host.clock.advanceBy(3000);
    host.setPatient(patientWith({ ...NO_CABLE, ...HOT }));
    host.clock.advanceBy(3000);
    host.setPatient(patientWith(HOT));
    host.clock.advanceBy(60_000);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-medium 0.7", "stop tone-alarm-medium"]);
  });

  it("B8-ALM-113 B8-ALM-129 OQ-1474 a low alarm that is restored when the pause ends beeps once, because it becomes audible again (OQ-1474)", () => {
    const { host, runtime } = start(profile(LOW), patientWith(HOT));
    host.clock.advanceBy(2000);
    runtime.send({ type: "audio.pauseKey" });
    host.clock.advanceBy(119_999);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-low 0.7"]);
    host.clock.advanceBy(1);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-low 0.7", "play tone-alarm-low 0.7"]);
  });
});

describe("MonitorB8 alarm tones: pauses and breakthrough", () => {
  it("B8-ALM-121 B8-SND-008 AP01 the first pause stops the alarm tone at once and no alarm tone starts while it lasts; it starts again at the beginning when the pause ends", () => {
    const { host, runtime } = start(profile(), patientWith(HOT));
    host.clock.advanceBy(5000);
    runtime.send({ type: "audio.pauseKey" });
    expect(alarmCalls(host)).toEqual(["play tone-alarm-medium 0.7", "stop tone-alarm-medium"]);
    host.clock.advanceBy(119_999);
    expect(alarmCalls(host)).toHaveLength(2);
    host.clock.advanceBy(1);
    expect(alarmCalls(host)).toEqual([
      "play tone-alarm-medium 0.7",
      "stop tone-alarm-medium",
      "play tone-alarm-medium 0.7",
    ]);
  });

  it("B8-ALM-141 B8-ALM-130 AI01 a breakthrough alarm that starts during the pause plays the high pattern while the pause goes on, and an alarm that is not a breakthrough alarm stays silent", () => {
    const { host, runtime } = start(profile(NO_HR), patientWith({ rhythm: ASYSTOLE }));
    host.clock.advanceBy(5000);
    runtime.send({ type: "audio.pauseKey" });
    host.clock.advanceBy(10_000);
    host.setPatient(patientWith({ ...HOT, rhythm: ASYSTOLE }));
    host.clock.advanceBy(5000);
    expect(alarmCalls(host)).toEqual([]);
    host.clock.advanceBy(20_000);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-high 0.7"]);
    expect(runtime.snapshot().context.alarms.audio.pause.status).toBe("running");
  });

  it("B8-ALM-143 B8-ALM-132 AP07 Pause All Audio for 5 min stops the tone and lets nothing through", () => {
    const { host, runtime } = start(profile(NO_HR), patientWith({ rhythm: ASYSTOLE }));
    host.clock.advanceBy(36_000);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-high 0.7"]);
    runtime.send({ type: "audio.pauseAll5" });
    expect(alarmCalls(host)).toEqual(["play tone-alarm-high 0.7", "stop tone-alarm-high"]);
    host.clock.advanceBy(299_000);
    expect(alarmCalls(host)).toHaveLength(2);
  });

  it("B8-ALM-152 B8-ALM-153 a selected audio-off group silences its alarms, and Activate All Audible Alarms makes them sound again", () => {
    const { host, runtime } = start(profile({ audioOffGroup: "all" }), patientWith(HOT));
    host.clock.advanceBy(10_000);
    expect(alarmCalls(host)).toEqual([]);
    runtime.send({ type: "audio.activateAll" });
    expect(alarmCalls(host)).toEqual(["play tone-alarm-medium 0.7"]);
    runtime.send({ type: "audio.groupSelect", group: "apnea" });
    expect(alarmCalls(host)).toHaveLength(1);
    runtime.send({ type: "audio.groupSelect", group: "all" });
    expect(alarmCalls(host)).toEqual(["play tone-alarm-medium 0.7", "stop tone-alarm-medium"]);
  });
});

describe("MonitorB8 alarm tones: the reminder", () => {
  const GROUP = { audioOffGroup: "all" } as const;

  it("B8-ALM-117 B8-ALM-115 B8-SND-009 B8-SND-020 B8-SET-303 a verified reminder tone plays 120 s after the first alarm of the group and every 120 s at sounds.reminderVolume", () => {
    const { host } = start(profile(GROUP, {}, { reminderVolume: 4 }), patientWith(HOT));
    host.clock.advanceBy(120_999);
    expect(alarmCalls(host)).toEqual([]);
    host.clock.advanceBy(1);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-reminder 0.4"]);
    host.clock.advanceBy(120_000);
    expect(alarmCalls(host)).toHaveLength(2);
  });

  it("B8-ALM-117 B8-SND-002 B8-SND-009 OQ-1346 the reminder tone is unsure: the schedule runs, the counter counts and the audio service gets nothing", () => {
    const { host, runtime } = start(profile(GROUP), patientWith(HOT), () => "unsure");
    host.clock.advanceBy(250_000);
    expect(runtime.snapshot().context.alarms.audio.reminderTriggers).toBe(2);
    expect(host.audio.calls.filter((call) => call.type === "playTone")).toEqual([]);
  });
});

describe("MonitorB8 alarm tones: power states", () => {
  it("B8-SND-018 B8-ALM-200 B8-ALM-202 switch-off and standby stop the alarm tone at once and none starts while the device is in standby", () => {
    const { host, runtime } = start(profile(), patientWith(HOT));
    host.clock.advanceBy(5000);
    expect(alarmCalls(host)).toEqual(["play tone-alarm-medium 0.7"]);
    runtime.send({ type: "press.power" });
    runtime.send({ type: "press.power" });
    expect(runtime.snapshot().matches("standby")).toBe(true);
    expect(alarmCalls(host)[0]).toBe("play tone-alarm-medium 0.7");
    expect(alarmCalls(host)).toContain("stop tone-alarm-medium");
    const after = alarmCalls(host).length;
    host.clock.advanceBy(60_000);
    expect(alarmCalls(host)).toHaveLength(after);
    expect(alarmCalls(host).filter((call) => call.startsWith("play"))).toHaveLength(1);
  });

  it("B8-SND-018 no alarm tone sounds in noPower: a device without mains never plays one", () => {
    const { host, runtime } = start(profile({}, { mains: false }), patientWith(HOT));
    host.clock.advanceBy(60_000);
    expect(runtime.snapshot().matches("noPower")).toBe(true);
    expect(alarmCalls(host)).toEqual([]);
  });

  it("B8-SND-018 B8-ALM-010 no alarm tone sounds in starting, while the black phase and the welcome screen show", () => {
    const { host, runtime } = start(
      profile({}, { startMode: "realistic" }),
      patientWith({ vitals: { temperatureC: 41 } }),
    );
    host.clock.advanceBy(2000);
    expect(runtime.snapshot().matches("starting")).toBe(true);
    expect(alarmCalls(host)).toEqual([]);
  });

  it("B8-SND-018 B8-ALM-200 B8-ALM-075 a mains loss ends the alarm tone at once and no alarm tone sounds in powerFail", () => {
    const { host, runtime } = start(profile(), patientWith(HOT));
    host.clock.advanceBy(5000);
    runtime.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(runtime.snapshot().matches("powerFail")).toBe(true);
    const calls = alarmCalls(host);
    expect(calls.filter((call) => call.startsWith("play"))).toEqual(["play tone-alarm-medium 0.7"]);
    expect(calls).toContain("stop tone-alarm-medium");
    host.clock.advanceBy(60_000);
    expect(alarmCalls(host)).toEqual(calls);
  });
});

/** The alarm tones that sound at one moment: the continuous patterns started and not stopped since. */
function sounding(host: TestHost): readonly string[] {
  const playing = new Set<string>();
  for (const call of host.audio.calls) {
    if (call.type === "playTone" && call.definition.id.startsWith("tone-alarm-")) {
      playing.add(call.definition.id);
    }
    if (call.type === "stopTone") {
      playing.delete(call.id);
    }
  }
  return [...playing];
}

/** The tones of a kind played, with their gain. */
function playedOf(host: TestHost, id: string): readonly number[] {
  return host.audio.calls.flatMap((call) =>
    call.type === "playTone" && call.definition.id === id ? [call.definition.gain ?? 1] : [],
  );
}

describe("MonitorB8 alarm tones: the requirements of 12 and the setup fields", () => {
  const LOW = {
    priority: { ...monitorB8FactoryProfile.alarms.priority, temperature: "low" },
  } as const;

  it("B8-SND-004 B8-ALM-110 at most one alarm tone sounds at a time, the one of the highest priority among the audible alarms; lower patterns are suppressed", () => {
    const { host } = start(
      profile({ ...NO_HR, latching: "none" }),
      patientWith({ ...HOT, rhythm: ASYSTOLE }),
    );
    for (const seconds of [2, 10, 34, 36, 60]) {
      host.clock.advanceBy(seconds * 1000 - host.clock.now());
      expect(sounding(host).length).toBeLessThanOrEqual(1);
    }
    expect(sounding(host)).toEqual(["tone-alarm-high"]);
  });

  it("B8-SND-005 a change of the highest audible priority stops the tone and starts the new one at once; a new alarm of the same priority does not restart it", () => {
    const { host } = start(profile(NO_HR), patientWith(HOT));
    host.clock.advanceBy(5000);
    host.setPatient(patientWith({ ...HOT, ...NO_CABLE }));
    host.clock.advanceBy(5000);
    expect(playedOf(host, "tone-alarm-medium")).toHaveLength(1);
    host.setPatient(patientWith({ ...HOT, rhythm: ASYSTOLE }));
    host.clock.advanceBy(40_000);
    expect(sounding(host)).toEqual(["tone-alarm-high"]);
    expect(playedOf(host, "tone-alarm-medium")).toHaveLength(1);
  });

  it("B8-SND-006 B8-ALM-113 a low alarm plays one pass when nothing higher is audible, repeats every 25 s only with every25s, and plays nothing when it starts under a higher tone", () => {
    const once = start(profile(LOW), patientWith(HOT));
    once.host.clock.advanceBy(100_000);
    expect(playedOf(once.host, "tone-alarm-low")).toHaveLength(1);
    const repeat = start(profile({ ...LOW, lowToneRepeat: "every25s" }), patientWith(HOT));
    repeat.host.clock.advanceBy(51_000);
    expect(playedOf(repeat.host, "tone-alarm-low")).toHaveLength(3);
    const under = start(profile(LOW));
    under.host.clock.advanceBy(2000);
    under.host.setPatient(patientWith(NO_CABLE));
    under.host.clock.advanceBy(2000);
    under.host.setPatient(patientWith({ ...NO_CABLE, ...HOT }));
    under.host.clock.advanceBy(60_000);
    expect(playedOf(under.host, "tone-alarm-low")).toEqual([]);
  });

  it("B8-SND-007 B8-ALM-114 when the highest audible alarm ends and a medium alarm is still audible its pattern starts from the beginning, and a still-active low alarm does not replay tone-alarm-low", () => {
    const medium = start(
      profile({ ...NO_HR, latching: "none" }),
      patientWith({ ...HOT, rhythm: ASYSTOLE }),
    );
    medium.host.clock.advanceBy(40_000);
    medium.host.setPatient(patientWith(HOT));
    expect(playedOf(medium.host, "tone-alarm-medium")).toHaveLength(2);
    const low = start(
      profile({ ...NO_HR, ...LOW, latching: "none" }),
      patientWith({ ...HOT, rhythm: ASYSTOLE }),
    );
    low.host.clock.advanceBy(40_000);
    low.host.setPatient(patientWith(HOT));
    low.host.clock.advanceBy(10_000);
    expect(playedOf(low.host, "tone-alarm-low")).toHaveLength(1);
    expect(sounding(low.host)).not.toContain("tone-alarm-high");
  });

  it("B8-SND-008 B8-ALM-121 the audio pause stops the alarm tone at once and none starts while it lasts, while the beat tone goes on", () => {
    const { host, runtime } = start(
      {
        ...profile(),
        ecg: { ...monitorB8FactoryProfile.ecg, beatVolume: 5, beatSource: "ecg" },
      },
      patientWith(HOT),
    );
    host.clock.advanceBy(12_000);
    const beats = playedOf(host, "tone-beat").length;
    expect(sounding(host)).toEqual(["tone-alarm-medium"]);
    runtime.send({ type: "audio.pauseKey" });
    expect(sounding(host)).toEqual([]);
    host.clock.advanceBy(20_000);
    expect(sounding(host)).toEqual([]);
    expect(playedOf(host, "tone-beat").length).toBeGreaterThan(beats);
  });

  it("B8-SND-009 B8-ALM-117 the reminder is planned as 05 defines it: one trigger 120 s after the first alarm of the selected group and every 120 s, the counter of the alarm state counts them", () => {
    const { host, runtime } = start(profile({ audioOffGroup: "all" }), patientWith(HOT));
    host.clock.advanceBy(121_000);
    expect(runtime.snapshot().context.alarms.audio.reminderTriggers).toBe(1);
    host.clock.advanceBy(120_000);
    expect(runtime.snapshot().context.alarms.audio.reminderTriggers).toBe(2);
  });

  it("B8-SND-020 B8-ALM-115 the tones play at their volumes: high and medium at alarms.volumeHighMedium, low at alarms.volumeLow, the reminder at sounds.reminderVolume", () => {
    const loud = start(
      profile({ ...NO_HR, volumeHighMedium: 9, volumeLow: 2 }),
      patientWith({ ...HOT, rhythm: ASYSTOLE }),
    );
    loud.host.clock.advanceBy(40_000);
    expect(playedOf(loud.host, "tone-alarm-medium")).toEqual([0.9]);
    expect(playedOf(loud.host, "tone-alarm-high")).toEqual([0.9]);
    const low = start(profile({ ...LOW, volumeHighMedium: 9, volumeLow: 2 }), patientWith(HOT));
    low.host.clock.advanceBy(5000);
    expect(playedOf(low.host, "tone-alarm-low")).toEqual([0.2]);
    const reminder = start(
      profile({ audioOffGroup: "all" }, {}, { reminderVolume: 8 }),
      patientWith(HOT),
    );
    reminder.host.clock.advanceBy(125_000);
    expect(playedOf(reminder.host, "tone-alarm-reminder")).toEqual([0.8]);
  });

  it("B8-SET-224 alarms.volumeHighMedium sets the volume of the high and medium patterns: 10 gives 1, 1 gives 0.1 and 0 is silent", () => {
    for (const [volume, played] of [
      [10, [1]],
      [1, [0.1]],
      [0, []],
    ] as const) {
      const { host } = start(profile({ volumeHighMedium: volume }), patientWith(HOT));
      host.clock.advanceBy(5000);
      expect(playedOf(host, "tone-alarm-medium")).toEqual(played);
      runtimes.pop()?.dispose();
    }
  });

  it("B8-SET-225 alarms.volumeLow sets the volume of the low beep: 10 gives 1, 1 gives 0.1, 0 is silent, and it does not change the medium pattern", () => {
    for (const [volume, played] of [
      [10, [1]],
      [1, [0.1]],
      [0, []],
    ] as const) {
      const { host } = start(profile({ ...LOW, volumeLow: volume }), patientWith(HOT));
      host.clock.advanceBy(5000);
      expect(playedOf(host, "tone-alarm-low")).toEqual(played);
      runtimes.pop()?.dispose();
    }
    const { host } = start(profile({ volumeLow: 1 }), patientWith(HOT));
    host.clock.advanceBy(5000);
    expect(playedOf(host, "tone-alarm-medium")).toEqual([0.7]);
  });

  it("B8-SET-231 alarms.lowToneRepeat selects the repetition of the low beep: once plays one, every25s plays one at the onset and one every 25 s", () => {
    const factory = start(profile(LOW), patientWith(HOT));
    factory.host.clock.advanceBy(60_000);
    expect(playedOf(factory.host, "tone-alarm-low")).toHaveLength(1);
    const repeated = start(profile({ ...LOW, lowToneRepeat: "every25s" }), patientWith(HOT));
    repeated.host.clock.advanceBy(60_000);
    expect(playedOf(repeated.host, "tone-alarm-low")).toHaveLength(3);
  });
});
