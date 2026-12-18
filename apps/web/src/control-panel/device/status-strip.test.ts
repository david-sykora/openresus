import { describe, expect, it } from "vitest";

import {
  DeviceInstanceIdSchema,
  DeviceStatusEnvelopeSchema,
  SetupProfileSummarySchema,
  monitorStatusViewOf,
} from "@openresus/protocol";
import type { MonitorPacerView, MonitorStatusView, SetupProfileSummary } from "@openresus/protocol";

import { findDeviceDefinition } from "../../devices/registry.js";
import { threeSlotMonitorDefinition } from "../preparation/fake-registry.test-support.js";
import { statusOfInstance, statusStripBadges, statusStripFields } from "./status-strip-model.js";
import { statusViewOf } from "./status-view.test-support.js";

import type { StatusStripInput } from "./status-strip-model.js";

const OTHER_ID = "323e4567-e89b-82d3-a456-426614174099";

const PROFILES: readonly SetupProfileSummary[] = [
  SetupProfileSummarySchema.parse({
    id: "factory",
    deviceId: "monitor-l15",
    builtin: true,
    nameKey: "controlPanel.setupProfiles.builtin.factory",
  }),
];

function inputOf(status: MonitorStatusView | undefined, connected = true): StatusStripInput {
  return {
    connected,
    status,
    definition: findDeviceDefinition("monitor-l15"),
    profiles: PROFILES,
    profileName: (summary, id) => (summary === undefined ? id : summary.id),
    formatPendingProfile: (active, pending) => `${active} · after power-on ${pending}`,
    modeLabel: (mode) => mode.toUpperCase(),
    startModeLabel: (mode) => mode,
    energyUnit: "J",
  };
}

describe("NT-06 the status strip of a model without batteries and therapy", () => {
  const b8 = monitorStatusViewOf(
    DeviceStatusEnvelopeSchema.parse({
      deviceInstanceId: OTHER_ID,
      deviceId: "monitor-b8",
      status: { powered: true, setupProfileId: "factory", mains: true },
    }),
  );

  it("NT-06 shows the mode and the profile of a MonitorB8, and no battery, energy or shock field", () => {
    const fields = statusStripFields({ ...inputOf(b8), definition: undefined });

    expect(fields.map((field) => field.id)).toEqual(["mode", "profile"]);
    expect(fields.map((field) => field.value).join(" ")).not.toMatch(/\d+ J|%/u);
  });

  it("NT-06 gives a MonitorB8 neither a Sync badge nor a pacer badge", () => {
    const badges = statusStripBadges({
      status: b8,
      syncLabel: "SYNC",
      syncModeLabel: (mode) => mode,
      pacerLabel: () => "PACER",
    });

    expect(badges).toEqual([]);
  });
});

