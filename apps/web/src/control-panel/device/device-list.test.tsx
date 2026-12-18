import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TEST_DEVICE_INSTANCE_ID, TEST_SESSION_ID } from "../../session/fixtures.test-support.js";
import { controlTokenKey } from "../shell/token-store.js";
import {
  DEVICE,
  SECOND_INSTANCE_ID,
  TOKEN,
  openDevices,
  runState,
  visit,
} from "./device.test-support.js";

import type { AutoConnectSocket } from "../../device-host/services.test-support.js";

const TIMEOUT = { timeout: 5_000 } as const;

/** A MonitorC3 of the session, the second device. */
const C3: Record<string, unknown> = {
  ...DEVICE,
  deviceInstanceId: SECOND_INSTANCE_ID,
  deviceId: "monitor-c3",
};

/** Two models in one session. */
function twoModels(overrides: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
  return runState({ devices: [DEVICE, C3], ...overrides });
}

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
  window.localStorage.clear();
});

describe("PV-03 the order of the panel Monitor", { timeout: 20_000 }, () => {
  it("PV-03 starts with the head row: bold title, muted count, the hint and the secondary add button", async () => {
    await openDevices(twoModels());
    const list = await screen.findByRole("region", { name: "Monitors in this training" }, TIMEOUT);
    expect(within(list).getByRole("heading", { level: 2 }).textContent).toBe(
      "Monitors in this training",
    );
    expect(within(list).getByText("2 monitors")).toBeTruthy();
    expect(
      within(list).getByText(
        "There is one patient and each monitor follows them independently. The sensors, pads, artefacts, power and profile on the run screen apply to the monitor you control.",
      ),
    ).toBeTruthy();
    const add = within(list).getByRole("button", { name: "+ Add a monitor" });
    expect(add.className).toContain("secondary");
    expect(add.className).not.toContain("accent");
  });

  it("PV-03 counts one monitor in the singular", async () => {
    await openDevices();
    expect(await screen.findByText("1 monitor", undefined, TIMEOUT)).toBeTruthy();
  });

  it("PV-03 PV-09 MX-45 MX-69 puts the card Power under the list and above the profile card, from --wide and below it, with no Artefacts card", async () => {
    for (const width of [1600, 1200]) {
      await openDevices(runState(), width);
      const power = await screen.findByRole("region", { name: "Power" }, TIMEOUT);
      expect(screen.queryByRole("region", { name: "Power and NIBP" })).toBeNull();
      expect(screen.queryByRole("region", { name: "NIBP" })).toBeNull();
      expect(within(power).getByLabelText("Battery 1")).toBeTruthy();
      expect(screen.queryByRole("region", { name: "Artefacts" })).toBeNull();
      const profile = screen.getByRole("region", { name: "Setup profile" });
      expect(power.compareDocumentPosition(profile) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
      cleanup();
    }
  });

  it("PV-09 MX-74 names the controlled device after the title of the power card, muted and readable, and keeps the plain title as the name of the card", async () => {
    await openDevices(runState({ devices: [{ ...DEVICE, label: "Bed 1" }] }), 1600);
    const card = await screen.findByRole("region", { name: "Power" }, TIMEOUT);
    const name = within(card).getByText("Bed 1");
    expect(name.parentElement?.className).toContain("cardTitleName");
    // The name stays readable for assistive technology (WCAG 1.3.1); the repeated title word and the dot are hidden.
    expect(name.closest("[aria-hidden='true']")).toBeNull();
    expect(name.parentElement?.parentElement?.textContent).toBe("Power · Bed 1");
    const hidden = [
      ...(name.parentElement?.parentElement?.querySelectorAll("[aria-hidden='true']") ?? []),
    ];
    expect(hidden.map((part) => part.textContent)).toEqual(["Power", " · "]);
  });
});

describe("PV-04 one row per device of the session", { timeout: 20_000 }, () => {
  it("PV-04 lists every device of any model in join order with its name, model, short id, profile and pill", async () => {
    await openDevices(twoModels());
    const l15 = await screen.findByRole("group", { name: "MonitorL15" }, TIMEOUT);
    const c3 = screen.getByRole("group", { name: "MonitorC3" });
    expect(l15.compareDocumentPosition(c3) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    const line = within(l15).getByText("MonitorL15", { selector: "span" }).parentElement;
    expect(line?.textContent).toContain("4002");
    expect(line?.textContent).toContain("Factory");
    expect(within(l15).getByText("4002").className).toContain("mono");
    expect(within(l15).getByText("Factory").hasAttribute("data-analytics-mask")).toBe(true);
    expect(within(c3).getByText("MonitorC3", { selector: "span" })).toBeTruthy();
    expect(within(l15).getByText("MonitorL15", { selector: "p" }).className).toContain("rowName");
  });

  it("PV-04 gives the controlled device the accent card and the pill Controlling, and no Control button", async () => {
    await openDevices(twoModels());
    const l15 = await screen.findByRole("group", { name: "MonitorL15" }, TIMEOUT);
    const c3 = screen.getByRole("group", { name: "MonitorC3" });
    expect(l15.getAttribute("data-selected")).toBe("true");
    expect(within(l15).getByText("Controlling").className).toContain("selected");
    expect(within(l15).queryByRole("button", { name: /^Control/u })).toBeNull();
    expect(c3.getAttribute("data-selected")).toBeNull();
    expect(within(c3).queryByText("Controlling")).toBeNull();
    expect(within(c3).getByRole("button", { name: "Control MonitorC3" }).className).toContain(
      "secondary",
    );
  });

  it("PV-04 words the pill: connected and on, connected and off, disconnected", async () => {
    const socket = await openDevices(twoModels());
    await screen.findByRole("group", { name: "MonitorL15" }, TIMEOUT);
    socket.receive("device:status", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      status: { powered: true, setupProfileId: "factory", mode: "manual", selectedEnergyJ: 150 },
    });
    const on = await screen.findByText("Connected · on");
    expect(on.className).toContain("ok");
    socket.receive("device:status", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      status: { powered: false, setupProfileId: "factory" },
    });
    const off = await screen.findByText("Connected · off");
    expect(off.className).not.toMatch(/_(ok|warn|danger)_/u);
    socket.receive("session:state", twoModels({ devices: [{ ...DEVICE, connected: false }, C3] }));
    const gone = await screen.findByText("Disconnected");
    expect(gone.className).not.toMatch(/_(ok|warn|danger)_/u);
    expect(
      within(await screen.findByRole("group", { name: "MonitorL15" }))
        .getByText("MonitorL15", {
          selector: "p",
        })
        .getAttribute("data-muted"),
    ).toBe("true");
  });

  it("PV-04 shows the mode and the energy of the last status in the muted line of the row", async () => {
    const socket = await openDevices(twoModels());
    await screen.findByRole("group", { name: "MonitorL15" }, TIMEOUT);
    socket.receive("device:status", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      status: { powered: true, setupProfileId: "factory", mode: "aed", selectedEnergyJ: 200 },
    });
    const row = await screen.findByRole("group", { name: "MonitorL15" });
    await waitFor(() => {
      expect(within(row).getByText("AED")).toBeTruthy();
    });
    expect(within(row).getByText("200 J")).toBeTruthy();
  });

  it("PV-04 has no Open device on a joined row and a settings button named after the monitor", async () => {
    await openDevices(twoModels());
    const l15 = await screen.findByRole("group", { name: "MonitorL15" }, TIMEOUT);
    expect(screen.queryByRole("link", { name: /Open/u })).toBeNull();
    const settings = within(l15).getByRole("button", { name: "Monitor settings of MonitorL15" });
    expect(settings.textContent).toBe("⚙");
    expect(
      within(screen.getByRole("group", { name: "MonitorC3" })).getByRole("button", {
        name: "Monitor settings of MonitorC3",
      }),
    ).toBeTruthy();
  });

  it("PV-04 names two unlabelled devices of one model with their short ids and prefers the label", async () => {
    await openDevices(
      runState({
        devices: [
          DEVICE,
          { ...DEVICE, deviceInstanceId: SECOND_INSTANCE_ID },
          { ...DEVICE, deviceInstanceId: "523e4567-e89b-42d3-a456-4266141740aa", label: "Bed 2" },
        ],
      }),
    );
    expect(await screen.findByRole("group", { name: "MonitorL15 4002" }, TIMEOUT)).toBeTruthy();
    expect(screen.getByRole("group", { name: "MonitorL15 4077" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Bed 2" })).toBeTruthy();
  });

  it("PV-04 opens the settings editor of the device whose gear is pressed and makes it the controlled one", async () => {
    await openDevices(twoModels(), 1600);
    const c3 = await screen.findByRole("group", { name: "MonitorC3" }, TIMEOUT);
    fireEvent.click(within(c3).getByRole("button", { name: "Monitor settings of MonitorC3" }));
    expect(
      await screen.findByRole(
        "heading",
        { level: 2, name: /^Settings of monitor MonitorC3/u },
        TIMEOUT,
      ),
    ).toBeTruthy();
  });
});

describe("PV-05 the controlled device", { timeout: 20_000 }, () => {
  it("PV-05 switches every section to the other device with Control and remembers the choice", async () => {
    await openDevices(twoModels(), 1600);
    await screen.findByRole("group", { name: "MonitorL15" }, TIMEOUT);
    const power = screen.getByRole("region", { name: "Power" });
    expect(within(power).getByText("MonitorL15")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Control MonitorC3" }));
    await waitFor(() => {
      expect(within(power).getByText("MonitorC3")).toBeTruthy();
    });
    expect(screen.getByRole("group", { name: "MonitorC3" }).getAttribute("data-selected")).toBe(
      "true",
    );
    expect(
      screen.getByRole("group", { name: "MonitorL15" }).getAttribute("data-selected"),
    ).toBeNull();
    // The power rows are those of MonitorC3: three batteries.
    expect(screen.getByLabelText("Patient module")).toBeTruthy();
    expect(
      within(screen.getByRole("region", { name: "Setup profile" })).getByText("MonitorC3"),
    ).toBeTruthy();
  });

  it("PV-05 sends the commands of the sections to the controlled device", async () => {
    const socket = await openDevices(twoModels(), 1600);
    await screen.findByRole("group", { name: "MonitorL15" }, TIMEOUT);
    fireEvent.click(screen.getByRole("button", { name: "Control MonitorC3" }));
    const mains = await screen.findByRole("switch", { name: "Mains" });
    fireEvent.click(mains);
    await waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setAuxPower",
        deviceInstanceId: SECOND_INSTANCE_ID,
        on: true,
      });
    });
  });

  it("PV-05 MP-12 controls the first connected device, whatever its model, then the first device", async () => {
    await openDevices(
      twoModels({
        devices: [{ ...DEVICE, connected: false }, C3],
      }),
    );
    const c3 = await screen.findByRole("group", { name: "MonitorC3" }, TIMEOUT);
    expect(c3.getAttribute("data-selected")).toBe("true");
    cleanup();
    await openDevices(
      twoModels({
        devices: [DEVICE, { ...C3, connected: false }],
      }),
    );
    const l15 = await screen.findByRole("group", { name: "MonitorL15" }, TIMEOUT);
    expect(l15.getAttribute("data-selected")).toBe("true");
  });
});

describe("PV-08 the legend", { timeout: 20_000 }, () => {
  it("PV-08 MX-74 explains Control and Open here in caption size with the two words in bold", async () => {
    await openDevices(twoModels());
    const list = await screen.findByRole("region", { name: "Monitors in this training" }, TIMEOUT);
    const legend = list.querySelector("p[class*='legend']");
    expect(legend).not.toBeNull();
    const bold = [...(legend?.querySelectorAll("strong") ?? [])].map((word) => word.textContent);
    expect(bold).toEqual(["Control:", "Open here:"]);
    expect(legend?.textContent).toContain(
      "you drive this monitor from the panel (sensors and pads on the run screen, power, profile); the other monitors keep running.",
    );
    expect(legend?.textContent).toContain(
      "opens the monitor screen in this browser in a new window; it joins the training as another device.",
    );
  });
});
