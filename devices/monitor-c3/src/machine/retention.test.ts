import { describe, expect, it } from "vitest";

import {
  MONITOR_C3_SETUP_PROFILES,
  SetupProfileIdSchema,
  monitorC3FactoryProfile,
} from "@openresus/protocol";
import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { FIXED_SETTINGS, PACER_RANGES, PACER_START_VALUES } from "../fixed-settings.js";
import { monitorC3SetupFields } from "../setup-fields.js";
import {
  BOOT_MS,
  WALL_START_MS,
  click,
  dialPress,
  hold,
  inState,
  powerOn,
  profileWith,
  rotate,
  send,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { KEY_NAMES } from "./keys.js";
import { paletteOf } from "./selectors/palette.js";
import { powerBlockOf } from "./selectors/power-block.js";
import { statusLineOf } from "./selectors/status-line.js";
import { statusOf } from "./selectors/status.js";

import type { Harness } from "./harness.test-support.js";

const AED_TRAINING = SetupProfileIdSchema.parse("aed-training");
const ALS_TRAINING = SetupProfileIdSchema.parse("als-training");

function switchOff(harness: Harness): void {
  click(harness, "on");
  click(harness, "soft4");
  harness.clock.advanceBy(6000);
}

function entryProfile(name: "aed-training" | "als-training"): MonitorC3SetupProfile {
  const profile = Object.entries(MONITOR_C3_SETUP_PROFILES).find(([id]) => id === name)?.[1];
  if (profile === undefined) {
    throw new Error(`The built-in profile ${name} is missing`);
  }
  return profile;
}

function pushProfile(harness: Harness, which: "aed" | "als"): void {
  send(harness, {
    type: "setup.changed",
    profileId: which === "aed" ? AED_TRAINING : ALS_TRAINING,
    profile: entryProfile(which === "aed" ? "aed-training" : "als-training"),
  });
}

describe("a new mission at every switch-on", () => {
  it("C3-PWR-004 C3-PWR-008 PW01 starts every switch-on with fresh mission values, with no continuation after a short off time", () => {
    const harness = startMachine({
      setup: profileWith({ access: { manualDefibCodeRequired: true, manualDefibCode: "0000" } }),
    });
    powerOn(harness);
    harness.clock.advanceBy(5000);
    send(harness, { type: "msg.add", key: "notImplemented" });
    send(harness, { type: "sound.volume", source: "qrs", volume: 8 });
    click(harness, "manual");
    for (const key of ["soft1", "soft1", "soft1", "soft1"] as const) {
      click(harness, key);
    }
    expect(snapshotOf(harness).context.unlocked).toBe(true);
    switchOff(harness);
    harness.clock.advanceBy(100);
    click(harness, "on");
    const context = snapshotOf(harness).context;
    expect(context.unlocked).toBe(false);
    expect(context.messages.line).toEqual([]);
    expect(context.sound.volumes.qrs).toBe("off");
    expect(context.codeDigits).toBe("");
    expect(context.missionStartAt).toBe(harness.clock.now());
    expect(context.ui.highlight).toBeUndefined();
    expect(context.ui.holdPending).toEqual([]);
  });

  it("C3-PWR-008 starts the QRS/pulse tone off and the volumes from the setup at every switch-on (MD-9)", () => {
    const harness = startMachine({
      setup: profileWith({ metronome: { compressionToneVolume: 6, ventilationToneVolume: "off" } }),
    });
    powerOn(harness);
    expect(snapshotOf(harness).context.sound.volumes).toEqual({
      compression: 6,
      ventilation: "off",
      qrs: "off",
    });
    send(harness, { type: "sound.volume", source: "compression", volume: 3 });
    send(harness, { type: "sound.volume", source: "qrs", volume: 10 });
    switchOff(harness);
    powerOn(harness);
    expect(snapshotOf(harness).context.sound.volumes).toEqual({
      compression: 6,
      ventilation: "off",
      qrs: "off",
    });
  });

  it("C3-PWR-008 takes the palette from display.colours at every switch-on", () => {
    const light = startMachine({ setup: profileWith({ display: { colours: "default" } }) });
    powerOn(light);
    expect(paletteOf(snapshotOf(light))).toBe("default");
    const dark = startMachine();
    powerOn(dark);
    expect(paletteOf(snapshotOf(dark))).toBe("inverted");
  });

  it("C3-PWR-071 keeps the mission context while the mode changes within a mission", () => {
    const harness = startMachine({
      setup: profileWith({ access: { manualDefibCodeRequired: true, manualDefibCode: "0000" } }),
    });
    powerOn(harness);
    const startedAt = snapshotOf(harness).context.missionStartAt;
    click(harness, "manual");
    for (const key of ["soft1", "soft1", "soft1", "soft1"] as const) {
      click(harness, key);
    }
    click(harness, "aed");
    click(harness, "manual");
    expect(snapshotOf(harness).context.unlocked).toBe(true);
    expect(snapshotOf(harness).context.missionStartAt).toBe(startedAt);
  });
});

describe("settings changed during a mission", () => {
  it("C3-PWR-070 C3-SET-003 PW33 last until switch-off: the palette toggled by holding Monitor is the profile's again at the next switch-on", () => {
    const harness = startMachine();
    powerOn(harness);
    hold(harness, "monitor", 3000);
    expect(paletteOf(snapshotOf(harness))).toBe("default");
    switchOff(harness);
    powerOn(harness);
    expect(paletteOf(snapshotOf(harness))).toBe("inverted");
  });

  it("C3-PWR-006 applies the setup profile at switch-on: a profile pushed during a mission takes effect at the next one", () => {
    const harness = startMachine();
    powerOn(harness);
    pushProfile(harness, "aed");
    expect(snapshotOf(harness).context.setup.access.manualDefibCodeRequired).toBe(false);
    click(harness, "manual");
    expect(inState(harness, { on: { mode: "manual" } })).toBe(true);
    switchOff(harness);
    expect(snapshotOf(harness).context.setup.access.manualDefibCodeRequired).toBe(false);
    powerOn(harness);
    expect(snapshotOf(harness).context.setup.access.manualDefibCodeRequired).toBe(true);
    expect(snapshotOf(harness).context.setupProfileId).toBe("aed-training");
    expect(snapshotOf(harness).context.pending).toBeUndefined();
  });

  it("C3-SET-001 PW32 stores a profile chosen while off for the next switch-on and names it in the status", () => {
    const harness = startMachine();
    pushProfile(harness, "als");
    expect(statusOf(snapshotOf(harness))).toMatchObject({
      setupProfileId: "factory",
      pendingSetupProfileId: "als-training",
    });
    click(harness, "on");
    expect(statusOf(snapshotOf(harness))).toMatchObject({ setupProfileId: "als-training" });
    expect(statusOf(snapshotOf(harness)).pendingSetupProfileId).toBeUndefined();
  });

  it("C3-SET-001 PW33 leaves a profile chosen while starting up, on or shutting down pending", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceBy(5000);
    pushProfile(harness, "aed");
    expect(statusOf(snapshotOf(harness))).toMatchObject({
      setupProfileId: "factory",
      pendingSetupProfileId: "aed-training",
    });
    harness.clock.advanceBy(BOOT_MS);
    pushProfile(harness, "als");
    expect(statusOf(snapshotOf(harness))).toMatchObject({
      setupProfileId: "factory",
      pendingSetupProfileId: "als-training",
    });
    click(harness, "on");
    click(harness, "soft4");
    pushProfile(harness, "aed");
    expect(statusOf(snapshotOf(harness)).pendingSetupProfileId).toBe("aed-training");
  });

  it("C3-SET-001 a later profile replaces the pending one", () => {
    const harness = startMachine();
    pushProfile(harness, "aed");
    pushProfile(harness, "als");
    click(harness, "on");
    expect(snapshotOf(harness).context.setupProfileId).toBe("als-training");
  });

  it("C3-SET-002 PW32 PW33 applies the battery slots and mains of the simulation group at once, also while off", () => {
    const harness = startMachine();
    pushProfile(harness, "aed");
    send(harness, {
      type: "setup.changed",
      profileId: AED_TRAINING,
      profile: profileWith({
        simulation: {
          battery1: { kind: "charged", chargePercent: 33 },
          battery2: { kind: "absent" },
          mains: true,
        },
      }),
    });
    expect(snapshotOf(harness).context.slots).toEqual({ slot1: 33, slot2: "absent", slot3: 100 });
    expect(snapshotOf(harness).context.mains).toBe(true);
    powerOn(harness);
    expect(powerBlockOf(snapshotOf(harness)).percent).toBe(44);
  });

  it("C3-SET-002 OQ-554 does not set the slots again when the pending profile is taken over at the switch-on", () => {
    const harness = startMachine();
    send(harness, {
      type: "setup.changed",
      profileId: AED_TRAINING,
      profile: profileWith({ simulation: { battery1: { kind: "charged", chargePercent: 33 } } }),
    });
    send(harness, { type: "server.setBattery", slot: 1, levelPercent: 77 });
    click(harness, "on");
    expect(snapshotOf(harness).context.slots.slot1).toBe(77);
    expect(snapshotOf(harness).context.setupProfileId).toBe("aed-training");
  });

  it("C3-SET-002 uses selfTestResult only at the next switch-on and nibpDurationProfile from the next measurement", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, {
      type: "setup.changed",
      profileId: AED_TRAINING,
      profile: profileWith({ simulation: { selfTestResult: "fail", nibpDurationProfile: "demo" } }),
    });
    expect(snapshotOf(harness).context.setup.simulation).toMatchObject({
      selfTestResult: "pass",
      nibpDurationProfile: "demo",
    });
    expect(snapshotOf(harness).context.messages.technical).toEqual([]);
    switchOff(harness);
    click(harness, "on");
    harness.clock.advanceBy(BOOT_MS);
    expect(snapshotOf(harness).context.messages.technical.map((entry) => entry.key)).toEqual([
      "selftestFailed",
    ]);
  });

  it("C3-SET-002 starts no timer when the profile repeats the conditions already in force", () => {
    const harness = startMachine();
    send(harness, {
      type: "setup.changed",
      profileId: AED_TRAINING,
      profile: profileWith({ access: { manualDefibCodeRequired: true, manualDefibCode: "0000" } }),
    });
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("C3-SET-003 offers no way to change the profile on the device: the setup stays as pushed by the instructor", () => {
    const harness = startMachine();
    powerOn(harness);
    const before = snapshotOf(harness).context.setup;
    for (const key of ["back", "home", "event", "browser"] as const) {
      click(harness, key);
    }
    send(harness, { type: "dial.press" });
    expect(snapshotOf(harness).context.setup).toBe(before);
    expect(monitorC3FactoryProfile).toBe(before);
  });
});