describe("status-strip-model", () => {
  it("DV-02 returns no fields when status is missing", () => {
    expect(statusStripFields(inputOf(undefined))).toEqual([]);
  });

  it("ST-08 shows a pending profile only while it differs from the active one", () => {
    const pending = statusViewOf({ pendingSetupProfileId: "aed-training" });
    const same = statusViewOf({ pendingSetupProfileId: "factory" });
    const value = (status: MonitorStatusView): string | undefined =>
      statusStripFields(inputOf(status)).find((field) => field.id === "profile")?.value;
    expect(value(pending)).toBe("factory · after power-on aed-training");
    expect(value(same)).toBe("factory");
  });

  it("DV-02 omits mode, energy and shocks when the status does not report them", () => {
    const status = statusViewOf();
    const fields = statusStripFields(inputOf(status));
    expect(fields.map((field) => field.id)).toEqual(["profile", "powerOn"]);
  });

  it("DV-02 includes mode, energy, shocks and a pending profile wording", () => {
    const status = statusViewOf({
      pendingSetupProfileId: "aed-training",
      mode: "aed",
      selectedEnergyJ: 200,
      shockCount: 2,
    });
    const fields = statusStripFields(inputOf(status));
    expect(fields.find((field) => field.id === "mode")?.value).toBe("AED");
    expect(fields.find((field) => field.id === "energy")?.value).toBe("200 J");
    expect(fields.find((field) => field.id === "shocks")?.value).toBe("2");
    expect(fields.find((field) => field.id === "profile")?.value).toBe(
      "factory · after power-on aed-training",
    );
  });

  it("DV-02 statusOfInstance finds the latest envelope for an instance", () => {
    const id = DeviceInstanceIdSchema.parse("323e4567-e89b-82d3-a456-426614174002");
    const envelope = DeviceStatusEnvelopeSchema.parse({
      deviceInstanceId: id,
      deviceId: "monitor-l15",
      status: { powered: false, setupProfileId: "factory" },
    });
    expect(statusOfInstance([envelope], id)?.powered).toBe(false);
    expect(statusOfInstance([envelope], DeviceInstanceIdSchema.parse(OTHER_ID))).toBeUndefined();
    expect(statusOfInstance([], id)).toBeUndefined();
  });

  describe("badges", () => {
    const labels = {
      syncLabel: "SYNC",
      syncModeLabel: (mode: string): string => (mode === "autoSync" ? "Auto Sync" : "Sync"),
      pacerLabel: (pacer: MonitorPacerView): string =>
        `PACER ${String(pacer.rateBpm)}/${String(pacer.currentMa)}${pacer.paused ? " P" : ""}`,
    };
    const badgesOf = (extra: Record<string, unknown>): readonly string[] =>
      statusStripBadges({
        status: statusViewOf({ ...extra }),
        ...labels,
      }).map((badge) => badge.label);

    it("PS-04 shows SYNC while Sync is on and nothing while it is off or absent", () => {
      expect(badgesOf({ syncOn: true })).toEqual(["SYNC"]);
      expect(badgesOf({ syncOn: false })).toEqual([]);
      expect(badgesOf({})).toEqual([]);
    });

    it("PS-04 shows PACER with the set rate and current while the pacer is on", () => {
      const pacer = { on: true, rateBpm: 70, currentMa: 80, mode: "demand", paused: false };

      expect(badgesOf({ pacer })).toEqual(["PACER 70/80"]);
    });

    it("PS-04 adds the P suffix while the pacer is paused", () => {
      const pacer = { on: true, rateBpm: 70, currentMa: 80, mode: "demand", paused: true };

      expect(badgesOf({ pacer })).toEqual(["PACER 70/80 P"]);
    });

    it("PS-04 shows no pacer badge while the pacer is off, and a pacer at 0 mA with its current", () => {
      const off = { on: false, rateBpm: 60, currentMa: 0, mode: "demand", paused: false };
      const zero = { on: true, rateBpm: 60, currentMa: 0, mode: "nonDemand", paused: false };

      expect(badgesOf({ pacer: off })).toEqual([]);
      expect(badgesOf({ pacer: zero })).toEqual(["PACER 60/0"]);
    });

    it("PS-04 shows both badges when the status has both (the device keeps them apart)", () => {
      const pacer = { on: true, rateBpm: 40, currentMa: 200, mode: "nonDemand", paused: false };

      expect(badgesOf({ syncOn: true, pacer })).toEqual(["SYNC", "PACER 40/200"]);
    });

    it("PS-04 shows no badge without a status", () => {
      expect(statusStripBadges({ status: undefined, ...labels })).toEqual([]);
    });
  });
});

/** The status view of a model that is not MonitorL15: its own mode words and a synchronisation mode. */
const FAKE_MODEL_VIEW: MonitorStatusView = {
  powered: true,
  setupProfileId: statusViewOf().setupProfileId,
  mode: { name: "pacer-fix", therapyMode: "pacer" },
  selectedEnergyJ: 2,
  shockCount: 0,
  sync: { on: true, mode: "autoSync" },
  pacer: {
    on: true,
    rateBpm: 300,
    currentMa: 150,
    demand: true,
    overdrive: true,
    paused: true,
    pauseKind: "stopped",
  },
};

