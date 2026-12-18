import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TEST_SESSION_CODE, TEST_SESSION_ID } from "../../session/fixtures.test-support.js";
import { controlTokenKey } from "../shell/token-store.js";
import {
  DEVICE,
  SECOND_INSTANCE_ID,
  TOKEN,
  openDevices,
  runState,
  visit,
} from "./device.test-support.js";
import { PENDING_DEVICES_STORAGE_KEY } from "./pending-devices.js";

import type { AutoConnectSocket } from "../../device-host/services.test-support.js";
import type { KeyValueStore } from "../../services/app-services.js";

const TIMEOUT = { timeout: 5_000 } as const;

const C3: Record<string, unknown> = {
  ...DEVICE,
  deviceInstanceId: SECOND_INSTANCE_ID,
  deviceId: "monitor-c3",
};

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (key): string | null => data.get(key) ?? null,
    setItem: (key, value): void => {
      data.set(key, value);
    },
    removeItem: (key): void => {
      data.delete(key);
    },
  };
}

function commandPayloads(socket: AutoConnectSocket): unknown[] {
  return socket.sentOf("instructor:command").map((message) => message.payload);
}

async function openSheet(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole("button", { name: "+ Add a monitor" }, TIMEOUT));
  return screen.findByRole("dialog", { name: "Add a monitor" });
}