describe("the date and time", () => {
  it("C3-PWR-074 keeps one constant brightness and never dims, in monitoring mode too, however long no key is pressed", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.clock.advanceBy(15 * 60_000 + 1);
    expect(inState(harness, { on: { display: "dark", mode: "monitoring" } })).toBe(true);
    expect(
      Object.keys(snapshotOf(harness).context).filter((name) => /dim|bright/iu.test(name)),
    ).toEqual([]);
  });

  it("C3-PWR-072 C3-SCR-009 OQ-513 reads the time of day from the injected wall clock and does not reset it at a switch-off or switch-on", () => {
    const harness = startMachine();
    const wallEpochMs = (): number => statusLineOf(snapshotOf(harness)).timeBlock.wallEpochMs;
    expect(wallEpochMs()).toBe(WALL_START_MS);
    powerOn(harness);
    expect(wallEpochMs()).toBe(WALL_START_MS + BOOT_MS);
    switchOff(harness);
    harness.clock.advanceBy(3_600_000);
    expect(wallEpochMs()).toBe(WALL_START_MS + BOOT_MS + 6000 + 3_600_000);
    click(harness, "on");
    expect(wallEpochMs()).toBe(harness.wallClock.nowEpochMs());
    expect(statusLineOf(snapshotOf(harness)).timeBlock.missionMs).toBe(0);
  });

  it("C3-PWR-073 counts the mission time from the switch-on press and restarts it with every mission", () => {
    const harness = startMachine();
    harness.clock.advanceBy(1000);
    click(harness, "on");
    harness.clock.advanceBy(BOOT_MS);
    expect(statusLineOf(snapshotOf(harness)).timeBlock.missionMs).toBe(BOOT_MS);
    harness.clock.advanceBy(30_000);
    expect(statusLineOf(snapshotOf(harness)).timeBlock.missionMs).toBe(BOOT_MS + 30_000);
    switchOff(harness);
    click(harness, "on");
    expect(statusLineOf(snapshotOf(harness)).timeBlock.missionMs).toBe(0);
  });

  it("UI34 switches the time block between the time of day (shown first) and the mission time every 5 s", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(statusLineOf(snapshotOf(harness)).timeBlock.phase).toBe("timeOfDay");
    harness.clock.advanceBy(4999);
    expect(statusLineOf(snapshotOf(harness)).timeBlock.phase).toBe("timeOfDay");
    harness.clock.advanceBy(1);
    expect(statusLineOf(snapshotOf(harness)).timeBlock.phase).toBe("missionTime");
    harness.clock.advanceBy(5000);
    expect(statusLineOf(snapshotOf(harness)).timeBlock.phase).toBe("timeOfDay");
  });
});

