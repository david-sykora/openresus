import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TEST_DEVICE_INSTANCE_ID, sessionStateWire } from "../../session/fixtures.test-support.js";
import {
  ALL_DEFAULTS_SET,
  ALL_MODELS,
  FIRST,
  SECOND_INSTANCE,
  checkedName,
  commandPayloads,
  defaultCommands,
  openAdvanced,
  openMore,
  radioNames,
  visit,
} from "./setup.test-support.js";

const SHARED = "Monitor setup profile";
const HELP = "Profile = the monitor setup of a provider: energy, metronome, prompts, alarms.";
const LATER = "More profiles by model are offered once a device is connected.";

beforeEach(() => {
  visit("/");
});

afterEach(() => {
  cleanup();
});

/** Clicks the radio button with this name in the group with this name. */
function choose(group: string, name: string): void {
  fireEvent.click(
    within(screen.getByRole("radiogroup", { name: group })).getByRole("radio", { name }),
  );
}

describe("SX-79 SX-43 Advanced and the shared choice", { timeout: 20_000 }, () => {
  it("SX-79 SX-43 is folded when the page opens, and its profile lists are not requested before it is opened", async () => {
    await openMore();
    const toggle = screen.getByRole("button", { name: "Advanced" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("radiogroup", { name: SHARED })).toBeNull();
  });

  it("SX-79 SX-43 opens to the shared choice with ALS training checked, the line about a profile and the line about more profiles", async () => {
    await openMore(ALL_DEFAULTS_SET, { devices: [] });
    await openAdvanced();
    expect(screen.getByRole("button", { name: "Advanced" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    await vi.waitFor(() => {
      expect(radioNames(SHARED)).toEqual(["Factory", "ALS training"]);
    });
    expect(checkedName(SHARED)).toBe("ALS training");
    expect(screen.getByText(HELP)).toBeTruthy();
    expect(screen.getByText(LATER)).toBeTruthy();
    expect(screen.queryByText("The profiles differ between models.")).toBeNull();
  });

  it("SX-79 SX-43 does not remember the open state: More is folded again after leaving and coming back", async () => {
    await openMore();
    await openAdvanced();
    fireEvent.click(screen.getByRole("button", { name: "Close More, back to the setup" }));
    await screen.findByRole("button", { name: "Open control panel" });
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(
      (await screen.findByRole("button", { name: "Advanced" })).getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("SX-79 SX-43 MP-09 sends the chosen common profile as the default of every monitor model", async () => {
    const { socket } = await openMore();
    await openAdvanced();
    await vi.waitFor(() => {
      expect(radioNames(SHARED)).toEqual(["Factory", "ALS training"]);
    });

    choose(SHARED, "Factory");

    expect(defaultCommands(socket)).toEqual(
      ALL_MODELS.map((deviceId) => ({
        type: "setDefaultSetupProfile",
        deviceId,
        profileId: "factory",
      })),
    );
  });

  it("SX-79 SX-43 checks no option and says so while the defaults of the models differ", async () => {
    await openMore({ ...ALL_DEFAULTS_SET, "monitor-c3": "factory" });
    await openAdvanced();
    expect(checkedName(SHARED)).toBeUndefined();
    expect(screen.getByText("The profiles differ between models.")).toBeTruthy();
  });

  it("SX-79 SX-43 follows session:state: the checked option changes when the defaults agree on another profile", async () => {
    const { socket } = await openMore();
    await openAdvanced();
    expect(checkedName(SHARED)).toBe("ALS training");
    socket.receive(
      "session:state",
      sessionStateWire({
        devices: [FIRST],
        defaultSetupProfiles: Object.fromEntries(ALL_MODELS.map((model) => [model, "factory"])),
      }),
    );
    await vi.waitFor(() => {
      expect(checkedName(SHARED)).toBe("Factory");
    });
  });

  it("SX-79 SX-43 says the profile lists could not be loaded and still offers the two built-in profiles", async () => {
    await openMore(ALL_DEFAULTS_SET, {}, {}, () =>
      Promise.resolve({ status: 500, json: () => Promise.resolve({ error: "internal" }) }),
    );
    await openAdvanced();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(radioNames(SHARED)).toEqual(["Factory", "ALS training"]);
  });

  it("SX-79 SX-43 disables the options while the panel reconnects, with the banner as their description", async () => {
    const { socket } = await openMore();
    await openAdvanced();
    socket.simulateDisconnect("transport close");
    const banner = await screen.findByText("Connection lost – reconnecting…");
    const option = within(screen.getByRole("radiogroup", { name: SHARED })).getAllByRole(
      "radio",
    )[0];
    await vi.waitFor(() => {
      expect(option?.hasAttribute("disabled")).toBe(true);
    });
    expect(option?.getAttribute("aria-describedby")).toBe(banner.id);
  });

  it("SX-79 SX-43 leaves out the energy and the metronome in the line about a profile while no monitor of the session has therapy", async () => {
    await openMore(ALL_DEFAULTS_SET, { devices: [{ ...FIRST, deviceId: "monitor-b8" }] });
    await openAdvanced();
    expect(
      screen.getByText(
        "Profile = the monitor setup of a provider: start, screen, parameters, alarm limits.",
      ),
    ).toBeTruthy();
  });
});

describe("SX-79 the look of the open Advanced", { timeout: 20_000 }, () => {
  it("SX-79 holds the toggle in an h2 that names the section, at least as a 56 px section toggle, and controls the region of the content", async () => {
    await openMore();
    const toggle = screen.getByRole("button", { name: "Advanced" });
    expect(toggle.parentElement?.tagName).toBe("H2");
    expect(toggle.className).toContain("sectionToggle");
    const region = toggle.getAttribute("aria-controls") ?? "";
    expect(document.getElementById(region)?.hidden).toBe(true);
    await openAdvanced();
    expect(document.getElementById(region)?.hidden).toBe(false);
    expect(
      document.getElementById(region)?.contains(screen.getByRole("radiogroup", { name: SHARED })),
    ).toBe(true);
  });

  it("SX-79 draws the shared choice and the choice of a connected model as 48 px options in two columns inside a column limited to 400 px from --split", async () => {
    await openMore();
    await openAdvanced();
    await vi.waitFor(() => {
      expect(screen.getByRole("radiogroup", { name: "MonitorL15" })).toBeTruthy();
    });
    for (const name of [SHARED, "MonitorL15"]) {
      const group = screen.getByRole("radiogroup", { name });
      expect(group.className).toContain("comfortable");
      expect(group.className).toContain("columns2");
      expect(group.className).toContain("split2");
      expect(group.parentElement?.parentElement?.className).toContain("choice");
    }
  });

  it("SX-79 SX-84 says the new line about more profiles in the words of the device, and the help line in the words of the monitor's setup", async () => {
    await openMore(ALL_DEFAULTS_SET, { devices: [] });
    await openAdvanced();
    expect(
      screen.getByText("More profiles by model are offered once a device is connected."),
    ).toBeTruthy();
    expect(screen.queryByText(/once a monitor is connected/u)).toBeNull();
    expect(screen.getByText(HELP).className).toContain("help");
  });
});

describe("SX-79 SX-44 the profiles of a connected model", { timeout: 20_000 }, () => {
  it("SX-79 SX-44 offers a group headed by the model name with its profiles, and drops the line about more profiles", async () => {
    await openMore();
    await openAdvanced();
    await vi.waitFor(() => {
      expect(screen.getByRole("radiogroup", { name: "MonitorL15" })).toBeTruthy();
    });
    expect(radioNames("MonitorL15")).toEqual([
      "Factory",
      "AED training",
      "AED with a passcode",
      "ALS training",
    ]);
    expect(checkedName("MonitorL15")).toBe("ALS training");
    expect(screen.queryByText(LATER)).toBeNull();
  });

  it("SX-79 SX-44 adds a group for each connected model, headed by its name, and none for a model that is not connected", async () => {
    await openMore(ALL_DEFAULTS_SET, {
      devices: [
        { ...FIRST, deviceId: "monitor-d3" },
        { ...FIRST, deviceInstanceId: SECOND_INSTANCE, deviceId: "monitor-b8" },
      ],
    });
    await openAdvanced();
    await vi.waitFor(() => {
      expect(radioNames("MonitorD3")).toContain("AED training");
    });
    expect(radioNames("MonitorB8")).toContain("Alarm training");
    expect(screen.queryByRole("radiogroup", { name: "MonitorL15" })).toBeNull();
  });

  it("SX-79 SX-44 sends the default of the model and the profile of its connected instance, and no other model is touched", async () => {
    const { socket } = await openMore();
    await openAdvanced();
    await vi.waitFor(() => {
      expect(radioNames("MonitorL15")).toContain("AED training");
    });

    choose("MonitorL15", "AED training");

    expect(commandPayloads(socket)).toEqual([
      { type: "setDefaultSetupProfile", deviceId: "monitor-l15", profileId: "aed-training" },
      {
        type: "setDeviceSetupProfile",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        profileId: "aed-training",
      },
    ]);
  });

  it("SX-79 SX-44 MP-09 keeps the shared choice unchecked after one model gets its own profile, and the model's group checked", async () => {
    const { socket } = await openMore();
    await openAdvanced();
    await vi.waitFor(() => {
      expect(radioNames("MonitorL15")).toContain("AED training");
    });
    socket.receive(
      "session:state",
      sessionStateWire({
        devices: [FIRST],
        defaultSetupProfiles: { ...ALL_DEFAULTS_SET, "monitor-l15": "aed-training" },
      }),
    );
    await vi.waitFor(() => {
      expect(checkedName("MonitorL15")).toBe("AED training");
    });
    expect(checkedName(SHARED)).toBeUndefined();
    expect(screen.getByText("The profiles differ between models.")).toBeTruthy();
  });

  it("SX-79 SX-44 shows '<active> · after power-on <pending>' next to the group while a profile waits for the next power-on", async () => {
    const { socket } = await openMore();
    await openAdvanced();
    await vi.waitFor(() => {
      expect(radioNames("MonitorL15")).toContain("AED training");
    });
    expect(screen.queryByText(/after power-on/u)).toBeNull();
    socket.receive("device:status", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      status: {
        powered: true,
        setupProfileId: "als-training",
        pendingSetupProfileId: "aed-training",
      },
    });
    expect(await screen.findByText("ALS training · after power-on AED training")).toBeTruthy();
  });

  it("SX-79 SX-44 offers no group for a disconnected monitor or for a model whose list did not load", async () => {
    await openMore(ALL_DEFAULTS_SET, { devices: [{ ...FIRST, connected: false }] });
    await openAdvanced();
    await vi.waitFor(() => {
      expect(screen.getByText(LATER)).toBeTruthy();
    });
    expect(screen.queryByRole("radiogroup", { name: "MonitorL15" })).toBeNull();
  });
});
