import { cleanup, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sessionStateWire } from "../../session/fixtures.test-support.js";
import {
  ALL_DEFAULTS_SET,
  ALL_MODELS,
  FIRST,
  checkedName,
  defaultCommands,
  openAdvanced,
  openMore,
  openSetup,
  radioNames,
  visit,
} from "./setup.test-support.js";

beforeEach(() => {
  visit("/");
});

afterEach(() => {
  cleanup();
});

describe("setup defaults", { timeout: 20_000 }, () => {
  it("MP-10 sends als-training once for every monitor model that has no default", async () => {
    const { socket } = await openSetup({});
    await vi.waitFor(() => {
      expect(defaultCommands(socket)).toHaveLength(5);
    });
    expect(defaultCommands(socket)).toEqual(
      ALL_MODELS.map((deviceId) => ({
        type: "setDefaultSetupProfile",
        deviceId,
        profileId: "als-training",
      })),
    );
    // A later state does not send it again: once per page load.
    socket.receive(
      "session:state",
      sessionStateWire({ devices: [FIRST], defaultSetupProfiles: {} }),
    );
    await screen.findByRole("heading", { name: "Training setup" });
    expect(defaultCommands(socket)).toHaveLength(5);
  });

  it("MP-10 sends the defaults although the profile choice is not on the screen", async () => {
    const { socket } = await openSetup({});
    await vi.waitFor(() => {
      expect(defaultCommands(socket)).toHaveLength(5);
    });
    expect(screen.queryByRole("radiogroup", { name: "Monitor setup profile" })).toBeNull();
  });

  it("MP-10 leaves a model that already has a default alone", async () => {
    const { socket } = await openSetup({ "monitor-l15": "factory", "monitor-d3": "als-training" });
    await vi.waitFor(() => {
      expect(defaultCommands(socket)).toHaveLength(3);
    });
    expect(defaultCommands(socket).map((command) => command["deviceId"])).toEqual([
      "monitor-c3",
      "monitor-b8",
      "monitor-g1",
    ]);
  });

  it("MP-10 sends nothing when every model has a default", async () => {
    const { socket } = await openSetup(ALL_DEFAULTS_SET);
    await screen.findByRole("heading", { name: "Training setup" });
    expect(defaultCommands(socket)).toEqual([]);
  });
});

describe("the profile of the model of a connected monitor in More", { timeout: 20_000 }, () => {
  it("MP-09 SX-44 B8-SET-004 B8-SET-041 offers the alarm training profile in the group of a connected MonitorB8 and not before", async () => {
    const { socket } = await openMore(ALL_DEFAULTS_SET, { devices: [] });
    await openAdvanced();
    await vi.waitFor(() => {
      expect(radioNames("Monitor setup profile")).toEqual(["Factory", "ALS training"]);
    });
    expect(screen.queryByRole("radiogroup", { name: "MonitorB8" })).toBeNull();
    socket.receive(
      "session:state",
      sessionStateWire({
        devices: [{ ...FIRST, deviceId: "monitor-b8" }],
        defaultSetupProfiles: ALL_DEFAULTS_SET,
      }),
    );
    await vi.waitFor(() => {
      expect(radioNames("MonitorB8")).toEqual(["Factory", "ALS training", "Alarm training"]);
    });
    expect(checkedName("MonitorB8")).toBe("ALS training");
  });

  it("MP-09 SX-44 D3-SET-004 D3-SET-051 offers the AED training profile in the group of a connected MonitorD3 and keeps ALS training checked", async () => {
    await openMore(ALL_DEFAULTS_SET, { devices: [{ ...FIRST, deviceId: "monitor-d3" }] });
    await openAdvanced();
    await vi.waitFor(() => {
      expect(radioNames("MonitorD3")).toEqual(["Factory", "ALS training", "AED training"]);
    });
    expect(checkedName("MonitorD3")).toBe("ALS training");
    expect(checkedName("Monitor setup profile")).toBe("ALS training");
  });
});