const SPEC_FILES = import.meta.glob<string>(
  "../../../../docs/devices/monitor-c3/03-power-and-setup.md",
  { query: "?raw", import: "default", eager: true },
);

/** The settings that are not profile fields, by the IDs of the table of the specification (C3-SET-006). */
const NON_FIELD_IDS: readonly string[] = [
  "C3-SET-012",
  "C3-SET-014",
  "C3-SET-020",
  "C3-SET-021",
  "C3-SET-022",
  "C3-SET-030",
  "C3-SET-031",
  "C3-SET-032",
  "C3-SET-033",
  "C3-SET-034",
  "C3-SET-049",
  "C3-SET-050",
  "C3-SET-058",
  "C3-SET-094",
  "C3-SET-095",
  "C3-SET-115",
  "C3-SET-116",
  "C3-SET-121",
  "C3-SET-143",
];

/** One row of the table "Device settings that are not profile fields": the ID and its "In the simulator" cell. */
interface NonFieldRow {
  readonly id: string;
  readonly simulator: string;
}

function nonFieldRows(): readonly NonFieldRow[] {
  const text = Object.values(SPEC_FILES).join("");
  const section = text.slice(
    text.indexOf("### Device settings that are not profile fields"),
    text.indexOf("Further configuration groups"),
  );
  return section.split("\n").flatMap((line) => {
    const cells = line.split("|").map((cell) => cell.trim());
    const id = cells[1] ?? "";
    return /^C3-SET-\d{3}$/u.test(id) ? [{ id, simulator: cells[4] ?? "" }] : [];
  });
}

