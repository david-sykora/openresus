import { describe, expect, it } from "vitest";

import { EcgPathologySchema } from "@openresus/protocol";

import { FIXED_SETTINGS } from "../fixed-settings.js";
import { ROW_IDS, contextRowsOf } from "../monitoring/context-menus.js";
import { viewOf } from "../monitoring/fixtures.test-support.js";
import { click, effectsOfType, profileWith, send, snapshotOf } from "./harness.test-support.js";
import { monitoringOf, monitoringRig, qrsNow, toneGains } from "./monitoring-rig.test-support.js";
import { channelDisplayOf } from "./selectors/channels.js";

import type { Harness, ProfileOverrides } from "./harness.test-support.js";

function rigWith(overrides: ProfileOverrides): Harness {
  return monitoringRig({}, { setup: profileWith(overrides) });
}

function curveSettings(harness: Harness): readonly unknown[] {
  return channelDisplayOf(snapshotOf(harness)).ecg.curves.map((curve) => [
    curve.gain,
    curve.labelKey,
  ]);
}

const KNOWN_ROW_IDS: readonly string[] = Object.values(ROW_IDS);

describe("the ECG settings of the profile", () => {
  it("C3-SET-040 C3-ECG-012 starts the ECG sweep at the speed of the profile", () => {
    expect(monitoringOf(rigWith({ ecg: { speedMmPerS: 50 } })).display.ecgSpeed).toBe(50);
    expect(monitoringOf(rigWith({ ecg: { speedMmPerS: 12.5 } })).display.ecgSpeed).toBe(12.5);
    expect(monitoringOf(monitoringRig({})).display.ecgSpeed).toBe(25);
  });

  it("C3-SET-041 C3-ECG-010 starts with the gain of the profile and evaluates Auto at the switch-on", () => {
    expect(monitoringOf(rigWith({ ecg: { amplitude: 2 } })).display.ecgGain).toBe(2);
    expect(
      curveSettings(rigWith({ ecg: { amplitude: 0.5 } })).map(
        (entry) => (entry as readonly unknown[])[0],
      ),
    ).toEqual([0.5, 0.5]);
    const auto = rigWith({ ecg: { amplitude: "auto" } });
    expect(monitoringOf(auto).display.ecgGain).toBe("auto");
    expect(monitoringOf(auto).ecg.autoGainRhythm).not.toBe("");
  });

  it("C3-ECG-010 OQ-844 evaluates Auto again when the ECG pathology changes, as for a rhythm change, and not for the same pathology", () => {
    const harness = rigWith({ ecg: { amplitude: "auto" } });
    const patient = snapshotOf(harness).context.patient;
    const before = monitoringOf(harness).ecg.autoGainRhythm;
    expect(patient).toBeDefined();
    if (patient === undefined) {
      return;
    }
    const pathology = EcgPathologySchema.parse({
      preset: "nsteLateral",
      stMm: 1.5,
      stage: null,
      sinceMs: 13_000,
      previous: { preset: "none", stMm: null, stage: null },
    });

    send(harness, { type: "patient.updated", snapshot: { ...patient, ecgPathology: pathology } });
    const changed = monitoringOf(harness).ecg.autoGainRhythm;
    send(harness, {
      type: "patient.updated",
      snapshot: { ...patient, ecgPathology: { ...pathology } },
    });

    expect(changed).not.toBe(before);
    expect(changed.endsWith(":13000")).toBe(true);
    expect(monitoringOf(harness).ecg.autoGainRhythm).toBe(changed);
  });

  it("C3-SET-042 C3-ECG-008 marks the QRS only while ecg.qrsMarker is on", () => {
    const off = rigWith({ ecg: { qrsMarker: false } });
    qrsNow(off);
    expect(monitoringOf(off).ecg.marks).toEqual([]);
    const on = rigWith({ ecg: { qrsMarker: true } });
    qrsNow(on);
    expect(monitoringOf(on).ecg.marks).toHaveLength(1);
  });

  it("C3-SET-043 C3-SET-056 C3-SET-067 C3-CO2-006 has no visible effect from ecg.autoCurve, oximetry.autoCurve and co2.autoCurve in the fixed view", () => {
    const shown = (harness: Harness): unknown =>
      JSON.stringify(channelDisplayOf(snapshotOf(harness)));
    const base = shown(monitoringRig({}));
    const changed = shown(
      rigWith({
        ecg: { autoCurve: true },
        oximetry: { autoCurve: false },
        co2: { autoCurve: false },
      }),
    );
    expect(changed).toBe(base);
  });

  it("C3-SET-048 C3-ECG-016 starts with the 20 Hz filter as the profile says", () => {
    expect(monitoringOf(rigWith({ ecg: { filter20Hz: true } })).display.filter20Hz).toBe(true);
    expect(monitoringOf(monitoringRig({})).display.filter20Hz).toBe(false);
  });

  it("C3-SET-051 C3-ECG-031 writes the electrode letters of the colour code of the profile into the texts", () => {
    for (const [code, letters] of [
      ["code1", "R"],
      ["code2", "RA"],
    ] as const) {
      const harness = monitoringRig(
        { attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } },
        { setup: profileWith({ ecg: { electrodeCode: code } }) },
      );
      harness.clock.advanceBy(1000);
      const text = snapshotOf(harness).context.messages.technical.find(
        (entry) => entry.key === "ecgElectrodeLoose",
      );
      expect(text?.params).toEqual({ x: letters });
    }
  });

  it("C3-SET-049 C3-SET-058 keeps the monitoring band and the respiration rate priority fixed: constants of the device, no row in any context menu", () => {
    const constants = FIXED_SETTINGS.filter((setting) =>
      ["C3-SET-049", "C3-SET-058"].includes(setting.id),
    );
    expect(constants.map((setting) => setting.kind)).toEqual(["constant", "constant"]);
    const rows = (["curve1", "curve2", "curve4", "parameter1", "parameter5"] as const).flatMap(
      (field) => contextRowsOf(field, viewOf())?.map((row) => row.id) ?? [],
    );
    expect(rows).not.toContain("band");
    expect(rows).not.toContain("priority");
    expect(rows.filter((id) => !KNOWN_ROW_IDS.includes(id))).toEqual([]);
  });
});

