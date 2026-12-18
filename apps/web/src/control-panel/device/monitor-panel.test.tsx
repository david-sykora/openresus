import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DeviceConditionsEnvelopeSchema } from "@openresus/protocol";

import { TEST_DEVICE_INSTANCE_ID, TEST_SESSION_ID } from "../../session/fixtures.test-support.js";
import { controlTokenKey } from "../shell/token-store.js";
import {
  DEVICE,
  SECOND_DEVICE,
  TOKEN,
  changeStackedShocks,
  openDesk,
  runState,
  visit,
} from "./device.test-support.js";

import type { AutoConnectSocket } from "../../device-host/services.test-support.js";

const TIMEOUT = { timeout: 5_000 } as const;

/** Two monitors with their own names, both connected. */
const TWO = runState({
  devices: [
    { ...DEVICE, label: "Monitor A" },
    { ...SECOND_DEVICE, label: "Monitor B" },
  ],
});

/** The monitor chip of the header. */
async function findChip(): Promise<HTMLElement> {
  return screen.findByRole("button", { name: /^Monitor: |^No monitor$/u }, TIMEOUT);
}

/** The socket of the test and the panel that the chip opened. */
interface OpenedPanel {
  readonly socket: AutoConnectSocket;
  readonly panel: HTMLElement;
}

