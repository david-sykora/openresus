import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { untrack } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import {
  DeviceConditionsEnvelopeSchema,
  DeviceStatusEnvelopeSchema,
  PatientSnapshotSchema,
} from "@openresus/protocol";
import type { DeviceConditionsEnvelope, DeviceStatusEnvelope } from "@openresus/protocol";

import {
  TEST_DEVICE_INSTANCE_ID,
  TEST_SESSION_CODE,
  testSnapshot,
} from "../../session/fixtures.test-support.js";
import { deviceWire, renderOnClient } from "../patient/pacing/pacing.test-support.js";
import { PatientTab } from "../patient/PatientTab.js";
import { useControlledDevice } from "./controlled-device.js";
import { DeviceView } from "./DeviceView.js";
import { useDeviceState } from "./shared-device-tab-state.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { RenderedOnClient } from "../patient/pacing/pacing.test-support.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

const OTHER_INSTANCE = "423e4567-e89b-82d3-a456-426614174003";

/** A device of `session:state` of the second model. */
function c3Device(
  deviceInstanceId: string = TEST_DEVICE_INSTANCE_ID,
  connected = true,
): Readonly<Record<string, unknown>> {
  return { ...deviceWire(deviceInstanceId, connected), deviceId: "monitor-c3" };
}

interface C3StatusOptions {
  readonly mode?: string;
  readonly sync?: string;
  readonly pacer?: Readonly<Record<string, unknown>>;
  readonly intervalMin?: number | null;
}

/** A MonitorC3 status as `device:status` carries it. */
function c3Status(options: C3StatusOptions = {}): DeviceStatusEnvelope {
  return DeviceStatusEnvelopeSchema.parse({
    deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
    deviceId: "monitor-c3",
    status: {
      powered: true,
      setupProfileId: "factory",
      batteries: { slot1: 100, slot2: 84, slot3: "absent" },
      mains: false,
      mode: options.mode ?? "manual",
      selectedEnergyJ: 100,
      shockCount: 2,
      sync: options.sync ?? "async",
      pacer: options.pacer ?? {
        on: false,
        rateBpm: 70,
        currentMa: 0,
        mode: "fix",
        overdrive: false,
        paused: false,
      },
      nibp: { measuring: false, intervalMin: options.intervalMin ?? null },
    },
  });
}

function c3Conditions(): DeviceConditionsEnvelope {
  return DeviceConditionsEnvelopeSchema.parse({
    deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
    deviceId: "monitor-c3",
    conditions: { slot1: 100, slot2: 50, slot3: "absent", mains: true },
  });
}

/** The monitors of the panel "Monitor" without the dialog around them, on a state of their own. */
interface MonitorsHostProps {
  readonly client: InstructorSessionClient;
  readonly enabled: boolean;
}

const MonitorsHost: Component<MonitorsHostProps> = (props) => {
  const state = useDeviceState(
    untrack(() => props.client),
    useControlledDevice(),
  );
  return (
    <DeviceView
      client={props.client}
      state={state}
      enabled={props.enabled}
      onOpenEditor={state.openEditor}
    />
  );
};

function renderTab(options: Parameters<typeof renderOnClient>[1] = {}): RenderedOnClient {
  return renderOnClient(
    (fake, enabled) => <MonitorsHost client={fake.client} enabled={enabled()} />,
    { snapshot: testSnapshot(1), ...options },
  );
}

/** The run screen, whose desk holds the sliders icons of the ECG and the NIBP (MX-64, MX-65). */
function renderDesk(options: Parameters<typeof renderOnClient>[1] = {}): RenderedOnClient {
  return renderOnClient(
    (fake, enabled) => (
      <PatientTab client={fake.client} rhythms={[]} presets={[]} enabled={enabled()} />
    ),
    { snapshot: testSnapshot(1), ...options },
  );
}

/** The row of a device of the list, found by the start of its name. */
function rowOf(name: RegExp): HTMLElement {
  return screen.getByRole("group", { name });
}