describe("the QRS/pulse tone settings of the profile", () => {
  it("C3-SET-044 C3-ECG-025 enables softkey 1 only while qrsPulseTone.enabled is on", () => {
    const off = rigWith({ qrsPulseTone: { enabled: false } });
    click(off, "soft1");
    expect(snapshotOf(off).context.ui.softkeyMenu).toBeUndefined();
    const on = rigWith({ qrsPulseTone: { enabled: true } });
    click(on, "soft1");
    expect(snapshotOf(on).context.ui.softkeyMenu).toBeDefined();
  });

  it("C3-SET-046 C3-SET-047 C3-SET-057 uses neither the setup volume nor the tone variants: the tone sounds as tone-qrs at the volume of the softkey", () => {
    const harness = rigWith({ qrsPulseTone: { volume: 10, qrsTone: "tone4", pulseTone: "tone1" } });
    click(harness, "soft1");
    click(harness, "soft1");
    qrsNow(harness);
    expect(toneGains(harness)).toEqual([0.4]);
    expect(effectsOfType(harness, "playTone").some((effect) => effect.id === "tone-qrs")).toBe(
      true,
    );
  });

  it("C3-SET-045 C3-ECG-022 gives the tone the pitch of the SpO2 value only with qrsPulseTone.dynamic on", () => {
    const pitchOf = (dynamic: boolean): number | undefined => {
      const harness = rigWith({ qrsPulseTone: { dynamic } });
      harness.clock.advanceBy(11_000);
      click(harness, "soft1");
      click(harness, "soft1");
      qrsNow(harness);
      return effectsOfType(harness, "playTone")
        .filter((effect) => effect.id === "tone-qrs")
        .at(-1)?.pitchHz;
    };
    expect(pitchOf(false)).toBeUndefined();
    expect(pitchOf(true)).toBeCloseTo(400 + ((97 - 50) / 50) * 600, 5);
  });
});

describe("the oximetry and CO2 settings of the profile", () => {
  it("C3-SET-055 C3-SPO-005 starts the pleth sweep at the speed of the profile", () => {
    expect(monitoringOf(rigWith({ oximetry: { speedMmPerS: 50 } })).display.plethSpeed).toBe(50);
    expect(monitoringOf(monitoringRig({})).display.plethSpeed).toBe(25);
  });

  it("C3-SET-060 C3-SPO-006 averages over the time of the profile: 3 s for 2-4 s and 16 s for 16 s", () => {
    for (const [averaging, seconds] of [
      ["2-4s", 3],
      ["4-6s", 5],
      ["16s", 16],
    ] as const) {
      const harness = rigWith({ oximetry: { averaging } });
      harness.clock.advanceBy(10_000 + 30_000);
      expect(monitoringOf(harness).spo2.window).toHaveLength(seconds);
    }
  });

  it("C3-SET-065 C3-SET-066 C3-SET-068 C3-CO2-005 C3-CO2-008 starts the capnogram with the speed, scale and unit of the profile", () => {
    const harness = rigWith({ co2: { speedMmPerS: 12.5, scaleMaxMmHg: 100, unit: "kPa" } });
    expect(monitoringOf(harness).display).toMatchObject({
      co2Speed: 12.5,
      co2Scale: 2,
      co2Unit: "kPa",
    });
    expect(monitoringOf(monitoringRig({})).display).toMatchObject({
      co2Speed: 6.25,
      co2Scale: 0,
      co2Unit: "mmHg",
    });
  });
});