/** Opens the panel with the chip of the header, from the run screen. */
async function openPanel(
  state: Record<string, unknown> = runState(),
  width?: number,
): Promise<OpenedPanel> {
  const socket = await openDesk(state, width);
  fireEvent.click(await findChip());
  const panel = await screen.findByRole("dialog", { name: "Monitor" }, TIMEOUT);
  return { socket, panel };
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

describe("MX-74 the panel Monitor", { timeout: 20_000 }, () => {
  it("MX-74 opens from the chip as the panel of the dialog, named Monitor, with a close button, and closes with it", async () => {
    const { panel } = await openPanel();
    expect(within(panel).getByRole("heading", { level: 2, name: "Monitor" })).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Monitor" })).toBeNull();
    });
  });

  it("MX-74 shows the head 'Monitors in this training · <n> monitors' with '+ Add a monitor', the hint, the rows and the legend", async () => {
    const { panel } = await openPanel(TWO);
    const list = await within(panel).findByRole("region", { name: "Monitors in this training" });
    expect(within(list).getByRole("heading", { level: 2 }).textContent).toBe(
      "Monitors in this training",
    );
    expect(within(list).getByText("2 monitors").textContent).toBe("· 2 monitors");
    expect(within(list).getByRole("button", { name: "+ Add a monitor" })).toBeTruthy();
    expect(
      within(list).getByText(
        "There is one patient and each monitor follows them independently. The sensors, pads, artefacts, power and profile on the run screen apply to the monitor you control.",
      ),
    ).toBeTruthy();
    const rows = within(list).getAllByRole("group");
    expect(rows.map((row) => row.getAttribute("aria-label"))).toEqual(["Monitor A", "Monitor B"]);
    // The hint stands under the rows, and the legend after it (MX-74).
    const hint = within(list).getByText(/^There is one patient and each monitor/u);
    const legend = list.querySelector("p[class*='legend']");
    const follows = (earlier: Node | undefined, later: Node | null | undefined): boolean =>
      earlier !== undefined &&
      later !== null &&
      later !== undefined &&
      (earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(follows(rows[1], hint)).toBe(true);
    expect(follows(hint, legend)).toBe(true);
    expect(within(rows[0] ?? list).getByText("Controlling")).toBeTruthy();
    expect(within(rows[1] ?? list).getByRole("button", { name: "Control Monitor B" })).toBeTruthy();
    expect(
      within(rows[0] ?? list).getByRole("button", { name: "Monitor settings of Monitor A" }),
    ).toBeTruthy();
    expect(list.querySelector("p[class*='legend']")?.textContent).toContain(
      "sensors and pads on the run screen, power, profile",
    );
  });

  it("MX-74 PV-07 shows a pending slot with Waiting, Show QR and Cancel, and Cancel takes it away", async () => {
    const { panel } = await openPanel();
    fireEvent.click(await within(panel).findByRole("button", { name: "+ Add a monitor" }));
    const dialog = await screen.findByRole("dialog", { name: "Add a monitor" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    const slot = await within(panel).findByRole("group", { name: /waiting to connect/u });
    expect(within(slot).getByText("Waiting")).toBeTruthy();
    expect(within(slot).getByRole("button", { name: /^Show the QR for/u })).toBeTruthy();
    fireEvent.click(within(slot).getByRole("button", { name: /^Cancel waiting for/u }));
    expect(within(panel).queryByRole("group", { name: /waiting to connect/u })).toBeNull();
  });

  it("MX-74 names the controlled monitor after 'Power' and 'Setup profile', each card keeping its plain title as its name", async () => {
    const { panel } = await openPanel(TWO);
    const power = await within(panel).findByRole("region", { name: "Power" });
    expect(power.textContent).toContain("Power · Monitor A");
    const profile = within(panel).getByRole("region", { name: "Setup profile" });
    expect(profile.textContent).toContain("Setup profile · Monitor A");
    expect(within(power).getByLabelText("Battery 1")).toBeTruthy();
    expect(within(power).getByRole("switch", { name: "Mains" })).toBeTruthy();
    expect(within(profile).getByRole("combobox", { name: "Setup profile" })).toBeTruthy();
    expect(within(profile).getByRole("button", { name: "Edit…" })).toBeTruthy();
    expect(within(profile).getByRole("button", { name: "What does a profile set?" })).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "Control Monitor B" }));
    await waitFor(() => {
      expect(within(panel).getByRole("region", { name: "Power" }).textContent).toContain(
        "Power · Monitor B",
      );
    });
    expect(within(panel).getByRole("region", { name: "Setup profile" }).textContent).toContain(
      "Setup profile · Monitor B",
    );
  });

  it("MX-74 disables 'Power' and 'Edit…' with 'Available after the device connects' while the controlled monitor is not connected", async () => {
    const { panel } = await openPanel(runState({ devices: [{ ...DEVICE, connected: false }] }));
    const power = await within(panel).findByRole("region", { name: "Power" });
    expect(within(power).getByText("Available after the device connects")).toBeTruthy();
    expect(within(power).getByLabelText("Battery 1").hasAttribute("disabled")).toBe(true);
    expect(within(power).getByRole("switch", { name: "Mains" }).hasAttribute("disabled")).toBe(
      true,
    );
    const profile = within(panel).getByRole("region", { name: "Setup profile" });
    expect(within(profile).getByRole("button", { name: "Edit…" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(within(profile).getByText("Available after the device connects")).toBeTruthy();
  });

  it("MX-74 enables 'Power' and 'Edit…' for a connected monitor", async () => {
    const { panel } = await openPanel();
    const power = await within(panel).findByRole("region", { name: "Power" });
    expect(within(power).queryByText("Available after the device connects")).toBeNull();
    expect(within(power).getByLabelText("Battery 1").hasAttribute("disabled")).toBe(false);
    expect(
      within(within(panel).getByRole("region", { name: "Setup profile" }))
        .getByRole("button", { name: "Edit…" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });

  it("MX-74 says the list is empty without any device, with '+ Add a monitor' and no cards, and the chip reads 'No monitor'", async () => {
    const { panel } = await openPanel(runState({ devices: [] }), 1180);
    expect(await within(panel).findByText("No monitor is connected yet.")).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "+ Add a monitor" })).toBeTruthy();
    expect(within(panel).queryByRole("region", { name: "Power" })).toBeNull();
    expect(within(panel).queryByRole("region", { name: "Setup profile" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Edit…" })).toBeNull();
    expect(screen.getByRole("button", { name: "No monitor" }).textContent).toBe("No monitor");
  });

  it("MX-74 sends the power commands of the panel to the controlled monitor", async () => {
    const { socket, panel } = await openPanel(TWO);
    fireEvent.click(await within(panel).findByRole("switch", { name: "Mains" }));
    await waitFor(() => {
      expect(
        socket
          .sentOf("instructor:command")
          .map((message) => message.payload)
          .some((payload) => JSON.stringify(payload).includes("setAuxPower")),
      ).toBe(true);
    });
  });
});

describe("MX-75 the add-monitor dialog of the panel", { timeout: 20_000 }, () => {
  it("MX-75 opens as a dialog over the panel with the model, the profile and the connection, and closing it keeps the slot and the panel", async () => {
    const { panel } = await openPanel();
    fireEvent.click(await within(panel).findByRole("button", { name: "+ Add a monitor" }));
    const dialog = await screen.findByRole("dialog", { name: "Add a monitor" });
    expect(screen.getByRole("dialog", { name: "Monitor" })).toBeTruthy();
    expect(within(dialog).getByRole("radiogroup", { name: "Model" })).toBeTruthy();
    expect(within(dialog).getByRole("combobox", { name: "Setup profile" })).toBeTruthy();
    expect(within(dialog).getByLabelText("Connection link")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Copy link" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Copy without sound" })).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Open here (new window)" })).toBeTruthy();
    expect(
      within(dialog).getByText(/^The monitor appears in the list as soon as it connects/u),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Add a monitor" })).toBeNull();
    });
    expect(screen.getByRole("dialog", { name: "Monitor" })).toBeTruthy();
    expect(within(panel).getByRole("group", { name: /waiting to connect/u })).toBeTruthy();
  });

  it("MX-75 PV-07 a click on another model takes back the slot that this opening made, and Show QR opens the dialog at the connection", async () => {
    const { panel } = await openPanel();
    fireEvent.click(await within(panel).findByRole("button", { name: "+ Add a monitor" }));
    const dialog = await screen.findByRole("dialog", { name: "Add a monitor" });
    fireEvent.click(within(dialog).getByRole("radio", { name: /MonitorC3/u }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    const slots = within(panel).getAllByRole("group", { name: /waiting to connect/u });
    expect(slots.map((slot) => slot.getAttribute("aria-label"))).toEqual([
      "MonitorC3 · waiting to connect",
    ]);
    fireEvent.click(within(slots[0] ?? panel).getByRole("button", { name: /^Show the QR for/u }));
    expect(await screen.findByRole("dialog", { name: "Add a monitor" })).toBeTruthy();
  });
});

describe("MX-76 Edit… and the cog of the panel", { timeout: 20_000 }, () => {
  it("MX-76 MX-94 closes the panel and shows the settings editor in the frame over the content area", async () => {
    const { panel } = await openPanel();
    fireEvent.click(await within(panel).findByRole("button", { name: "Edit…" }));
    expect(
      await screen.findByRole("heading", { level: 2, name: /^Settings of monitor /u }, TIMEOUT),
    ).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Monitor" })).toBeNull();
    expect(screen.getByRole("button", { name: "← Back to the run" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Patient" })).toBeNull();
  });

  it("MX-76 makes the monitor of the cog the controlled one and opens its editor", async () => {
    const { panel } = await openPanel(TWO);
    fireEvent.click(
      await within(panel).findByRole("button", { name: "Monitor settings of Monitor B" }),
    );
    expect(
      await screen.findByRole(
        "heading",
        { level: 2, name: "Settings of monitor Monitor B" },
        TIMEOUT,
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Monitor" })).toBeNull();
  });

  it("MX-76 ST-05 MX-94 keeps the navigation guard and the draft of the editor: a change asks before 'Back to the run' leaves it", async () => {
    const { panel } = await openPanel();
    fireEvent.click(await within(panel).findByRole("button", { name: "Edit…" }));
    await screen.findByRole("heading", { level: 3, name: /Start mode/u }, TIMEOUT);
    await changeStackedShocks();
    fireEvent.click(screen.getByRole("button", { name: "← Back to the run" }));
    const asked = await screen.findByRole("dialog", { name: "Discard changes?" });
    fireEvent.click(within(asked).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("heading", { level: 2, name: /^Settings of monitor /u })).toBeTruthy();
    expect(screen.getByText(/^1 change ·/u)).toBeTruthy();
  });

  it("MX-76 does not open the editor when the panel is only closed", async () => {
    const { panel } = await openPanel();
    fireEvent.click(within(panel).getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Monitor" })).toBeNull();
    });
    expect(screen.getByRole("region", { name: "Patient" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2, name: /^Settings of monitor /u })).toBeNull();
  });
});

describe("MX-77 the panel shows the list, the power and the profile", { timeout: 20_000 }, () => {
  it("MX-77 MX-90 shows the list, Power and Setup profile once, in the panel, and no region Devices", async () => {
    const { panel } = await openPanel(TWO);
    await within(panel).findByRole("region", { name: "Power" });
    expect(screen.getAllByRole("region", { name: "Monitors in this training" })).toHaveLength(1);
    expect(screen.getAllByRole("region", { name: "Power" })).toHaveLength(1);
    expect(screen.getAllByRole("region", { name: "Setup profile" })).toHaveLength(1);
    expect(document.querySelectorAll("#device-list-title")).toHaveLength(1);
    expect(screen.queryByRole("region", { name: "Devices" })).toBeNull();
    expect(
      within(within(panel).getByRole("region", { name: "Monitors in this training" }))
        .getAllByRole("group")
        .map((row) => row.getAttribute("aria-label")),
    ).toEqual(["Monitor A", "Monitor B"]);
    fireEvent.click(within(panel).getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Monitor" })).toBeNull();
    });
    expect(screen.queryByRole("region", { name: "Monitors in this training" })).toBeNull();
  });

  it("MX-77 MX-72 marks the chip of the header, not a navigation entry, for a disconnected monitor and a faulty therapy cable", async () => {
    const socket = await openDesk(runState({ devices: [{ ...DEVICE, connected: false }] }));
    const chip = await findChip();
    await waitFor(() => {
      expect(chip.hasAttribute("data-attention")).toBe(true);
    });
    expect(screen.queryByRole("button", { name: "Devices, a device needs attention" })).toBeNull();
    socket.receive("session:state", runState());
    await waitFor(() => {
      expect(chip.hasAttribute("data-attention")).toBe(false);
    });
    socket.receive(
      "device:conditions",
      DeviceConditionsEnvelopeSchema.parse({
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        deviceId: "monitor-l15",
        conditions: { therapyCable: false },
      }),
    );
    await waitFor(() => {
      expect(chip.hasAttribute("data-attention")).toBe(true);
    });
  });
});

describe("MX-78 the panel while the connection is down", { timeout: 20_000 }, () => {
  it("MX-78 opens read-only: every command is disabled, Show QR and Close still work", async () => {
    const { socket, panel } = await openPanel(TWO);
    fireEvent.click(await within(panel).findByRole("button", { name: "+ Add a monitor" }));
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: "Add a monitor" })).getByRole("button", {
        name: "Done",
      }),
    );
    await within(panel).findByRole("group", { name: /waiting to connect/u });
    socket.simulateDisconnect("transport close");
    await waitFor(() => {
      expect(
        within(panel).getByRole("button", { name: "+ Add a monitor" }).hasAttribute("disabled"),
      ).toBe(true);
    });
    expect(
      within(panel).getByRole("button", { name: "Control Monitor B" }).hasAttribute("disabled"),
    ).toBe(true);
    for (const cog of within(panel).getAllByRole("button", { name: /^Monitor settings of/u })) {
      expect(cog.hasAttribute("disabled")).toBe(true);
    }
    expect(
      within(panel)
        .getByRole("button", { name: /^Cancel waiting for/u })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(within(panel).getByLabelText("Battery 1").hasAttribute("disabled")).toBe(true);
    expect(within(panel).getByRole("switch", { name: "Mains" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(
      within(panel).getByRole("combobox", { name: "Setup profile" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(within(panel).getByRole("button", { name: "Edit…" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(
      within(panel)
        .getByRole("button", { name: /^Show the QR for/u })
        .hasAttribute("disabled"),
    ).toBe(false);
    expect(within(panel).getByRole("button", { name: "Close" }).hasAttribute("disabled")).toBe(
      false,
    );
  });

  it("MX-78 disables the model cards of the dialog that Show QR opens while the connection is down, and a click makes no slot", async () => {
    const { socket, panel } = await openPanel(TWO);
    fireEvent.click(await within(panel).findByRole("button", { name: "+ Add a monitor" }));
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: "Add a monitor" })).getByRole("button", {
        name: "Done",
      }),
    );
    await within(panel).findByRole("group", { name: /waiting to connect/u });
    socket.simulateDisconnect("transport close");
    await waitFor(() => {
      expect(
        within(panel).getByRole("button", { name: "+ Add a monitor" }).hasAttribute("disabled"),
      ).toBe(true);
    });
    fireEvent.click(within(panel).getByRole("button", { name: /^Show the QR for/u }));
    const dialog = await screen.findByRole("dialog", { name: "Add a monitor" });
    const cards = within(within(dialog).getByRole("radiogroup", { name: "Model" })).getAllByRole(
      "radio",
    );
    expect(cards.length).toBeGreaterThan(1);
    expect(cards.every((card) => card.hasAttribute("disabled"))).toBe(true);
    const slots = (): number =>
      within(panel).getAllByRole("group", { name: /waiting to connect/u }).length;
    const before = slots();
    const other = cards.find((card) => card.getAttribute("aria-checked") === "false");
    expect(other).toBeDefined();
    if (other !== undefined) {
      fireEvent.click(other);
    }
    expect(slots()).toBe(before);
  });

  it("MX-78 lets the chip open the panel while the connection is down", async () => {
    const socket = await openDesk(runState());
    const chip = await findChip();
    socket.simulateDisconnect("transport close");
    await screen.findByText("Connection lost – reconnecting…");
    expect(chip.hasAttribute("disabled")).toBe(false);
    fireEvent.click(chip);
    expect(await screen.findByRole("dialog", { name: "Monitor" })).toBeTruthy();
  });
});
