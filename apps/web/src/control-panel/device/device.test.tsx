import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { DeviceConditionsEnvelopeSchema } from "@openresus/protocol";
import type { MonitorConditionsView } from "@openresus/protocol";

import { TranslatorContext } from "../../i18n/translator-context.js";
import { TEST_DEVICE_INSTANCE_ID, TEST_SESSION_ID } from "../../session/fixtures.test-support.js";
import { threeSlotMonitorDefinition } from "../preparation/fake-registry.test-support.js";
import { controlTokenKey } from "../shell/token-store.js";
import { conditionsOfInstance } from "./conditions-of.js";
import {
  DEVICE,
  SECOND_DEVICE,
  SECOND_INSTANCE_ID,
  TOKEN,
  changeStackedShocks,
  openDevices,
  runState,
  visit,
} from "./device.test-support.js";
import { PowerSection } from "./PowerSection.js";

import type { AutoConnectSocket } from "../../device-host/services.test-support.js";

const TIMEOUT = { timeout: 5_000 } as const;

function commandPayloads(socket: AutoConnectSocket): unknown[] {
  return socket.sentOf("instructor:command").map((message) => message.payload);
}

beforeEach(() => {
  visit("/");
  window.sessionStorage.setItem(controlTokenKey(TEST_SESSION_ID), TOKEN);
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

describe("panel Monitor", { timeout: 20_000 }, () => {
  it("MP-12 says that no monitor is connected while no device has joined, with no placeholder card of a model", async () => {
    await openDevices(runState({ devices: [] }));
    expect(
      await screen.findByText("No monitor is connected yet.", undefined, TIMEOUT),
    ).toBeTruthy();
    expect(screen.queryByRole("group", { name: /waiting to connect/u })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Show the QR for/u })).toBeNull();
    expect(screen.getByRole("button", { name: "+ Add a monitor" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /\+ Add device/u })).toBeNull();
    // No cards of a model and no profile card: they belong to a monitor that has joined.
    expect(screen.queryByRole("button", { name: "Edit…" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Power" })).toBeNull();
  });

  it("MP-12 hides the empty state as soon as a monitor has joined", async () => {
    const socket = await openDevices(runState({ devices: [] }));
    await screen.findByText("No monitor is connected yet.", undefined, TIMEOUT);

    socket.receive("session:state", runState());

    expect(await screen.findByRole("group", { name: /^MonitorL15/u }, TIMEOUT)).toBeTruthy();
    expect(screen.queryByText("No monitor is connected yet.")).toBeNull();
  });

  it("DV-02 PV-04 shows the mode, the energy and the connection of a device in its row", async () => {
    const socket = await openDevices();
    const row = await screen.findByRole("group", { name: /^MonitorL15/u }, TIMEOUT);
    socket.receive("device:status", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      status: {
        powered: true,
        setupProfileId: "factory",
        mode: "aed",
        selectedEnergyJ: 200,
        shockCount: 1,
      },
    });
    expect(await within(row).findByText("AED")).toBeTruthy();
    expect(within(row).getByText("200 J")).toBeTruthy();
    expect(within(row).getByText("Connected · on")).toBeTruthy();
    socket.receive(
      "session:state",
      runState({
        devices: [{ ...DEVICE, connected: false }],
      }),
    );
    // A changed device is drawn again, so the row is looked up again.
    expect(
      await within(await screen.findByRole("group", { name: /^MonitorL15/u })).findByText(
        "Disconnected",
      ),
    ).toBeTruthy();
  });

  it("removes Add device from the panel Monitor", async () => {
    await openDevices();
    expect(screen.queryByRole("button", { name: /\+ Add device/u })).toBeNull();
    expect(await screen.findByRole("heading", { name: "Monitors in this training" })).toBeTruthy();
  });

  it("MP-12 sends setDeviceSetupProfile for the controlled instance, and shows no profile card without one", async () => {
    await openDevices(runState({ devices: [] }));
    await screen.findByText("No monitor is connected yet.", undefined, { timeout: 5_000 });
    expect(screen.queryByRole("combobox", { name: "Setup profile" })).toBeNull();
    cleanup();
    window.sessionStorage.setItem(controlTokenKey(TEST_SESSION_ID), TOKEN);
    const joined = await openDevices(
      runState({
        devices: [{ ...DEVICE, setupProfileId: "als-training" }],
      }),
    );
    const joinedProfile = await screen.findByRole(
      "combobox",
      { name: "Setup profile" },
      { timeout: 5_000 },
    );
    await vi.waitFor(() => {
      expect(joinedProfile.querySelector('option[value="factory"]')).not.toBeNull();
    });
    if (!(joinedProfile instanceof HTMLSelectElement)) {
      throw new Error("expected a select");
    }
    joinedProfile.value = "factory";
    fireEvent.change(joinedProfile);
    await vi.waitFor(() => {
      expect(commandPayloads(joined)).toContainEqual({
        type: "setDeviceSetupProfile",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        profileId: "factory",
      });
    });
  });

  it("DV-04 PV-09 sets battery and mains from conditions, with the power rows always shown", async () => {
    const socket = await openDevices();
    expect(await screen.findByRole("region", { name: "Power" }, TIMEOUT)).toBeTruthy();
    socket.receive("device:conditions", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      conditions: { therapyCable: true, well1: 100, well2: "absent", auxPower: true },
    });
    const battery1 = await screen.findByLabelText("Battery 1");
    fireEvent.change(battery1, { target: { value: "5" } });
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setBattery",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        well: 1,
        levelPercent: 5,
      });
    });
    fireEvent.click(await screen.findByRole("switch", { name: "Mains" }));
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setAuxPower",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        on: false,
      });
    });
  });

  it("MX-45 leaves the artefacts to the desk: the panel Monitor has no motion or noise switch and no Lead off shortcut", async () => {
    await openDevices();
    await screen.findByRole("region", { name: "Power" }, TIMEOUT);
    expect(screen.queryByRole("switch", { name: "Patient motion" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "Electrical noise" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Lead off/u })).toBeNull();
  });

  it("has no next-analysis section, whatever the server says", async () => {
    const socket = await openDevices();
    await screen.findByRole("region", { name: "Power" }, TIMEOUT);
    socket.receive("session:state", runState({ nextAnalysisOverride: "shock" }));

    expect(screen.queryByText("Next analysis (AED)")).toBeNull();
    expect(screen.queryByRole("radio", { name: "By rhythm" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Force shock" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Force no shock" })).toBeNull();
  });

  /** The heading of the frame while the settings editor is open (MX-94). */
  const SETTINGS_TITLE = /^Settings of monitor /u;

  it("ST-01 MX-94 opens the settings editor for the joined instance in the frame and 'Back to the run' returns to the screen", async () => {
    await openDevices();
    fireEvent.click(await screen.findByRole("button", { name: "Edit…" }, { timeout: 5_000 }));
    expect(
      await screen.findByRole("heading", { level: 2, name: SETTINGS_TITLE }, { timeout: 5_000 }),
    ).toBeTruthy();
    expect(await screen.findByRole("heading", { level: 3, name: /Start mode/u })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Monitor" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Monitors in this training" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "← Back to the run" }));
    expect(await screen.findByRole("region", { name: "Patient" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2, name: SETTINGS_TITLE })).toBeNull();
  });

  async function openEditorWithChange(): Promise<void> {
    fireEvent.click(await screen.findByRole("button", { name: "Edit…" }, { timeout: 5_000 }));
    await screen.findByRole("heading", { level: 3, name: /Start mode/u }, { timeout: 5_000 });
    await changeStackedShocks();
    expect(screen.getByText(/^1 change ·/u)).toBeTruthy();
  }

  it("ST-05 MX-94 asks before 'Back to the run' leaves unsaved settings and keeps the draft on Keep editing", async () => {
    await openDevices();
    await openEditorWithChange();
    fireEvent.click(screen.getByRole("button", { name: "← Back to the run" }));
    const dialog = await screen.findByRole("dialog", { name: "Discard changes?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("heading", { level: 2, name: SETTINGS_TITLE })).toBeTruthy();
    expect(screen.getByText(/^1 change ·/u)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "← Back to the run" }));
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: "Discard changes?" })).getByRole("button", {
        name: "Discard",
      }),
    );
    expect(await screen.findByRole("region", { name: "Patient" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2, name: SETTINGS_TITLE })).toBeNull();
  });

  it("ST-05 MX-94 asks before the debriefing replaces unsaved settings in the frame", async () => {
    await openDevices();
    await openEditorWithChange();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Debriefing" }));
    const dialog = await screen.findByRole("dialog", { name: "Discard changes?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard" }));
    expect(await screen.findByRole("region", { name: "Debriefing" }, TIMEOUT)).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2, name: SETTINGS_TITLE })).toBeNull();
  });

  it("ST-05 MX-94 leaves the editor without asking when it has no changes", async () => {
    await openDevices();
    fireEvent.click(await screen.findByRole("button", { name: "Edit…" }, { timeout: 5_000 }));
    await screen.findByRole("heading", { level: 3, name: /Start mode/u }, { timeout: 5_000 });
    fireEvent.click(screen.getByRole("button", { name: "← Back to the run" }));
    expect(await screen.findByRole("region", { name: "Patient" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Discard changes?" })).toBeNull();
  });

  it("ST-05 MX-94 keeps the editor and its draft while the panel 'Monitor' is opened over the frame", async () => {
    await openDevices();
    await openEditorWithChange();
    fireEvent.click(screen.getByRole("button", { name: /^Monitor: / }));
    expect(await screen.findByRole("dialog", { name: "Monitor" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Discard changes?" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("heading", { level: 2, name: SETTINGS_TITLE })).toBeTruthy();
    expect(screen.getByText(/^1 change ·/u)).toBeTruthy();
  });

  it("ST-05 MX-94 does not ask when 'Edit…' of the panel names the editor that is already shown, and keeps its draft", async () => {
    await openDevices();
    await openEditorWithChange();
    fireEvent.click(screen.getByRole("button", { name: /^Monitor: / }));
    const panel = await screen.findByRole("dialog", { name: "Monitor" });
    fireEvent.click(await within(panel).findByRole("button", { name: "Edit…" }, TIMEOUT));
    expect(screen.queryByRole("dialog", { name: "Discard changes?" })).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Monitor" })).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: SETTINGS_TITLE })).toBeTruthy();
    expect(screen.getByText(/^1 change ·/u)).toBeTruthy();
  });

  it("ST-05 MX-94 does not bring a discarded draft back when the editor is opened again", async () => {
    await openDevices();
    await openEditorWithChange();
    fireEvent.click(screen.getByRole("button", { name: "← Back to the run" }));
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: "Discard changes?" })).getByRole("button", {
        name: "Discard",
      }),
    );
    await screen.findByRole("region", { name: "Patient" });
    fireEvent.click(screen.getByRole("button", { name: /^Monitor: / }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit…" }, TIMEOUT));
    await screen.findByRole("heading", { level: 3, name: /Start mode/u }, TIMEOUT);
    expect(screen.queryByText(/^1 change ·/u)).toBeNull();
  });

  async function openTwoMonitors(): Promise<AutoConnectSocket> {
    const socket = await openDevices(
      runState({
        devices: [
          { ...DEVICE, label: "Monitor A" },
          { ...SECOND_DEVICE, label: "Monitor B" },
        ],
      }),
      1600,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Edit…" }, { timeout: 5_000 }));
    await screen.findByRole("heading", { level: 3, name: /Start mode/u }, { timeout: 5_000 });
    expect(
      screen.getByRole("heading", { level: 2, name: "Settings of monitor Monitor A" }),
    ).toBeTruthy();
    return socket;
  }

  it("ST-06 MX-94 closes the editor when the edited device leaves and another one remains, and shows the screen", async () => {
    const socket = await openTwoMonitors();
    socket.receive(
      "session:state",
      runState({ devices: [{ ...SECOND_DEVICE, label: "Monitor B" }] }),
    );
    expect(await screen.findByRole("region", { name: "Patient" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2, name: SETTINGS_TITLE })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Save and apply to/u })).toBeNull();
  });

  it("CR-19 PV-03 PV-09 MX-69 puts the list first, then the power card and the profile card, and nothing of the sensors", async () => {
    await openDevices();
    const power = await screen.findByRole("region", { name: "Power" }, TIMEOUT);
    expect(power.getAttribute("data-variant")).toBe("flat");
    const list = screen.getByRole("region", { name: "Monitors in this training" });
    const profile = screen.getByRole("region", { name: "Setup profile" });
    const follows = (first: Element, second: Element): boolean =>
      (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(follows(list, power)).toBe(true);
    expect(follows(power, profile)).toBe(true);
    expect(screen.queryByRole("region", { name: "Attached to the patient" })).toBeNull();
    expect(screen.queryByRole("region", { name: "NIBP" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Open device" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Connection QR" })).toBeNull();
    expect(screen.queryByRole("radiogroup", { name: "Monitor" })).toBeNull();
  });

  it("MX-69 removes the sensor switches, the pads, the ECG leads, the therapy cable and the NIBP group from the panel 'Monitor'", async () => {
    await openDevices();
    await screen.findByRole("region", { name: "Power" }, TIMEOUT);
    const panel = within(screen.getByRole("dialog", { name: "Monitor" }));
    expect(
      panel.queryByRole("switch", {
        name: /^(Pads|SpO₂ probe|Cuff|Capnography|Temperature probe|ECG leads)$/u,
      }),
    ).toBeNull();
    expect(panel.queryByRole("button", { name: /^ECG leads/u })).toBeNull();
    expect(panel.queryByRole("radiogroup", { name: "Therapy cable" })).toBeNull();
    expect(panel.queryByLabelText("Next measurement fails")).toBeNull();
    expect(panel.queryByRole("button", { name: "Fail now" })).toBeNull();
    expect(panel.queryByText("Attached to the patient")).toBeNull();
  });

  it("ST-01 MX-94 closes the editor when the device leaves the session, and does not open it again when it joins again", async () => {
    const socket = await openDevices();
    fireEvent.click(await screen.findByRole("button", { name: "Edit…" }, { timeout: 5_000 }));
    expect(
      await screen.findByRole("heading", { level: 2, name: SETTINGS_TITLE }, { timeout: 5_000 }),
    ).toBeTruthy();
    socket.receive("session:state", runState({ devices: [] }));
    expect(await screen.findByRole("region", { name: "Patient" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2, name: SETTINGS_TITLE })).toBeNull();
    socket.receive("session:state", runState());
    expect(await screen.findByRole("region", { name: "Patient" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2, name: SETTINGS_TITLE })).toBeNull();
  });

  it("ST-07 shows Custom profile (deleted) in the profile row for a profile the list no longer has", async () => {
    await openDevices(
      runState({ devices: [{ ...DEVICE, setupProfileId: "custom-9a8b7c6d-gone" }] }),
    );
    const profile = await screen.findByRole(
      "combobox",
      { name: "Setup profile" },
      { timeout: 5_000 },
    );
    await vi.waitFor(() => {
      expect(
        profile instanceof HTMLSelectElement ? profile.selectedOptions[0]?.textContent : "",
      ).toBe("Custom profile (deleted)");
    });
  });

  it("ST-07 PV-04 names a deleted profile in the row of the device", async () => {
    await openDevices(
      runState({ devices: [{ ...DEVICE, setupProfileId: "custom-9a8b7c6d-gone" }] }),
    );
    const row = await screen.findByRole("group", { name: /^MonitorL15/u }, TIMEOUT);
    await vi.waitFor(() => {
      expect(within(row).getByText("Custom profile (deleted)")).toBeTruthy();
    });
  });
});

describe("power column of the conditions view", () => {
  const SLOT_LABELS = threeSlotMonitorDefinition().batterySlotLabelKeys;
  const THREE_SLOTS: MonitorConditionsView = {
    batteries: [
      { slot: "unit", level: 100 },
      { slot: "patientBox" },
      { slot: "therapy", level: "absent" },
    ],
    mains: true,
  };

  function power(conditions: MonitorConditionsView, onBattery = vi.fn()): typeof onBattery {
    render(() => (
      <TranslatorContext.Provider value={createTranslator({ locale: "en", catalogues })}>
        <PowerSection
          conditions={conditions}
          reported={{ batteries: [] }}
          slotLabelKeys={SLOT_LABELS}
          disabled={false}
          busy={false}
          levelHints
          onBattery={onBattery}
          onMains={vi.fn()}
        />
      </TranslatorContext.Provider>
    ));
    return onBattery;
  }

  it("shows one battery select per slot of a three-slot model, in slot order", () => {
    power(THREE_SLOTS);
    const selects = screen.getAllByRole("combobox");
    expect(selects.map((select) => select.id)).toEqual([
      "device-battery-1",
      "device-battery-2",
      "device-battery-3",
    ]);
    expect(selects.map((select) => select instanceof HTMLSelectElement && select.value)).toEqual([
      "100",
      "",
      "absent",
    ]);
  });

  it("labels each select from the definition and falls back to the slot key", () => {
    power({ batteries: [...THREE_SLOTS.batteries, { slot: "spare" }] });
    expect(screen.getByLabelText("Battery 1")).toBeTruthy();
    expect(screen.getByLabelText("Battery 2")).toBeTruthy();
    expect(screen.getByLabelText("Therapy module")).toBeTruthy();
    expect(screen.getByLabelText("spare")).toBeTruthy();
  });

  it("sends the well that the position of the slot names", () => {
    const onBattery = power(THREE_SLOTS);
    fireEvent.change(screen.getByLabelText("Battery 2"), { target: { value: "50" } });
    expect(onBattery).toHaveBeenCalledExactlyOnceWith(2, 50);
  });

  it("shows the mains switch from the view", () => {
    power(THREE_SLOTS);
    expect(screen.getByRole("switch", { name: "Mains" }).getAttribute("aria-checked")).toBe("true");
    cleanup();
    power({ batteries: [] });
    expect(screen.getByRole("switch", { name: "Mains" }).getAttribute("aria-checked")).toBe(
      "false",
    );
    expect(screen.queryAllByRole("combobox")).toEqual([]);
  });

  it("reads the conditions of an instance as a view with every slot of its model", () => {
    const envelope = DeviceConditionsEnvelopeSchema.parse({
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      conditions: { well2: 20, auxPower: true, therapyCable: false },
    });
    expect(conditionsOfInstance([envelope], TEST_DEVICE_INSTANCE_ID)).toEqual({
      batteries: [{ slot: "well1" }, { slot: "well2", level: 20 }],
      mains: true,
      therapyCable: false,
    });
    expect(conditionsOfInstance([envelope], SECOND_INSTANCE_ID)).toBeUndefined();
  });
});