beforeEach(() => {
  visit("/");
  window.sessionStorage.setItem(controlTokenKey(TEST_SESSION_ID), TOKEN);
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

describe("PV-06 the add-monitor sheet", { timeout: 20_000 }, () => {
  it("PV-06 opens a sheet with the lead and three numbered sections: Model, Setup profile, Connection", async () => {
    await openDevices();
    const sheet = await openSheet();
    expect(
      within(sheet).getByText(
        "Another monitor for this training. It follows the same patient as the others.",
      ),
    ).toBeTruthy();
    const sections = within(sheet).getAllByRole("group");
    expect(sections.map((section) => section.getAttribute("aria-labelledby") !== null)).toEqual([
      true,
      true,
      true,
    ]);
    const heads = within(sheet)
      .getAllByRole("heading", { level: 3 })
      .map((head) => head.textContent);
    expect(heads).toEqual(["Model", "Setup profile", "Connection"]);
    expect(within(sheet).getByText("may differ from the monitor at the bed")).toBeTruthy();
    expect(within(sheet).getByText("how a given provider sets the monitor up")).toBeTruthy();
    expect(within(sheet).getByText("open the link on the tablet at the bed")).toBeTruthy();
    expect(
      within(sheet).getByText(
        "The monitor appears in the list as soon as it connects; until then the list shows it as “waiting to connect”.",
      ),
    ).toBeTruthy();
  });

  it("PV-06 FD-10 offers the model cards as a radio group, preselects the monitor model and moves with the arrow keys", async () => {
    await openDevices();
    const sheet = await openSheet();
    const group = within(sheet).getByRole("radiogroup", { name: "Model" });
    const [l15, c3] = within(group).getAllByRole("radio");
    expect(l15?.getAttribute("aria-checked")).toBe("true");
    expect(c3?.getAttribute("aria-checked")).toBe("false");
    expect(l15?.getAttribute("tabindex")).toBe("0");
    expect(c3?.getAttribute("tabindex")).toBe("-1");
    l15?.focus();
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(document.activeElement).toBe(c3);
    fireEvent.click(c3 ?? group);
    expect(c3?.getAttribute("aria-checked")).toBe("true");
    expect(l15?.getAttribute("aria-checked")).toBe("false");
  });

  it("PV-06 offers MonitorD3 as the fourth model and MonitorG1 as the fifth, selects MonitorD3 on a click and points the link at it", async () => {
    const socket = await openDevices();
    const sheet = await openSheet();
    const group = within(sheet).getByRole("radiogroup", { name: "Model" });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((card) => card.textContent),
    ).toEqual([
      "MonitorL15monitor / defibrillator",
      "MonitorC3monitor / defibrillator",
      "MonitorB8patient monitor",
      "MonitorD3monitor / defibrillator",
      "MonitorG1monitor / defibrillator",
    ]);
    const d3 = within(group).getByRole("radio", { name: /MonitorD3/u });
    fireEvent.click(d3);
    expect(d3.getAttribute("aria-checked")).toBe("true");
    expect(within(sheet).getByLabelText("Connection link").textContent).toBe(
      `${window.location.origin}/d/${TEST_SESSION_CODE}/monitor-d3`,
    );
    expect(
      commandPayloads(socket).some((command) =>
        JSON.stringify(command).includes("setMonitorModel"),
      ),
    ).toBe(false);
  });

  it("G1-PLT-061 PV-06 offers MonitorG1 as the fifth card and a click opens /d/<code>/monitor-g1 as the connection link", async () => {
    await openDevices();
    const sheet = await openSheet();
    const group = within(sheet).getByRole("radiogroup", { name: "Model" });
    const cards = within(group).getAllByRole("radio");
    expect(cards).toHaveLength(5);
    const g1 = within(group).getByRole("radio", { name: /MonitorG1/u });
    expect(cards.at(-1)).toBe(g1);
    fireEvent.click(g1);
    expect(g1.getAttribute("aria-checked")).toBe("true");
    expect(within(sheet).getByLabelText("Connection link").textContent).toBe(
      `${window.location.origin}/d/${TEST_SESSION_CODE}/monitor-g1`,
    );
  });

  it("PV-06 does not change the monitor model of the session", async () => {
    const socket = await openDevices();
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole("radio", { name: /MonitorC3/u }));
    expect(
      commandPayloads(socket).some((command) =>
        JSON.stringify(command).includes("setMonitorModel"),
      ),
    ).toBe(false);
  });

  it("PV-06 preselects the session default profile of the model and sends setDefaultSetupProfile for it", async () => {
    const socket = await openDevices(
      runState({
        defaultSetupProfiles: { "monitor-l15": "als-training", "monitor-c3": "factory" },
      }),
    );
    const sheet = await openSheet();
    const select = within(sheet).getByRole("combobox", { name: "Setup profile" });
    if (!(select instanceof HTMLSelectElement)) {
      throw new Error("expected a select");
    }
    await waitFor(() => {
      expect(select.querySelector('option[value="factory"]')).not.toBeNull();
    });
    expect(select.value).toBe("als-training");
    fireEvent.change(select, { target: { value: "factory" } });
    await waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setDefaultSetupProfile",
        deviceId: "monitor-l15",
        profileId: "factory",
      });
    });
    fireEvent.click(within(sheet).getByRole("radio", { name: /MonitorC3/u }));
    expect(select.value).toBe("factory");
    fireEvent.change(select, { target: { value: "als-training" } });
    await waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setDefaultSetupProfile",
        deviceId: "monitor-c3",
        profileId: "als-training",
      });
    });
  });

  it("PV-06 says the profile is the default of the model and opens the explainer", async () => {
    await openDevices();
    const sheet = await openSheet();
    expect(
      within(sheet).getByText(
        "The default profile of the model; it can be changed later on the monitor card.",
      ),
    ).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "What does a profile set?" }));
    expect(await screen.findByRole("dialog", { name: "What a setup profile is" })).toBeTruthy();
  });

  it("PV-06 shows the QR code, the link in the mono field and copies the link with and without sound", async () => {
    const copied: string[] = [];
    await openDevices(runState(), undefined, {
      writeClipboard: (text) => {
        copied.push(text);
        return Promise.resolve();
      },
    });
    const sheet = await openSheet();
    const link = `${window.location.origin}/d/${TEST_SESSION_CODE}/monitor-l15`;
    expect(within(sheet).getByRole("img", { name: "Scan on the bedside tablet" })).toBeTruthy();
    const field = within(sheet).getByLabelText("Connection link");
    expect(field.textContent).toBe(link);
    expect(field.className).toContain("linkField");
    fireEvent.click(within(sheet).getByRole("button", { name: "Copy link" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Copy without sound" }));
    expect(copied).toEqual([link, `${link}?sound=off`]);
    const open = within(sheet).getByRole("link", { name: "Open here (new window)" });
    expect(open.getAttribute("href")).toBe(link);
    expect(open.getAttribute("target")).toBe("_blank");
    expect(open.getAttribute("rel")).toContain("noopener");
  });

  it("PV-06 closes with Close or the accent Done and with the cross and Escape", async () => {
    await openDevices();
    const add = await screen.findByRole("button", { name: "+ Add a monitor" }, TIMEOUT);
    fireEvent.click(add);
    let sheet = await screen.findByRole("dialog", { name: "Add a monitor" });
    const done = within(sheet).getByRole("button", { name: "Done" });
    expect(done.className).toContain("accent");
    expect(within(sheet).getAllByRole("button", { name: "Close" })).toHaveLength(2);
    fireEvent.click(done);
    expect(screen.queryByRole("dialog", { name: "Add a monitor" })).toBeNull();
    fireEvent.click(add);
    sheet = await screen.findByRole("dialog", { name: "Add a monitor" });
    fireEvent.click(within(sheet).getAllByRole("button", { name: "Close" })[1] ?? sheet);
    expect(screen.queryByRole("dialog", { name: "Add a monitor" })).toBeNull();
    fireEvent.click(add);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Add a monitor" })).toBeNull();
  });
});

describe("PV-07 the pending slot", { timeout: 20_000 }, () => {
  it("PV-07 makes a slot when the sheet opens for a model and keeps it when the sheet closes", async () => {
    await openDevices(runState({ devices: [DEVICE] }));
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole("radio", { name: /MonitorC3/u }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    const slot = await screen.findByRole("group", { name: "MonitorC3 · waiting to connect" });
    expect(slot.className).toContain("dashed");
    expect(within(slot).getByText("link created 0 min ago")).toBeTruthy();
    expect(within(slot).getByText("Waiting")).toBeTruthy();
    // The slot of the first model, made when the sheet opened, was taken back with the change of model.
    expect(screen.queryByRole("group", { name: "MonitorL15 · waiting to connect" })).toBeNull();
  });

  it("PV-07 reuses the slot of a model for a second add and keeps one slot per model", async () => {
    await openDevices(runState({ devices: [DEVICE] }));
    for (let times = 0; times < 2; times += 1) {
      const sheet = await openSheet();
      fireEvent.click(within(sheet).getByRole("radio", { name: /MonitorC3/u }));
      fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    }
    expect(screen.getAllByRole("group", { name: "MonitorC3 · waiting to connect" })).toHaveLength(
      1,
    );
  });

  it("PV-07 keeps the slot of the model of the sheet when nothing is chosen, per tab in sessionStorage", async () => {
    const sessionStore = memoryStore();
    await openDevices(runState({ devices: [DEVICE] }), undefined, { sessionStore });
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(
      await screen.findByRole("group", { name: "MonitorL15 · waiting to connect" }),
    ).toBeTruthy();
    expect(JSON.parse(sessionStore.getItem(PENDING_DEVICES_STORAGE_KEY) ?? "null")).toMatchObject({
      sessionId: TEST_SESSION_ID,
      slots: [{ model: "monitor-l15" }],
    });
  });

  it("PV-07 keeps the slot after a reload of the tab", async () => {
    const sessionStore = memoryStore();
    await openDevices(runState({ devices: [DEVICE] }), undefined, { sessionStore });
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole("radio", { name: /MonitorC3/u }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    await screen.findByRole("group", { name: "MonitorC3 · waiting to connect" });
    cleanup();
    await openDevices(runState({ devices: [DEVICE] }), undefined, { sessionStore });
    expect(
      await screen.findByRole("group", { name: "MonitorC3 · waiting to connect" }, TIMEOUT),
    ).toBeTruthy();
  });

  it("PV-07 replaces the slot by the first device of that model that joins, and by no other", async () => {
    const sessionStore = memoryStore();
    const socket = await openDevices(runState({ devices: [DEVICE] }), undefined, { sessionStore });
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole("radio", { name: /MonitorC3/u }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    await screen.findByRole("group", { name: "MonitorC3 · waiting to connect" });
    socket.receive(
      "session:state",
      runState({
        devices: [DEVICE, { ...DEVICE, deviceInstanceId: "623e4567-e89b-42d3-a456-426614174088" }],
      }),
    );
    expect(await screen.findAllByRole("group", { name: /^MonitorL15/u })).toHaveLength(2);
    expect(screen.getByRole("group", { name: "MonitorC3 · waiting to connect" })).toBeTruthy();
    socket.receive("session:state", runState({ devices: [DEVICE, C3] }));
    await waitFor(() => {
      expect(screen.queryByRole("group", { name: "MonitorC3 · waiting to connect" })).toBeNull();
    });
    expect(screen.getByRole("group", { name: "MonitorC3" })).toBeTruthy();
    expect(JSON.parse(sessionStore.getItem(PENDING_DEVICES_STORAGE_KEY) ?? "null")).toMatchObject({
      slots: [],
    });
  });

  it("PV-07 removes the slot with Cancel and has Show QR open the sheet at the connection of that model", async () => {
    await openDevices(runState({ devices: [DEVICE] }));
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole("radio", { name: /MonitorC3/u }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    const slot = await screen.findByRole("group", { name: "MonitorC3 · waiting to connect" });
    fireEvent.click(within(slot).getByRole("button", { name: "Show the QR for MonitorC3" }));
    const again = await screen.findByRole("dialog", { name: "Add a monitor" });
    expect(
      within(again)
        .getByRole("radio", { name: /MonitorC3/u })
        .getAttribute("aria-checked"),
    ).toBe("true");
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe("Connection");
    });
    fireEvent.click(within(again).getByRole("button", { name: "Done" }));
    fireEvent.click(
      within(
        await screen.findByRole("group", { name: "MonitorC3 · waiting to connect" }),
      ).getByRole("button", { name: "Cancel waiting for MonitorC3" }),
    );
    expect(screen.queryByRole("group", { name: "MonitorC3 · waiting to connect" })).toBeNull();
  });

  it("MP-12 PV-07 shows no placeholder slot while no device has joined, and the add button still opens the sheet at a monitor model", async () => {
    await openDevices(runState({ devices: [] }));
    await screen.findByText("No monitor is connected yet.", undefined, TIMEOUT);
    expect(screen.queryByRole("group", { name: /waiting to connect/u })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "+ Add a monitor" }));

    const dialog = await screen.findByRole("dialog", { name: "Add a monitor" });
    expect(within(dialog).getAllByRole("radio").length).toBeGreaterThan(1);
    expect(
      within(dialog)
        .getByRole("radio", { name: /MonitorL15/u })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });
});
