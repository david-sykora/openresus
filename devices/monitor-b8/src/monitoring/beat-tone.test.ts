import { describe, expect, it } from "vitest";

import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { beatKindOf, beatPreview, beatTone } from "./beat-tone.js";
import { monitoringAt, settingsWith } from "./monitoring.test-support.js";
import { monitoredPatient } from "./patient.test-support.js";

import type { MonitoringState } from "./monitoring-state.js";

function withEcg(
  changes: Partial<MonitorB8SetupProfile["ecg"]>,
  spo2: Partial<MonitorB8SetupProfile["spo2"]> = {},
): MonitorB8SetupProfile {
  const base = settingsWith();
  return {
    ...base,
    ecg: { ...base.ecg, beatVolume: 5, ...changes },
    spo2: { ...base.spo2, ...spo2 },
  };
}

/** Channels with a valid ECG 1 and SpO2 values (12 s of a patient with the given SpO2). */
function stateFor(
  settings: MonitorB8SetupProfile,
  spo2 = 90,
  leadsSet: "limb5" | "none" = "limb5",
): MonitoringState {
  return monitoringAt(
    monitoredPatient({ vitals: { spo2 }, attachments: { ecgLeads: { set: leadsSet, off: [] } } }),
    12_000,
    settings,
  );
}

describe("MonitorB8 beat tone: one planned tone per beat", () => {
  it("B8-ECG-031 B8-SND-010 a QRS plays tone-beat while ECG 1 is valid and the beat source is the ECG (Primary HR with AUTO)", () => {
    const settings = withEcg({});
    expect(beatTone("ecg", stateFor(settings), settings)).toEqual({
      type: "playTone",
      id: "tone-beat",
      gain: 0.5,
    });
  });

  it("B8-ECG-031 a pleth pulse plays tone-pulse while SpO2 has a value and the beat source is the pleth", () => {
    const settings = withEcg({ beatSource: "pleth" });
    expect(beatTone("pleth", stateFor(settings), settings)).toEqual({
      type: "playTone",
      id: "tone-pulse",
      gain: 0.5,
      pitchHz: 880,
    });
    expect(beatTone("ecg", stateFor(settings), settings)).toBeUndefined();
  });

  it("B8-ECG-031 Primary HR takes the source in use for the HR: the pulse rate with the setting Pleth and with AUTO after ECG 1 was lost", () => {
    expect(
      beatKindOf(
        stateFor(withEcg({ primaryHrSource: "pleth" })),
        withEcg({ primaryHrSource: "pleth" }),
      ),
    ).toBe("pleth");
    expect(beatKindOf(stateFor(withEcg({})), withEcg({}))).toBe("ecg");
    expect(
      beatKindOf(stateFor(withEcg({ beatSource: "pleth" })), withEcg({ beatSource: "pleth" })),
    ).toBe("pleth");
    expect(
      beatKindOf(
        stateFor(withEcg({ beatSource: "ecg", primaryHrSource: "pleth" })),
        withEcg({ beatSource: "ecg", primaryHrSource: "pleth" }),
      ),
    ).toBe("ecg");
  });

  it("B8-ECG-032 no beat tone at volume 0", () => {
    const settings = withEcg({ beatVolume: 0 });
    expect(beatTone("ecg", stateFor(settings), settings)).toBeUndefined();
    const pleth = withEcg({ beatVolume: 0, beatSource: "pleth" });
    expect(beatTone("pleth", stateFor(pleth), pleth)).toBeUndefined();
  });

  it("B8-ECG-032 no beat tone while the beat source gives no beats: lead not valid, no SpO2 value", () => {
    const settings = withEcg({});
    expect(beatTone("ecg", stateFor(settings, 90, "none"), settings)).toBeUndefined();
    const pleth = withEcg({ beatSource: "pleth" });
    const quiet = monitoringAt(
      monitoredPatient({ attachments: { spo2Probe: false } }),
      12_000,
      pleth,
    );
    expect(beatTone("pleth", quiet, pleth)).toBeUndefined();
  });

  it.each([1, 2, 5, 9, 10])(
    "B8-ECG-034 B8-SND-019 the beat tone at volume %i plays at the gain n / 10",
    (volume) => {
      const settings = withEcg({ beatVolume: volume });
      expect(beatTone("ecg", stateFor(settings), settings)?.gain).toBeCloseTo(volume / 10, 10);
    },
  );

  it.each([
    [49, 400],
    [50, 400],
    [90, 880],
    [100, 1000],
  ])("B8-ECG-033 B8-SND-011 tone-pulse at the displayed SpO2 %i sounds at %i Hz", (spo2, hz) => {
    const settings = withEcg({ beatSource: "pleth" });
    expect(beatTone("pleth", stateFor(settings, spo2), settings)?.pitchHz).toBe(hz);
  });

  it("B8-ECG-033 B8-SND-012 tone-beat keeps its fixed pitch with Variable Beat Tone Source Off and takes the pitch of SpO2 with SpO2", () => {
    const fixed = withEcg({}, { variableBeatToneSource: "off" });
    expect(beatTone("ecg", stateFor(fixed), fixed)).not.toHaveProperty("pitchHz");
    const variable = withEcg({}, { variableBeatToneSource: "spo2" });
    expect(beatTone("ecg", stateFor(variable, 90), variable)?.pitchHz).toBe(880);
    expect(beatTone("ecg", stateFor(variable, 100), variable)?.pitchHz).toBe(1000);
  });

  it("B8-ECG-033 tone-beat with SpO2 as the variable source keeps the fixed pitch while SpO2 has no value", () => {
    const variable = withEcg({}, { variableBeatToneSource: "spo2" });
    const noProbe = monitoringAt(
      monitoredPatient({ attachments: { spo2Probe: false } }),
      12_000,
      variable,
    );
    expect(beatTone("ecg", noProbe, variable)).toEqual({
      type: "playTone",
      id: "tone-beat",
      gain: 0.5,
    });
  });

  it("B8-SND-020 the beat and the pulse tone play at Beat Volume, the share of the table that is not the alarm and NIBP volumes", () => {
    const settings = withEcg({ beatVolume: 3, beatSource: "ecg" });
    expect(beatTone("ecg", stateFor(settings), settings)?.gain).toBeCloseTo(0.3, 10);
    const pleth = withEcg({ beatVolume: 7, beatSource: "pleth" });
    expect(beatTone("pleth", stateFor(pleth), pleth)?.gain).toBeCloseTo(0.7, 10);
  });

  it("B8-ECG-035 Beat Tone on Brady Only is not modelled: the settings have no such field", () => {
    expect(Object.keys(settingsWith().ecg)).not.toContain("beatToneOnBradyOnly");
  });

  it("B8-SND-014 changing Beat Volume plays tone-beat once at the new volume, none at volume 0", () => {
    expect(beatPreview(7)).toEqual({ type: "playTone", id: "tone-beat", gain: 0.7 });
    expect(beatPreview(0)).toBeUndefined();
    expect(beatPreview(10)).toEqual({ type: "playTone", id: "tone-beat", gain: 1 });
  });
});
