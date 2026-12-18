import { afterEach, describe, expect, it } from "vitest";

import type { ElectrodeId, PatientSnapshot } from "@openresus/protocol";

import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { playedTones } from "./machine-rig.test-support.js";
import {
  beats,
  profileWith,
  qrsNow,
  setPatient,
  startMonitored,
  stopMonitoringRigs,
  viewOf,
} from "./monitoring-rig.test-support.js";

afterEach(stopMonitoringRigs);

function leads(
  set: "none" | "limb3" | "limb5" | "twelveLead",
  ...off: readonly ElectrodeId[]
): PatientSnapshot {
  return monitoredPatient({ attachments: { ecgLeads: { set, off: [...off] } } });
}

describe("MonitorB8 machine: the ECG channel", () => {
  it("B8-ECG-022 the HR window shows no value until 5 s after ECG 1 is valid and the rate at 5 s from the QRS events", () => {
    const rig = startMonitored();
    beats(rig, 4);
    expect(viewOf(rig).hr.value).toBeUndefined();
    beats(rig, 1);
    expect(rig.clock.now()).toBe(5000);
    expect(viewOf(rig).hr).toMatchObject({ value: 60, source: "ecg" });
  });

  it("B8-ECG-021 the HR is redrawn at each QRS from the last intervals", () => {
    const rig = startMonitored();
    beats(rig, 5);
    rig.advance(500);
    qrsNow(rig);
    expect(viewOf(rig).hr.value).toBe(Math.round(60_000 / ((4 * 1000 + 500) / 5)));
  });

  it("B8-ECG-023 OQ-1443 the value reads 0 exactly 6 s after the last QRS, by the timer of the machine, and returns from the first new interval", () => {
    const rig = startMonitored();
    beats(rig, 5);
    rig.advance(5999);
    expect(viewOf(rig).hr.value).toBe(60);
    rig.advance(1);
    expect(viewOf(rig).hr.value).toBe(0);
    qrsNow(rig);
    expect(viewOf(rig).hr.value).toBe(0);
    rig.advance(750);
    qrsNow(rig);
    expect(viewOf(rig).hr.value).toBe(80);
  });

  it("B8-ECG-026 a lead that is lost clears the HR in the frame of the snapshot", () => {
    const rig = startMonitored();
    beats(rig, 5);
    setPatient(rig, leads("limb5", "RA", "LA", "LL"));
    expect(viewOf(rig).hr.value).toBeUndefined();
    expect(viewOf(rig).ecg.map((row) => [row.flat, row.message])).toEqual([
      [true, "leadsOffWave"],
      [true, "leadsOffWave"],
    ]);
  });

  it("B8-ECG-041 B8-ECG-043 the lead-off text appears in the frame the electrode comes off and goes in the frame it is on again", () => {
    const rig = startMonitored();
    rig.advance(1000);
    setPatient(rig, leads("limb5", "LL"));
    expect(viewOf(rig).ecg[0]).toMatchObject({ lead: "I", message: "leadOffLl" });
    setPatient(rig, leads("limb5"));
    expect(viewOf(rig).ecg[0]).toMatchObject({ lead: "II", message: "leadChanged", flat: false });
  });

  it("B8-ECG-005 Lead changed goes by the timer of the machine exactly 10 s after the switch", () => {
    const setup = profileWith({ ecg: { ...profileWith().ecg, ecg1Lead: "aVL" } });
    const rig = startMonitored(monitoredPatient(), setup);
    rig.advance(1000);
    setPatient(rig, leads("limb3"));
    expect(viewOf(rig).ecg[0]).toMatchObject({ lead: "II", message: "leadChanged" });
    rig.advance(9999);
    expect(viewOf(rig).ecg[0].message).toBe("leadChanged");
    rig.advance(1);
    expect(viewOf(rig).ecg[0].message).toBeUndefined();
    expect(rig.snapshot().context.settings.ecg.ecg1Lead).toBe("aVL");
  });

  it("B8-ECG-024 AUTO takes the pulse rate when ECG 1 is lost and goes back to the ECG 5 s after it is valid again", () => {
    const rig = startMonitored();
    rig.advance(9000);
    expect(viewOf(rig).spo2.pr).toBe(60);
    setPatient(rig, leads("limb5", "RA", "LA", "LL"));
    expect(viewOf(rig).hr).toMatchObject({ source: "pleth", value: 60 });
    setPatient(rig, leads("limb5"));
    expect(viewOf(rig).hr.source).toBe("pleth");
    rig.advance(4999);
    expect(viewOf(rig).hr.source).toBe("pleth");
    rig.advance(1);
    expect(viewOf(rig).hr.source).toBe("ecg");
  });

  it("B8-ECG-006 a lead chosen in the menu applies in the same frame", () => {
    const rig = startMonitored();
    rig.send({ type: "window.open", window: "hr" });
    rig.send({ type: "panel.valueSet", control: "ecg2Lead", value: 5 });
    expect(viewOf(rig).ecg[1].lead).toBe("aVF");
    expect(rig.snapshot().context.settings.ecg.ecg2Lead).toBe("aVF");
  });

  it("B8-ECG-031 B8-ECG-034 each QRS plays one tone-beat at the gain of Beat Volume, from the next beat after a change", () => {
    const rig = startMonitored(
      monitoredPatient(),
      profileWith({ ecg: { ...profileWith().ecg, beatVolume: 5 } }),
    );
    beats(rig, 1);
    expect(playedTones(rig.take())).toEqual(["tone-beat 0.5"]);
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.settings,
        ecg: { ...rig.snapshot().context.settings.ecg, beatVolume: 8 },
      },
    });
    expect(playedTones(rig.take())).toEqual([]);
    beats(rig, 1);
    expect(playedTones(rig.take())).toEqual(["tone-beat 0.8"]);
  });

  it("B8-ECG-032 no beat tone at volume 0 and none while ECG 1 is not valid", () => {
    const quiet = startMonitored();
    beats(quiet, 2);
    expect(playedTones(quiet.take())).toEqual([]);
    const lost = startMonitored(
      leads("none"),
      profileWith({ ecg: { ...profileWith().ecg, beatVolume: 5 } }),
    );
    beats(lost, 2);
    expect(playedTones(lost.take())).toEqual([]);
  });

  it("B8-ECG-031 a pleth pulse plays tone-pulse at the pitch of SpO2 once SpO2 has a value, when the beat source is the pleth", () => {
    const setup = profileWith({
      ecg: { ...profileWith().ecg, beatVolume: 4, beatSource: "pleth" },
    });
    const rig = startMonitored(monitoredPatient(), setup);
    rig.advance(7000);
    rig.send({ type: "patient.pulseBeat", at: rig.clock.now() });
    expect(playedTones(rig.take())).toEqual([]);
    rig.advance(1000);
    rig.send({ type: "patient.pulseBeat", at: rig.clock.now() });
    const tones = rig.take().flatMap((effect) => (effect.type === "playTone" ? [effect] : []));
    expect(tones).toEqual([
      { type: "playTone", id: "tone-pulse", gain: 0.4, pitchHz: 400 + 12 * (97 - 50) },
    ]);
  });

  it("B8-ECG-017 the model has no pacemaker detection: the settings and the view have no pace marker", () => {
    const rig = startMonitored();
    expect(Object.keys(viewOf(rig))).not.toContain("pace");
  });
});

describe("MonitorB8 machine: the patient and the power states", () => {
  it("B8-ECG-018 a patient given before the switch-on is seen at the switch-on; a snapshot in standby is kept", () => {
    const rig = startMonitored("none");
    expect(viewOf(rig).ecg.every((row) => row.flat)).toBe(true);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("standby");
    setPatient(rig, monitoredPatient());
    expect(rig.snapshot().context.patient).toBeDefined();
    rig.send({ type: "press.power" });
    expect(viewOf(rig).ecg[0].flat).toBe(false);
  });

  it("B8-PWR-006 the switch-off stops the channels and their timer, and a QRS in standby is ignored", () => {
    const rig = startMonitored();
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.snapshot().context.monitoring.running).toBe(false);
    expect(rig.clock.pendingTimerCount()).toBe(0);
    qrsNow(rig);
    rig.send({ type: "patient.pulseBeat", at: 1 });
    rig.send({ type: "patient.breathEnd" });
    rig.send({ type: "monitor.wake" });
    expect(rig.snapshot().context.monitoring.ecg.beats).toEqual([]);
  });
});