describe("status-strip-model with a model that is not MonitorL15", () => {
  const fakeInput = (status: MonitorStatusView): StatusStripInput => ({
    ...inputOf(status),
    definition: threeSlotMonitorDefinition(),
  });

  it("shows the mode word of the model through the same label function", () => {
    const fields = statusStripFields(fakeInput(FAKE_MODEL_VIEW));
    expect(fields.find((field) => field.id === "mode")?.value).toBe("PACER-FIX");
    expect(fields.find((field) => field.id === "energy")?.value).toBe("2 J");
  });

  it("derives no power-on mode from a definition that has no such value", () => {
    const fields = statusStripFields(fakeInput(FAKE_MODEL_VIEW));
    expect(fields.map((field) => field.id)).not.toContain("powerOn");
    expect(statusStripFields({ ...fakeInput(FAKE_MODEL_VIEW), definition: undefined })).toEqual(
      fields,
    );
  });

  it("shows the pacer badge with its pause and the Sync badge of the manual mode", () => {
    const badges = statusStripBadges({
      status: { ...FAKE_MODEL_VIEW, mode: { name: "manual", therapyMode: "manual" } },
      syncLabel: "SYNC",
      syncModeLabel: (mode) => (mode === "autoSync" ? "Auto Sync" : "Sync"),
      pacerLabel: (pacer) =>
        `PACER ${String(pacer.rateBpm)}/${String(pacer.currentMa)}${pacer.paused ? " P" : ""}`,
    });
    expect(badges.map((badge) => badge.label)).toEqual(["Auto Sync", "PACER 300/150 P"]);
  });
});

describe("status-strip-model of MonitorC3", () => {
  const labels = {
    syncLabel: "SYNC",
    syncModeLabel: (mode: string): string => (mode === "autoSync" ? "Auto Sync" : "Sync"),
    pacerLabel: (pacer: MonitorPacerView): string => String(pacer.overdrive),
  };
  const view = (
    mode: MonitorStatusView["mode"],
    sync: MonitorStatusView["sync"],
  ): MonitorStatusView => ({
    powered: true,
    setupProfileId: statusViewOf().setupProfileId,
    ...(mode === undefined ? {} : { mode }),
    ...(sync === undefined ? {} : { sync }),
  });

  it.each([
    ["sync", "Sync"],
    ["autoSync", "Auto Sync"],
  ])(
    "CC-06 shows the Sync badge %s only while the mode is manual (C3-SYN-016)",
    (syncMode, text) => {
      const manual = view({ name: "manual", therapyMode: "manual" }, { on: true, mode: syncMode });
      expect(statusStripBadges({ status: manual, ...labels }).map((badge) => badge.label)).toEqual([
        text,
      ]);
      for (const other of ["monitoring", "aed", "pacer"] as const) {
        const status = view({ name: other, therapyMode: other }, { on: true, mode: syncMode });
        expect(statusStripBadges({ status, ...labels })).toEqual([]);
      }
    },
  );

  it("CC-06 shows no Sync badge while Sync is off or the mode is unknown, whatever the stored mode", () => {
    const off = view({ name: "manual", therapyMode: "manual" }, { on: false });
    expect(statusStripBadges({ status: off, ...labels })).toEqual([]);
    const unknown = view(undefined, { on: true, mode: "sync" });
    expect(statusStripBadges({ status: unknown, ...labels })).toEqual([]);
  });

  it("CC-06 marks only a stopped pacer as a warning badge", () => {
    const pacer = (extra: Record<string, unknown>): MonitorStatusView => ({
      ...view(undefined, undefined),
      pacer: {
        on: true,
        rateBpm: 70,
        currentMa: 50,
        demand: false,
        overdrive: false,
        paused: false,
        ...extra,
      },
    });
    const warn = (status: MonitorStatusView): boolean | undefined =>
      statusStripBadges({ status, ...labels })[0]?.warn;
    expect(warn(pacer({ paused: true, pauseKind: "stopped" }))).toBe(true);
    expect(warn(pacer({ paused: true, pauseKind: "quarterRate" }))).toBeUndefined();
    expect(warn(pacer({ paused: true }))).toBeUndefined();
    expect(warn(pacer({}))).toBeUndefined();
  });
});