/** What the "In the simulator" cell says the simulator does (03, C3-SET-006). */
function kindOfCell(cell: string): string {
  const words = cell.replace(/^\(/u, "");
  if (/^not (simulated|modelled)/u.test(words)) {
    return "notSimulated";
  }
  if (words.startsWith("local time of the host")) {
    return "wallClock";
  }
  if (words.startsWith("replaced by the profile")) {
    return "replacedByProfile";
  }
  return /^(fixed|constant)/u.test(words) ? "constant" : "unknown";
}

describe("settings that are not profile fields", () => {
  const profileIds = monitorC3SetupFields.map((descriptor) => descriptor.requirementId);
  const rows = nonFieldRows();

  it("C3-SET-006 reads the 19 rows from the table of the specification and lists the same IDs here", () => {
    expect(rows.map((row) => row.id)).toEqual(NON_FIELD_IDS);
    expect(FIXED_SETTINGS.map((setting) => setting.id)).toEqual(NON_FIELD_IDS);
  });

  it.each(NON_FIELD_IDS.map((id) => [id] as const))(
    "%s has no profile field and no control, and the simulator does what the table says",
    (id) => {
      expect(profileIds).not.toContain(id);
      const row = rows.find((entry) => entry.id === id);
      expect(row, `${id} is in the specification`).toBeDefined();
      expect(FIXED_SETTINGS.find((setting) => setting.id === id)?.kind).toBe(
        kindOfCell(row?.simulator ?? ""),
      );
    },
  );

  it("C3-SET-014 has no effect and no control: no event, command, profile or key reaches such a setting", () => {
    const harness = startMachine();
    powerOn(harness);
    const before = snapshotOf(harness).context;
    expect(Object.keys(before).sort()).toEqual(
      [
        "clock",
        "codeDigits",
        "codePage",
        "ecg12",
        "ecg12Ids",
        "ecg12Send",
        "decisionOverride",
        "hooks",
        "jogLightLit",
        "messages",
        "metronome",
        "mains",
        "missionStartAt",
        "mode",
        "monitoring",
        "nibp",
        "nibpNextFailure",
        "operatingLedLit",
        "pacer",
        "patient",
        "pending",
        "powerBlockForm",
        "powerDownCount",
        "remainingMinutes",
        "setup",
        "setupProfileId",
        "slots",
        "sound",
        "startMode",
        "sync",
        "therapy",
        "therapyCableConnected",
        "ui",
        "unlocked",
        "wallClock",
      ].sort(),
    );
    for (const key of KEY_NAMES.filter((name) => name !== "on")) {
      click(harness, key);
    }
    rotate(harness, 1, 20);
    dialPress(harness);
    harness.clock.advanceBy(600_000);
    expect(snapshotOf(harness).context.setup).toBe(before.setup);
    expect(snapshotOf(harness).context.setupProfileId).toBe(before.setupProfileId);
    expect(snapshotOf(harness).context.pending).toBeUndefined();
    expect(Object.keys(snapshotOf(harness).context).sort()).toEqual(Object.keys(before).sort());
  });

  it("C3-SET-020 C3-SET-021 C3-SET-022 C3-PWR-074 keeps one constant brightness: the screen never dims, however long the device idles", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.clock.advanceBy(3_600_000);
    expect(inState(harness, { on: { display: "dark" } })).toBe(true);
    expect(monitorC3SetupFields.map((descriptor) => descriptor.path)).not.toContain(
      "display.brightness",
    );
  });

  it("C3-SET-115 C3-SET-116 fixes the pacer start values and ranges as constants", () => {
    expect(PACER_START_VALUES).toEqual({ mode: "demand", currentMa: 0, rateBpm: 70 });
    expect(PACER_RANGES.frequency).toEqual({ minPerMin: 30, maxPerMin: 150, stepPerMin: 5 });
    expect(PACER_RANGES.overdriveFrequency).toEqual({
      minPerMin: 30,
      maxPerMin: 300,
      stepPerMin: 1,
    });
    expect(PACER_RANGES.intensity).toEqual({ minMa: 0, maxMa: 150 });
  });

  it("C3-SET-143 charges change only by the instructor, never by the device", () => {
    const harness = startMachine();
    powerOn(harness);
    // One hour of once-per-second timers is enough to show that the device drains nothing; a day made this test exceed the 5 s timeout under coverage.
    harness.clock.advanceBy(3_600_000);
    expect(snapshotOf(harness).context.slots).toEqual({ slot1: 100, slot2: 100, slot3: 100 });
  });
});
