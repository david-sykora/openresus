import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { SetupProfileIdSchema, SetupProfileSummarySchema } from "@openresus/protocol";
import type { DeviceId, MonitorStatusView } from "@openresus/protocol";

import { connectionOf, pillOf, profileIdOf, profileNameOf, rowStatusParts } from "./device-rows.js";

import type { StatusField } from "./status-strip-model.js";

const t = createTranslator({ locale: "en", catalogues }).t;

function status(extra: Partial<MonitorStatusView> = {}): MonitorStatusView {
  return {
    powered: true,
    setupProfileId: SetupProfileIdSchema.parse("factory"),
    ...extra,
  };
}

/** The part of a device that names its profile. */
interface ProfiledDevice {
  readonly setupProfileId: ReturnType<typeof SetupProfileIdSchema.parse> | null;
  readonly deviceId: DeviceId;
}

describe("rows of the device list", () => {
  it("PV-04 words the connection: disconnected, connected and on, connected and off, connected without a status", () => {
    expect(connectionOf({ connected: false }, status())).toBe("disconnected");
    expect(connectionOf({ connected: false }, undefined)).toBe("disconnected");
    expect(connectionOf({ connected: true }, status({ powered: true }))).toBe("on");
    expect(connectionOf({ connected: true }, status({ powered: false }))).toBe("off");
    expect(connectionOf({ connected: true }, undefined)).toBe("connected");
  });

  it("PV-04 UI-32 gives only a connected and powered device the ok tone, the others a neutral pill with a word", () => {
    expect(pillOf("on")).toEqual({ key: "controlPanel.device.row.connectedOn", tone: "ok" });
    expect(pillOf("off")).toEqual({ key: "controlPanel.device.row.connectedOff", tone: "neutral" });
    expect(pillOf("connected").tone).toBe("neutral");
    expect(pillOf("disconnected")).toEqual({
      key: "controlPanel.device.row.disconnected",
      tone: "neutral",
    });
    expect(t(pillOf("on").key)).toBe("Connected · on");
    expect(t(pillOf("off").key)).toBe("Connected · off");
    expect(t(pillOf("disconnected").key)).toBe("Disconnected");
  });

  const FIELDS: readonly StatusField[] = [
    { id: "mode", labelKey: "controlPanel.device.status.mode", value: "AED" },
    { id: "energy", labelKey: "controlPanel.device.status.energy", value: "200 J" },
    { id: "shocks", labelKey: "controlPanel.device.status.shocks", value: "2" },
    {
      id: "profile",
      labelKey: "controlPanel.device.status.profile",
      value: "Factory · after power-on ALS",
    },
    { id: "powerOn", labelKey: "controlPanel.device.status.powerOn", value: "Manual" },
  ];

  it("PV-04 takes the mode and the energy of the status strip and leaves the shocks and the power-on mode out", () => {
    expect(rowStatusParts(FIELDS, status()).modeAndEnergy).toEqual(["AED", "200 J"]);
    expect(rowStatusParts([], undefined)).toEqual({ pendingProfile: undefined, modeAndEnergy: [] });
  });

  it("ST-08 PV-04 shows the profile line only while another profile waits for the next power-on", () => {
    const alsId = SetupProfileIdSchema.parse("als-training");
    expect(rowStatusParts(FIELDS, status()).pendingProfile).toBeUndefined();
    expect(rowStatusParts(FIELDS, status({ pendingSetupProfileId: alsId })).pendingProfile).toBe(
      "Factory · after power-on ALS",
    );
    expect(
      rowStatusParts(FIELDS, status({ pendingSetupProfileId: status().setupProfileId }))
        .pendingProfile,
    ).toBeUndefined();
  });

  it("PV-04 names the profile of a row: a listed one, the deleted one once the list is known, the id before", () => {
    const factory = SetupProfileSummarySchema.parse({
      id: "factory",
      deviceId: "monitor-l15",
      builtin: true,
      nameKey: "controlPanel.setupProfiles.builtin.factory",
    });
    const custom = SetupProfileSummarySchema.parse({
      id: "custom-9a8b7c6d-1",
      deviceId: "monitor-l15",
      builtin: false,
      name: "Kurz ALS",
      baseProfileId: "factory",
      updatedAt: 0,
    });
    expect(profileNameOf(t, "factory", [factory, custom])).toBe("Factory");
    expect(profileNameOf(t, "custom-9a8b7c6d-1", [factory, custom])).toBe("Kurz ALS");
    expect(profileNameOf(t, "custom-gone", [factory, custom])).toBe("Custom profile (deleted)");
    expect(profileNameOf(t, "als-training", undefined)).toBe("ALS training");
    expect(profileNameOf(t, "custom-gone", [])).toBe("custom-gone");
  });

  it("PV-04 PV-09 takes the profile of the device, else the session default of its model, else the factory profile", () => {
    const defaults = { "monitor-l15": "als-training" };
    const own: ProfiledDevice = {
      setupProfileId: SetupProfileIdSchema.parse("aed-training"),
      deviceId: "monitor-l15",
    };
    expect(profileIdOf(own, defaults, "monitor-l15")).toBe("aed-training");
    expect(profileIdOf({ ...own, setupProfileId: null }, defaults, "monitor-l15")).toBe(
      "als-training",
    );
    expect(
      profileIdOf(
        { ...own, setupProfileId: null, deviceId: "monitor-c3" },
        defaults,
        "monitor-l15",
      ),
    ).toBe("factory");
    expect(profileIdOf(undefined, defaults, "monitor-l15")).toBe("als-training");
    expect(profileIdOf(undefined, undefined, "monitor-c3")).toBe("factory");
  });
});