describe("the panel Monitor with MonitorC3", () => {
  it("MP-12 PV-05 shows the empty state, no placeholder slot of a model and no model cards in the view", () => {
    renderTab({ devices: [] });
    expect(screen.getByText("No monitor is connected yet.")).toBeTruthy();
    expect(screen.queryByRole("radiogroup", { name: "Monitor" })).toBeNull();
    expect(screen.queryByRole("group", { name: /waiting to connect/u })).toBeNull();
  });

  it("PV-06 MP-12 shows every monitor model in the add-monitor sheet, preselects the first one and sends no model command", () => {
    const { fake } = renderTab({ devices: [] });
    fireEvent.click(screen.getByRole("button", { name: "+ Add a monitor" }));
    const sheet = screen.getByRole("dialog", { name: "Add a monitor" });
    const cards = within(sheet).getAllByRole("radio");
    expect(cards.map((card) => card.getAttribute("aria-checked"))).toEqual([
      "true",
      "false",
      "false",
      "false",
      "false",
    ]);
    expect(within(sheet).getByRole("radio", { name: /MonitorB8/u })).toBeTruthy();
    expect(within(sheet).getByRole("radio", { name: /MonitorD3/u })).toBeTruthy();
    expect(within(sheet).getByRole("radio", { name: /MonitorG1/u })).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("radio", { name: /MonitorC3/u }));
    expect(
      within(sheet)
        .getByRole("radio", { name: /MonitorC3/u })
        .getAttribute("aria-checked"),
    ).toBe("true");
    expect(fake.commands.map((command) => command.type)).not.toContain("setMonitorModel");
  });

  it("PV-06 points the link of the sheet at the model it shows", () => {
    renderTab({ devices: [] });
    fireEvent.click(screen.getByRole("button", { name: "+ Add a monitor" }));
    const sheet = screen.getByRole("dialog", { name: "Add a monitor" });
    const c3 = `${window.location.origin}/d/${TEST_SESSION_CODE}/monitor-c3`;
    const l15 = `${window.location.origin}/d/${TEST_SESSION_CODE}/monitor-l15`;
    expect(within(sheet).getByLabelText("Connection link").textContent).toBe(l15);
    fireEvent.click(within(sheet).getByRole("radio", { name: /MonitorC3/u }));
    expect(within(sheet).getByLabelText("Connection link").textContent).toBe(c3);
  });

  it("PV-05 controls the joined instance of the session model", () => {
    renderTab({ devices: [c3Device()], statuses: [c3Status()] });
    const row = rowOf(/^MonitorC3/u);
    expect(row.getAttribute("data-selected")).toBe("true");
    expect(within(row).getByText("Controlling")).toBeTruthy();
    expect(screen.queryByRole("group", { name: /waiting to connect/u })).toBeNull();
  });

  it("PV-05 lists a MonitorL15 and a MonitorC3 in join order and switches the sections with Control", () => {
    renderTab({
      devices: [deviceWire(TEST_DEVICE_INSTANCE_ID), c3Device(OTHER_INSTANCE, false)],
    });
    const l15 = rowOf(/^MonitorL15/u);
    const c3 = rowOf(/^MonitorC3/u);
    expect(l15.getAttribute("data-selected")).toBe("true");
    expect(c3.getAttribute("data-selected")).toBeNull();
    expect(within(c3).getByText("Disconnected")).toBeTruthy();
    fireEvent.click(within(c3).getByRole("button", { name: /^Control/u }));
    expect(c3.getAttribute("data-selected")).toBe("true");
    expect(l15.getAttribute("data-selected")).toBeNull();
    expect(within(l15).getByRole("button", { name: /^Control/u })).toBeTruthy();
  });

  it("PV-04 lists a disconnected leftover of another model too", () => {
    renderTab({
      devices: [deviceWire(TEST_DEVICE_INSTANCE_ID, false), c3Device(OTHER_INSTANCE)],
    });
    expect(within(rowOf(/^MonitorL15/u)).getByText("Disconnected")).toBeTruthy();
    expect(rowOf(/^MonitorC3/u).getAttribute("data-selected")).toBe("true");
  });

  it("CC-05 C3-PWR-064 shows three battery selects with the slot labels as plain percentages, and the mains tile", () => {
    const { fake } = renderTab({ devices: [c3Device()], statuses: [c3Status()] });
    fake.setConditions([c3Conditions()]);
    const labels = ["Display module", "Patient module", "Therapy module"];
    const selects = labels.map((label) => screen.getByLabelText(label));
    expect(selects.map((select) => select.id)).toEqual([
      "device-battery-1",
      "device-battery-2",
      "device-battery-3",
    ]);
    const options = within(selects[0] ?? document.body)
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual([
      "Not reported",
      "Absent",
      "100 %",
      "84 %",
      "50 %",
      "20 %",
      "5 %",
      "0 %",
    ]);
    expect(screen.getByRole("switch", { name: "Mains" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByLabelText("Battery 1")).toBeNull();
  });

  it("CC-05 C3-PWR-064 sends setBattery for the third slot and setAuxPower for the mains", async () => {
    const { fake } = renderTab({ devices: [c3Device()], statuses: [c3Status()] });
    fireEvent.change(screen.getByLabelText("Therapy module"), { target: { value: "20" } });
    await waitFor(() => {
      expect(fake.commands).toContainEqual({
        type: "setBattery",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        well: 3,
        levelPercent: 20,
      });
    });
    fireEvent.click(screen.getByRole("switch", { name: "Mains" }));
    await waitFor(() => {
      expect(fake.commands).toContainEqual({
        type: "setAuxPower",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        on: true,
      });
    });
  });

  it("CC-05 C3-PWR-064 keeps Battery 1, Battery 2 and the hint words for MonitorL15", () => {
    renderTab();
    expect(screen.getByLabelText("Battery 1")).toBeTruthy();
    expect(screen.getByLabelText("Battery 2")).toBeTruthy();
    expect(screen.queryByLabelText("Patient module")).toBeNull();
    const options = within(screen.getByLabelText("Battery 1"))
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toContain("20 % · low");
  });

  it("CC-06 shows the mode word, the energy, the Sync badge in the manual mode and the pacer with its mode", () => {
    const status = c3Status({
      sync: "autoSync",
      pacer: {
        on: true,
        rateBpm: 120,
        currentMa: 60,
        mode: "demand",
        overdrive: true,
        paused: false,
      },
    });
    renderTab({ devices: [c3Device()], statuses: [status] });
    const row = rowOf(/^MonitorC3/u);
    expect(within(row).getByText("Manual")).toBeTruthy();
    expect(within(row).getByText("100 J")).toBeTruthy();
    expect(within(row).getByText("Auto Sync")).toBeTruthy();
    expect(within(row).getByText("OVERDRIVE 120/60")).toBeTruthy();
  });

  it.each([
    ["monitoring", "Monitoring"],
    ["aed", "AED"],
    ["pacer", "Pacing"],
  ])("CC-06 shows the mode %s as %s and no Sync badge outside the manual mode", (mode, word) => {
    renderTab({ devices: [c3Device()], statuses: [c3Status({ mode, sync: "sync" })] });
    const row = rowOf(/^MonitorC3/u);
    expect(within(row).getByText(word)).toBeTruthy();
    expect(within(row).queryByText("Sync")).toBeNull();
  });

  it("CC-06 shows Sync in the manual mode and nothing while Sync is off", () => {
    const { fake } = renderTab({ devices: [c3Device()], statuses: [c3Status({ sync: "sync" })] });
    expect(screen.getByText("Sync")).toBeTruthy();
    fake.setStatuses([c3Status({ sync: "async" })]);
    expect(screen.queryByText("Sync")).toBeNull();
    expect(screen.queryByText("Auto Sync")).toBeNull();
  });

  it("CC-06 reads stopped in the warning tone while the pacer is stopped", () => {
    const pacer = {
      on: true,
      rateBpm: 70,
      currentMa: 50,
      mode: "demand",
      overdrive: false,
      paused: true,
      pauseKind: "stopped",
    };
    renderTab({ devices: [c3Device()], statuses: [c3Status({ pacer })], locale: "cs" });
    const badge = screen.getByText("DEMAND 70/50 · zastaveno");
    expect(badge.className).toContain("warn");
  });

  it.each([1, 2, 3, 5, 10, 15, 30, 60])(
    "CC-08 MX-65 shows the interval %i min of MonitorC3 in the NIBP dialog",
    (minutes) => {
      renderDesk({ devices: [c3Device()], statuses: [c3Status({ intervalMin: minutes })] });
      fireEvent.click(screen.getByRole("button", { name: "Advanced: NIBP" }));
      expect(screen.getByText(`Interval ${String(minutes)} min`)).toBeTruthy();
    },
  );

  it("CC-08 MX-65 shows no interval line while the interval is Off and arms a failure for MonitorC3", async () => {
    const { fake } = renderDesk({ devices: [c3Device()], statuses: [c3Status()] });
    fireEvent.click(screen.getByRole("button", { name: "Advanced: NIBP" }));
    expect(screen.queryByText(/^Interval /u)).toBeNull();
    fireEvent.change(screen.getByLabelText("Next measurement fails"), {
      target: { value: "motion" },
    });
    await waitFor(() => {
      expect(fake.commands).toContainEqual({
        type: "setNextNibpFailure",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        kind: "motion",
      });
    });
  });

  it("CC-09 MX-64 explains the electrodes with the lead table of MonitorC3", () => {
    const snapshot = PatientSnapshotSchema.parse({
      ...testSnapshot(1),
      attachments: { ...testSnapshot(1).attachments, ecgLeads: { set: "limb3", off: [] } },
    });
    renderDesk({ devices: [c3Device()], statuses: [c3Status()], snapshot });
    fireEvent.click(screen.getByRole("button", { name: "Advanced: HR" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.focus(within(dialog).getByRole("button", { name: /^RA/u }));
    expect(within(dialog).getByText(/I, II, aVR, aVL, aVF and -aVR/u)).toBeTruthy();
  });
});
