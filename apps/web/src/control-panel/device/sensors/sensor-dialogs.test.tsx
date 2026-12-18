import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EcgLeads } from "@openresus/protocol";

import {
  TEST_DEVICE_INSTANCE_ID,
  TEST_SESSION_ID,
  snapshotWire,
} from "../../../session/fixtures.test-support.js";
import { controlTokenKey } from "../../shell/token-store.js";
import { DEVICE, TOKEN, openDesk, runState, visit } from "../device.test-support.js";

import type { AutoConnectSocket } from "../../../device-host/services.test-support.js";

const TIMEOUT = { timeout: 5_000 } as const;

/** A snapshot with the given ECG attachment. */
function ecgSnapshot(seq: number, leads: EcgLeads): Record<string, unknown> {
  return {
    ...snapshotWire(seq),
    attachments: {
      pads: true,
      spo2Probe: true,
      nibpCuff: false,
      co2Line: true,
      tempProbe: false,
      ecgLeads: leads,
    },
  };
}

/** Opens the ECG dialog from the sliders icon of HR. */
async function openEcgDialog(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole("button", { name: "Advanced: HR" }, TIMEOUT));
  return screen.findByRole("dialog", { name: "ECG leads" });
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
});

describe("the ECG dialog on the real panel (MX-64)", { timeout: 20_000 }, () => {
  it("MX-64 EL-03 EL-04 EL-06 shows the cable picker and a toggle tile with a colour dot per electrode", async () => {
    const socket = await openDesk();
    const dialog = await openEcgDialog();
    const cable = within(dialog).getByRole("radiogroup", { name: "Cable" });
    expect(
      within(cable)
        .getAllByRole("radio")
        .map((radio) => radio.textContent),
    ).toEqual([
      "Nonecable disconnected",
      "3 leads3 electrodes",
      "5 leads5 electrodes",
      "12 leads10 electrodes",
    ]);
    expect(within(cable).getByRole("radio", { name: "5 leads" }).getAttribute("aria-checked")).toBe(
      "true",
    );
    expect(dialog.querySelector("select")).toBeNull();
    expect(dialog.querySelector("input[type='checkbox']")).toBeNull();
    const names = within(dialog)
      .getAllByRole("button", { pressed: true })
      .map((button) => button.getAttribute("aria-label"));
    expect(names).toEqual(["RA On", "LA On", "RL On", "LL On", "V1 On"]);
    const dots = Array.from(dialog.querySelectorAll("[data-electrode]"));
    expect(dots.map((dot) => dot.getAttribute("data-electrode"))).toEqual([
      "RA",
      "LA",
      "RL",
      "LL",
      "V",
    ]);
    expect(
      dots.every(
        (dot) =>
          dot.getAttribute("aria-hidden") === "true" ||
          dot.closest("[aria-hidden='true']") !== null,
      ),
    ).toBe(true);
    const ra = within(dialog).getByRole("button", { name: "RA On" });
    fireEvent.click(ra);
    expect(ra.getAttribute("aria-pressed")).toBe("false");
    expect(ra.getAttribute("aria-label")).toBe("RA Off");
    fireEvent.click(ra);
    expect(ra.getAttribute("aria-pressed")).toBe("true");
    expect(commandPayloads(socket)).toEqual([]);
  });

  it("MX-64 EL-05 EL-06 CR-21 groups the electrodes of each cable, explains the missing cable and offers no Connect all without one", async () => {
    await openDesk();
    const dialog = await openEcgDialog();
    const radio = (name: string): HTMLElement => within(dialog).getByRole("radio", { name });
    const groupNames = (): (string | null)[] =>
      within(dialog)
        .queryAllByRole("group")
        .map((group) => group.getAttribute("aria-label"));
    expect(groupNames()).toEqual(["Limb", "Chest"]);
    fireEvent.click(radio("12 leads"));
    expect(
      within(dialog)
        .getAllByRole("button", { pressed: true })
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual([
      "RA On",
      "LA On",
      "RL On",
      "LL On",
      "V1 On",
      "V2 On",
      "V3 On",
      "V4 On",
      "V5 On",
      "V6 On",
    ]);
    fireEvent.click(radio("3 leads"));
    expect(groupNames()).toEqual(["Limb"]);
    expect(within(dialog).queryByRole("button", { name: /^RL/u })).toBeNull();
    fireEvent.click(radio("None"));
    expect(groupNames()).toEqual([]);
    expect(within(dialog).getByText(/Without a cable there are no electrodes/u)).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Connect all" })).toBeNull();
    expect(within(dialog).queryByText("Electrodes")).toBeNull();
  });

  it("MX-64 EL-07 says which leads the pressed electrode affects", async () => {
    await openDesk();
    const dialog = await openEcgDialog();
    expect(
      within(dialog).getByText("Pick an electrode to see which leads it affects."),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "RA On" }));
    expect(within(dialog).getByText("RA affects leads I, II, aVR, aVL, aVF and V1.")).toBeTruthy();
    fireEvent.focus(within(dialog).getByRole("button", { name: "RL On" }));
    expect(
      within(dialog).getByText(
        "RL is the reference electrode and belongs to no lead. Some monitors report it when it is off, and MonitorB8 then raises no heart rate or arrhythmia alarms.",
      ),
    ).toBeTruthy();
    fireEvent.mouseEnter(within(dialog).getByRole("button", { name: "V1 On" }));
    expect(
      within(dialog).getByText(
        "A chest electrode affects only its own chest lead, if the monitor offers it.",
      ),
    ).toBeTruthy();
    expect(dialog.querySelector("[aria-live='polite']")).not.toBeNull();
  });

  it("MX-64 EL-08 EL-09 connects all, applies once with the form value and closes the dialog", async () => {
    const socket = await openDesk();
    const dialog = await openEcgDialog();
    fireEvent.click(within(dialog).getByRole("radio", { name: "12 leads" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "RA On" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "V3 On" }));
    const connectAll = within(dialog).getByRole("button", { name: "Connect all" });
    expect(connectAll.hasAttribute("disabled")).toBe(false);
    fireEvent.click(connectAll);
    expect(connectAll.hasAttribute("disabled")).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: "V3 On" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toEqual([
        {
          type: "setAttachment",
          attachment: "ecgLeads",
          value: { set: "twelveLead", off: ["V3"] },
        },
      ]);
    });
    await vi.waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("MX-64 EL-09 keeps Apply disabled while the form equals the current value, order ignored", async () => {
    const socket = await openDesk();
    socket.receive("patient:snapshot", ecgSnapshot(2, { set: "limb5", off: ["LL", "RA"] }));
    const dialog = await openEcgDialog();
    const apply = within(dialog).getByRole("button", { name: "Apply" });
    expect(apply.hasAttribute("disabled")).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: "LA On" }));
    expect(apply.hasAttribute("disabled")).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "LA Off" }));
    expect(apply.hasAttribute("disabled")).toBe(true);
  });

  it("MX-64 EL-09 disables Apply while another command is in flight and loses nothing", async () => {
    const socket = await openDesk();
    const dialog = await openEcgDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "RA On" }));
    const apply = within(dialog).getByRole("button", { name: "Apply" });
    expect(apply.hasAttribute("disabled")).toBe(false);
    socket.respondTo("instructor:command", () => undefined);
    fireEvent.click(screen.getByRole("switch", { name: "attached" }));
    await vi.waitFor(() => {
      expect(apply.hasAttribute("disabled")).toBe(true);
    });
    fireEvent.click(apply);
    expect(screen.queryByRole("dialog")).not.toBeNull();
    socket.sentOf("instructor:command").at(-1)?.acknowledge({ ok: true });
    await vi.waitFor(() => {
      expect(apply.hasAttribute("disabled")).toBe(false);
    });
    expect(within(dialog).getByRole("button", { name: "RA Off" })).toBeTruthy();
  });

  it("MX-64 EL-09 disables every ECG dialog control while not joined, and the close button works", async () => {
    const socket = await openDesk();
    const dialog = await openEcgDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "RA On" }));
    socket.simulateDisconnect("transport close");
    await vi.waitFor(() => {
      expect(within(dialog).getByRole("button", { name: "Apply" }).hasAttribute("disabled")).toBe(
        true,
      );
    });
    const controls = [
      ...within(dialog).getAllByRole("radio"),
      ...within(dialog).getAllByRole("button", { name: /^(RA|LA|RL|LL|V1) (On|Off)$/u }),
      within(dialog).getByRole("button", { name: "Connect all" }),
    ];
    expect(controls.every((control) => control.hasAttribute("disabled"))).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await vi.waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("MX-64 keeps the ECG form across new snapshots while open and applies 3 leads", async () => {
    const socket = await openDesk();
    const dialog = await openEcgDialog();
    fireEvent.click(within(dialog).getByRole("radio", { name: "3 leads" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "RA On" }));
    socket.receive("patient:snapshot", ecgSnapshot(2, { set: "none", off: [] }));
    socket.receive("patient:snapshot", ecgSnapshot(3, { set: "none", off: [] }));
    expect(
      within(dialog).getByRole("radio", { name: "3 leads" }).getAttribute("aria-checked"),
    ).toBe("true");
    expect(within(dialog).getByRole("button", { name: "RA Off" })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setAttachment",
        attachment: "ecgLeads",
        value: { set: "limb3", off: ["RA"] },
      });
    });
  });

  it("MX-64 closes the ECG dialog with 'Cancel' or × without sending", async () => {
    const socket = await openDesk();
    const dialog = await openEcgDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "LL On" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await vi.waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    const again = await openEcgDialog();
    fireEvent.click(within(again).getByRole("button", { name: "LL On" }));
    fireEvent.click(within(again).getByRole("button", { name: "Cancel" }));
    await vi.waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(commandPayloads(socket)).toEqual([]);
  });

  it("MX-64 seeds the form from the cable on now when it opens from the icon, and sends nothing", async () => {
    const socket = await openDesk();
    socket.receive("patient:snapshot", ecgSnapshot(2, { set: "twelveLead", off: ["LL"] }));
    const dialog = await openEcgDialog();
    expect(
      within(dialog).getByRole("radio", { name: "12 leads" }).getAttribute("aria-checked"),
    ).toBe("true");
    expect(within(dialog).getByRole("button", { name: "LL Off" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "RA On" })).toBeTruthy();
    expect(commandPayloads(socket)).toEqual([]);
  });

  it("MX-64 CR-21 offers the cable as four choice cards with the number of electrodes and moves with the arrow keys", async () => {
    const socket = await openDesk();
    const dialog = await openEcgDialog();
    const cards = within(dialog).getAllByRole("radio");
    expect(cards.map((card) => card.getAttribute("aria-label"))).toEqual([
      "None",
      "3 leads",
      "5 leads",
      "12 leads",
    ]);
    expect(cards.map((card) => card.querySelector("span:last-child")?.textContent)).toEqual([
      "cable disconnected",
      "3 electrodes",
      "5 electrodes",
      "10 electrodes",
    ]);
    // "Cable" is shown as a caption above the cards and names the group.
    expect(within(dialog).getByText("Cable").tagName).toBe("SPAN");
    const group = within(dialog).getByRole("radiogroup", { name: "Cable" });
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(
      within(group).getByRole("radio", { name: "12 leads" }).getAttribute("aria-checked"),
    ).toBe("true");
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setAttachment",
        attachment: "ecgLeads",
        value: { set: "twelveLead", off: [] },
      });
    });
  });

  it("MX-64 CR-21 shows the quiet Connect all and the electrodes only with a cable, and 'Cancel' beside 'Apply'", async () => {
    await openDesk();
    const dialog = await openEcgDialog();
    expect(within(dialog).getByRole("button", { name: "Connect all" })).toBeTruthy();
    expect(within(dialog).getByText("Electrodes")).toBeTruthy();
    expect(within(dialog).getByText("Tap an electrode to take it off or put it on")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("radio", { name: "None" }));
    expect(within(dialog).queryByRole("button", { name: "Connect all" })).toBeNull();
    expect(within(dialog).queryByText("Electrodes")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Apply" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeTruthy();
  });

  it("MX-64 CC-09 explains the electrodes with the lead table of the model of the controlled monitor", async () => {
    await openDesk(runState({ devices: [{ ...DEVICE, deviceId: "monitor-c3" }] }));
    const dialog = await openEcgDialog();
    fireEvent.focus(within(dialog).getByRole("button", { name: /^RA/u }));
    expect(within(dialog).getByText(/I, II, aVR, aVL, aVF and -aVR/u)).toBeTruthy();
  });
});

