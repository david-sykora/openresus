import { afterEach, describe, expect, it, vi } from "vitest";

import { monitorD3AlsTrainingProfile, monitorD3FactoryProfile } from "@openresus/protocol";

import { formatDateTime } from "../screen/date-time.js";
import { MODE_POSITIONS } from "./events.js";
import { createRig, withMains } from "./machine-rig.test-support.js";
import { monitorD3Machine } from "./monitor-d3-machine.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The groups of the setup profile in the order of D3-SET-005. */
const GROUPS = [
  "general",
  "display",
  "ecg",
  "spo2",
  "nibp",
  "co2",
  "alarms",
  "sounds",
  "manual",
  "aed",
  "pacer",
  "cpr",
  "simulation",
];

/** Every key path of a value, dot-separated, for the checks of what the profile does not have. */
function keyPaths(value: unknown, prefix = ""): readonly string[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return [];
  }
  return Object.entries(value).flatMap(([key, child]) => [
    `${prefix}${key}`,
    ...keyPaths(child, `${prefix}${key}.`),
  ]);
}

describe("MonitorD3 setup: the date, the time and what the device does not have", () => {
  it("D3-SET-013 OQ-2403 the date shows in the three orders of general.dateFormat with the time hh:mm:ss in 24 h and leading zeros", () => {
    const clockMs = Date.UTC(2020, 7, 14, 16, 8, 45);
    expect(formatDateTime(clockMs, "yyyy-mm-dd")).toBe("2020-08-14 16:08:45");
    expect(formatDateTime(clockMs, "mm-dd-yyyy")).toBe("08-14-2020 16:08:45");
    expect(formatDateTime(clockMs, "dd-mm-yyyy")).toBe("14-08-2020 16:08:45");
    expect(formatDateTime(Date.UTC(2021, 0, 5, 3, 4, 5), "dd-mm-yyyy")).toBe("05-01-2021 03:04:05");
  });

  it("D3-SET-013 D3-PWR-093 the text changes when the whole second changes, at 999 ms and 1000 ms", () => {
    const base = Date.UTC(2020, 7, 14, 23, 59, 58);
    expect(formatDateTime(base + 999, "yyyy-mm-dd")).toBe("2020-08-14 23:59:58");
    expect(formatDateTime(base + 1000, "yyyy-mm-dd")).toBe("2020-08-14 23:59:59");
    expect(formatDateTime(base + 2000, "yyyy-mm-dd")).toBe("2020-08-15 00:00:00");
  });

  it("D3-SET-061 the time format is always 24 h: 13:00 is 13:00:00, never a 12 h form", () => {
    expect(formatDateTime(Date.UTC(2020, 0, 1, 13, 0, 0), "yyyy-mm-dd")).toBe(
      "2020-01-01 13:00:00",
    );
    expect(formatDateTime(Date.UTC(2020, 0, 1, 0, 0, 0), "yyyy-mm-dd")).toBe("2020-01-01 00:00:00");
  });

  it.each([
    ["Europe/Prague", Date.UTC(2026, 11, 31, 23, 30, 0), "2027-01-01 00:30:00"],
    ["Europe/Prague", Date.UTC(2026, 6, 1, 12, 0, 0), "2026-07-01 14:00:00"],
    ["America/New_York", Date.UTC(2027, 0, 1, 3, 4, 5), "2026-12-31 22:04:05"],
    ["Asia/Kolkata", Date.UTC(2026, 0, 1, 12, 0, 0), "2026-01-01 17:30:00"],
  ])("D3-SET-060 OQ-2403 the date and time are the local ones of the zone %s", (zone, at, text) => {
    vi.stubEnv("TZ", zone);
    expect(formatDateTime(at, "yyyy-mm-dd")).toBe(text);
  });

  it("D3-SET-062 the patient information model holds only the category, the display settings, the key volume, the voice volume of the AED mode, the ECG, SpO2, CO2, NIBP and alarm settings: no demographics", () => {
    const rig = createRig({ setup: withMains(true) });
    rigs.push(rig);
    expect(Object.keys(rig.snapshot().context.traineeSettings).sort()).toEqual([
      "alarms",
      "brightness",
      "category",
      "co2",
      "ecg",
      "highContrast",
      "keyVolume",
      "nibp",
      "spo2",
      "voiceVolume",
    ]);
    expect(
      keyPaths(monitorD3FactoryProfile).filter((path) =>
        /(^|\.)(age|weight|height|sex|bedNo|patientName)(\.|$)/i.test(path),
      ),
    ).toEqual([]);
  });

  it("D3-SET-063 wave line and draw wave are fixed: no state and no profile field", () => {
    const paths = keyPaths(monitorD3FactoryProfile);
    expect(paths.filter((path) => /waveLine|drawWave|lineWidth/i.test(path))).toEqual([]);
    expect(Object.keys(createRig().snapshot().context).filter((key) => /wave/i.test(key))).toEqual(
      [],
    );
  });

  it("D3-SET-064 SpO2, NIBP and CO2 are always fitted: the profile has their groups and no module switch, and no respiration module state exists", () => {
    const paths = keyPaths(monitorD3FactoryProfile);
    expect(paths).toEqual(expect.arrayContaining(["spo2", "nibp", "co2"]));
    expect(paths.filter((path) => /module|resp\b|fitted/i.test(path))).toEqual([]);
  });

  it("D3-SET-065 D3-SET-066 D3-SET-067 D3-SET-068 no configuration password, export, import, record, auto test, network or custom event names exist: the profile has the 13 groups only and the machine no such state", () => {
    expect(Object.keys(monitorD3FactoryProfile)).toEqual(GROUPS);
    expect(Object.keys(monitorD3AlsTrainingProfile)).toEqual(GROUPS);
    const paths = keyPaths(monitorD3FactoryProfile);
    expect(
      paths.filter((path) =>
        /export|import|record|network|autoTest|userTest|eventName/i.test(path),
      ),
    ).toEqual([]);
    expect(paths.filter((path) => /password/i.test(path))).toEqual(["manual.therapyPassword"]);
    expect(Object.keys(monitorD3Machine.config.states ?? {})).toEqual([
      "off",
      "noPower",
      "starting",
      "on",
      "shuttingDown",
    ]);
  });

  it("D3-SET-069 D3-PWR-004 no start-mode setting exists: the mode of a switch-on is the knob position only, and the profile has no field that names a mode", () => {
    expect(
      keyPaths(monitorD3FactoryProfile).filter((path) => /startMode|powerOnMode/i.test(path)),
    ).toEqual([]);
    expect(MODE_POSITIONS).toHaveLength(5);
  });
});