describe("the NIBP dialog on the real panel (MX-65)", { timeout: 20_000 }, () => {
  /** Opens the NIBP dialog from the sliders icon of NIBP. */
  async function openNibpDialog(): Promise<HTMLElement> {
    fireEvent.click(await screen.findByRole("button", { name: "Advanced: NIBP" }, TIMEOUT));
    return screen.findByRole("dialog", { name: "Blood pressure (NIBP)" });
  }

  it("MX-65 NX-01 opens from the icon of NIBP for the controlled monitor and the panel Monitor has no NIBP group", async () => {
    await openDesk();
    const dialog = await openNibpDialog();
    expect(within(dialog).getByLabelText("Next measurement fails")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Fail now" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "NIBP" })).toBeNull();
  });

  it("MX-65 NX-01 arming sends setNextNibpFailure for the controlled instance and No sends null", async () => {
    const socket = await openDesk();
    const dialog = await openNibpDialog();
    const select = within(dialog).getByLabelText("Next measurement fails");
    fireEvent.change(select, { target: { value: "motion" } });
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setNextNibpFailure",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        kind: "motion",
      });
    });
    await vi.waitFor(() => {
      expect(select instanceof HTMLSelectElement && select.disabled).toBe(false);
    });
    fireEvent.change(select, { target: { value: "none" } });
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setNextNibpFailure",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        kind: null,
      });
    });
  });

  it("MX-65 NX-01 the armed value follows the conditions and returns to No when the device consumed it", async () => {
    const socket = await openDesk();
    const dialog = await openNibpDialog();
    const select = within(dialog).getByLabelText("Next measurement fails");
    expect(select instanceof HTMLSelectElement && select.value).toBe("none");
    socket.receive("device:conditions", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      conditions: { nextNibpFailure: "airLeak" },
    });
    await vi.waitFor(() => {
      expect(select instanceof HTMLSelectElement && select.value).toBe("airLeak");
    });
    expect(
      within(dialog).getByRole("button", { name: "Cancel the failure of the next measurement" }),
    ).toBeTruthy();
    socket.receive("device:conditions", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      conditions: {},
    });
    await vi.waitFor(() => {
      expect(select instanceof HTMLSelectElement && select.value).toBe("none");
    });
    expect(within(dialog).queryByRole("button", { name: /Cancel the failure/u })).toBeNull();
  });

  it("MX-65 NX-01 Fail now follows the device status: disabled while idle, enabled while measuring, sends failNibpNow", async () => {
    const socket = await openDesk();
    const dialog = await openNibpDialog();
    const failNow = within(dialog).getByRole("button", { name: "Fail now" });
    expect(failNow.hasAttribute("disabled")).toBe(true);
    socket.receive("device:status", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      status: {
        powered: true,
        setupProfileId: "factory",
        nibp: { measuring: true, intervalMin: 5 },
      },
    });
    await vi.waitFor(() => {
      expect(failNow.hasAttribute("disabled")).toBe(false);
    });
    expect(within(dialog).getByText("Measuring…")).toBeTruthy();
    expect(within(dialog).getByText("Interval 5 min")).toBeTruthy();
    fireEvent.click(failNow);
    const small = await screen.findByRole("dialog", { name: "Fail now" });
    fireEvent.change(within(small).getByLabelText("Kind of failure"), {
      target: { value: "overpressure" },
    });
    fireEvent.click(within(small).getByRole("button", { name: "Fail" }));
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "failNibpNow",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        kind: "overpressure",
      });
    });
    socket.receive("device:status", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      status: {
        powered: true,
        setupProfileId: "factory",
        nibp: { measuring: false, intervalMin: 5 },
      },
    });
    await vi.waitFor(() => {
      expect(failNow.hasAttribute("disabled")).toBe(true);
    });
    expect(within(dialog).queryByText("Measuring…")).toBeNull();
  });

  it("MX-65 MX-68 NX-01 does not open while no monitor has joined or the panel is not joined", async () => {
    await openDesk(runState({ devices: [] }));
    const icon = await screen.findByRole("button", { name: "Advanced: NIBP" }, TIMEOUT);
    expect(icon.hasAttribute("disabled")).toBe(true);
    fireEvent.click(icon);
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();

    const socket = await openDesk();
    const enabled = await screen.findByRole("button", { name: "Advanced: NIBP" }, TIMEOUT);
    expect(enabled.hasAttribute("disabled")).toBe(false);
    socket.simulateDisconnect("transport close");
    await vi.waitFor(() => {
      expect(
        screen
          .getByRole("button", { name: "Advanced: NIBP", hidden: true })
          .hasAttribute("disabled"),
      ).toBe(true);
    });
  });
});
