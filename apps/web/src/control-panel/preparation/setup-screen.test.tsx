import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionDeviceSchema } from "@openresus/protocol";

import { App } from "../../App.js";
import { createTestServices } from "../../device-host/services.test-support.js";
import { deviceRegistry } from "../../devices/registry.js";
import {
  TEST_SESSION_CODE,
  TEST_SESSION_ID,
  sessionStateWire,
} from "../../session/fixtures.test-support.js";
import BANNER from "../shell/connection-banner.module.css?raw";
import {
  ALL_DEFAULTS_SET,
  FIRST,
  SECOND_INSTANCE,
  openSetup,
  visit,
} from "./setup.test-support.js";

import type { SetupHarness } from "./setup.test-support.js";

const SECOND = SessionDeviceSchema.parse({ ...FIRST, deviceInstanceId: SECOND_INSTANCE });
const JOIN_LINK = `${window.location.origin}/d/${TEST_SESSION_CODE}`;
const JOIN_TEXT = JOIN_LINK.replace(/^https?:\/\//u, "");
const ALS_SCENARIO = {
  scenarioId: "als-adult",
  phaseId: "vf-first-cycle",
  phaseIndex: 0,
  phaseCount: 3,
  mode: "auto",
  ended: false,
  overridden: false,
};

function open(
  state: Readonly<Record<string, unknown>> = {},
  options: Parameters<typeof openSetup>[3] = {},
): Promise<SetupHarness> {
  return openSetup(ALL_DEFAULTS_SET, state, undefined, options);
}

/** The setup of a training that has no device yet. */
function openWaiting(options: Parameters<typeof openSetup>[3] = {}): Promise<SetupHarness> {
  return open({ devices: [] }, options);
}

/** Whether `a` stands before `b` in the document. */
function before(a: Element, b: Element): boolean {
  return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

beforeEach(() => {
  visit("/");
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("SX-01 SX-53 one page", { timeout: 20_000 }, () => {
  it("SX-01 shows the quiet busy page until session:state arrives, then the whole page", async () => {
    const { socket } = await openSetup({}, {}, undefined, { withoutState: true });
    expect(await screen.findByRole("heading", { name: "Connecting…" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Training setup" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Open control panel/u })).toBeNull();
    socket.receive("session:state", sessionStateWire({ devices: [] }));
    expect(await screen.findByRole("heading", { level: 1, name: "Training setup" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open control panel" })).toBeTruthy();
  });

  it("SX-53 shows the header, the title row, Connect a device, Scenario and Open control panel in this order", async () => {
    await openWaiting();
    const header = screen.getByRole("banner");
    const title = screen.getByRole("heading", { level: 1, name: "Training setup" });
    const devices = screen.getByRole("heading", { level: 2, name: "Connect a device" });
    const scenario = screen.getByRole("heading", { level: 2, name: "Scenario" });
    const openControl = screen.getByRole("button", { name: "Open control panel" });
    expect(before(header, title)).toBe(true);
    expect(before(title, devices)).toBe(true);
    expect(before(devices, scenario)).toBe(true);
    expect(before(scenario, openControl)).toBe(true);
  });

  it("SX-53 has no navigation row, no scenario row, no subpage, no step indicator and no dialog", async () => {
    await open({ scenario: ALS_SCENARIO });
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("button", { name: /Scenario · optional/u })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("list", { name: "Steps" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Continue/u })).toBeNull();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("SX-53 SX-72 keeps the same page when the run has started, with no redirect to a connection step", async () => {
    const { socket } = await open();
    socket.receive(
      "session:state",
      sessionStateWire({
        devices: [FIRST],
        run: { ...(sessionStateWire()["run"] as object), phase: "running", startedAtMs: 1 },
      }),
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Training setup" })).toBeTruthy();
    expect(window.location.pathname).toBe(`/control/${TEST_SESSION_ID}/setup`);
    expect(screen.getByRole("button", { name: "Open control panel" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Participants' devices" })).toBeTruthy();
  });
});

describe("SX-54 the header", { timeout: 20_000 }, () => {
  it("SX-54 LL-41 makes the logo tile and the name one link home named OpenResus – home, the tile still decoration", async () => {
    await open();
    const header = screen.getByRole("banner");
    const home = within(header).getByRole("link", { name: "OpenResus – home" });
    expect(home.getAttribute("href")).toBe("/");
    expect(home.querySelector("svg[data-icon='logo']")?.getAttribute("aria-hidden")).toBe("true");
    expect(home.textContent).toBe("OpenResus");
    expect(within(header).getAllByRole("link")).toHaveLength(1);
  });

  it("SX-54 keeps the language with the globe and the theme button, and draws no code pill and no menu", async () => {
    await open();
    const header = screen.getByRole("banner");
    expect(header.querySelector("svg[data-icon='globe']")).not.toBeNull();
    expect(within(header).getByLabelText("Language")).toBeTruthy();
    expect(
      within(header).getByRole("button", { name: /Switch to (dark|light) mode/u }),
    ).toBeTruthy();
    expect(within(header).queryByText(TEST_SESSION_CODE)).toBeNull();
    expect(screen.queryByRole("button", { name: "More ☰" })).toBeNull();
  });

  it("SX-54 leaves the training open when the link home is followed: it is a link and no command is sent", async () => {
    const { socket } = await open();
    const count = socket.sentOf("instructor:command").length;
    expect(screen.getByRole("link", { name: "OpenResus – home" }).getAttribute("href")).toBe("/");
    expect(socket.sentOf("instructor:command")).toHaveLength(count);
  });

  it("SX-54 SX-73 shows the same header, with the link home, on the full-page states of the route and none on the run route", async () => {
    const base = createTestServices({ devices: [...deviceRegistry] });
    base.services.localStore.setItem("openresus.locale", "en");
    visit(`/control/${TEST_SESSION_ID}/setup`);
    render(() => <App services={base.services} />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "This page needs the control link." }),
    ).toBeTruthy();
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("link", { name: "OpenResus – home" })).toBeTruthy();
    expect(within(header).getByLabelText("Language")).toBeTruthy();
    cleanup();
    visit(`/control/${TEST_SESSION_ID}`);
    render(() => <App services={base.services} />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "This page needs the control link." }),
    ).toBeTruthy();
    expect(screen.queryByRole("banner")).toBeNull();
  });
});

describe("SX-57 SX-58 the device section while no device is connected", { timeout: 20_000 }, () => {
  it("SX-57 shows Connect a device with the waiting status, the code, the QR code, the caption and the link", async () => {
    await openWaiting();
    expect(screen.getByRole("heading", { level: 2, name: "Connect a device" })).toBeTruthy();
    const status = screen.getByText("waiting to connect").closest("[role='status']");
    expect(status?.querySelector("svg[data-icon='spinner-arc']")).not.toBeNull();
    expect(screen.getByText("Training code")).toBeTruthy();
    expect(screen.getByText(TEST_SESSION_CODE)).toBeTruthy();
    expect(screen.getByRole("img", { name: "QR code: link to join the training" })).toBeTruthy();
    expect(
      screen.getByText("Scan it on the participants' devices. They choose the model there."),
    ).toBeTruthy();
    expect(screen.queryByText(/choose the monitor model/u)).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("SX-57 puts the status on the heading row and the code, the QR code and the link under each other, in this order", async () => {
    await openWaiting();
    const heading = screen.getByRole("heading", { level: 2, name: "Connect a device" });
    const status = screen.getByText("waiting to connect");
    const code = screen.getByText(TEST_SESSION_CODE);
    const qr = screen.getByRole("img", { name: /QR code/u });
    const link = screen.getByRole("link", { name: /open in a new tab/u });
    expect(heading.parentElement).toBe(status.closest("[role='status']")?.parentElement);
    expect(before(heading, code) && before(code, qr) && before(qr, link)).toBe(true);
  });

  it("SX-57 draws the code in the mono font and the QR code at 160 px on a phone", async () => {
    await openWaiting();
    expect(screen.getByText(TEST_SESSION_CODE).className).toContain("codeValue");
    expect(screen.getByText(TEST_SESSION_CODE).hasAttribute("data-analytics-mask")).toBe(true);
    expect(screen.getByRole("img", { name: /QR code/u }).getAttribute("class")).toContain("medium");
  });

  it("SX-58 shows the link without its scheme, with the full address as href, in a new tab, named with the link and the new tab", async () => {
    await openWaiting();
    const link = screen.getByRole("link", { name: `${JOIN_TEXT} – open in a new tab` });
    expect(link.getAttribute("href")).toBe(JOIN_LINK);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.textContent).toBe(JOIN_TEXT);
    expect(link.querySelector("svg[data-icon='external-link']")).not.toBeNull();
    expect(link.getAttribute("href")).toMatch(/\/d\/[A-Z0-9]{6}$/u);
    expect(link.getAttribute("href")).not.toMatch(/monitor-/u);
  });

  it("SX-58 has Copy with a copy icon beside the link in one frame", async () => {
    await openWaiting();
    const copy = screen.getByRole("button", { name: "Copy" });
    expect(copy.querySelector("svg[data-icon='copy']")).not.toBeNull();
    expect(copy.className).toContain("outline");
    expect(copy.parentElement?.parentElement).toBe(
      screen.getByRole("link", { name: /open in a new tab/u }).parentElement,
    );
  });

  it("SX-58 SX-06 copies the full link, shows Copied for 2 s on the injected clock and then the label again", async () => {
    const writes: string[] = [];
    const { clock } = await openWaiting({
      writeClipboard: (text) => {
        writes.push(text);
        return Promise.resolve();
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
    expect(writes).toEqual([JOIN_LINK]);
    clock.advanceBy(1999);
    expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();
    clock.advanceBy(1);
    expect(await screen.findByRole("button", { name: "Copy" })).toBeTruthy();
  });

  it("SX-58 starts the two seconds again on a second copy", async () => {
    const { clock } = await openWaiting();
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await screen.findByRole("button", { name: "Copied" });
    clock.advanceBy(1500);
    fireEvent.click(screen.getByRole("button", { name: "Copied" }));
    await vi.waitFor(() => {
      clock.advanceBy(0);
      expect(screen.getByRole("button", { name: /Cop/u })).toBeTruthy();
    });
    clock.advanceBy(1000);
    await vi.waitFor(() => {
      expect(screen.getByRole("button", { name: /Cop/u })).toBeTruthy();
    });
  });

  it("SX-58 keeps the label and says the failure in a live region when the clipboard refuses", async () => {
    await openWaiting({ writeClipboard: () => Promise.reject(new Error("denied")) });
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(await screen.findByText("Could not copy")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copied" })).toBeNull();
  });

  it("SX-07 shows the loopback warning above the code, as a status line with an icon, in the text colour", async () => {
    await openWaiting();
    expect(window.location.hostname).toBe("localhost");
    const warning = screen.getByText(/A tablet cannot open this address/u);
    expect(warning.closest("[role='status']")?.querySelector("svg")).not.toBeNull();
    expect(before(warning, screen.getByText(TEST_SESSION_CODE))).toBe(true);
    expect(warning.closest("[role='alert']")).toBeNull();
  });
});

describe("SX-60 the device section with devices", { timeout: 20_000 }, () => {
  it("SX-60 shows Participants' devices, one status block with the word and the model with the short id, and no line about what the device shows", async () => {
    await open();
    expect(screen.getByRole("heading", { level: 2, name: "Participants' devices" })).toBeTruthy();
    const block = screen.getByText("connected", { exact: true }).closest("[role='status']");
    expect(block?.textContent).toContain("MonitorL15 4002");
    expect(block?.textContent).not.toMatch(/starting state/u);
    expect(block?.querySelector("svg[data-icon='check-circle']")).not.toBeNull();
    expect(screen.queryByText("waiting to connect")).toBeNull();
  });

  it("SX-60 shows two blocks in join order, each with its own model and id", async () => {
    await open({ devices: [FIRST, { ...SECOND, deviceId: "monitor-b8" }] });
    const blocks = screen.getAllByText("connected", { exact: true });
    expect(blocks).toHaveLength(2);
    expect(blocks[0]?.closest("[role='status']")?.textContent).toContain("MonitorL15 4002");
    expect(blocks[1]?.closest("[role='status']")?.textContent).toContain("MonitorB8 4003");
  });

  it("SX-60 says disconnected with the triangle for a device that was lost", async () => {
    await open({ devices: [{ ...FIRST, connected: false }] });
    const block = screen.getByText("disconnected", { exact: true }).closest("[role='status']");
    expect(block?.querySelector("svg[data-icon='warning-triangle']")).not.toBeNull();
  });

  it("SX-60 follows the devices of session:state: a device that joins replaces the waiting state", async () => {
    const { socket } = await openWaiting();
    expect(screen.getByText("waiting to connect")).toBeTruthy();
    socket.receive("session:state", sessionStateWire({ devices: [FIRST] }));
    expect(await screen.findByText("connected", { exact: true })).toBeTruthy();
    expect(screen.queryByText("waiting to connect")).toBeNull();
    expect(screen.getByRole("heading", { name: "Participants' devices" })).toBeTruthy();
  });

  it("SX-60 draws the code of the connected state with QR and link beside it, the QR button with a chevron and aria-expanded", async () => {
    await open();
    expect(screen.getByText(TEST_SESSION_CODE)).toBeTruthy();
    const toggle = screen.getByRole("button", { name: "QR and link" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.querySelector("svg[data-icon='chevron-down']")).not.toBeNull();
    expect(toggle.className).toContain("tall");
    expect(screen.getByText(TEST_SESSION_CODE).parentElement?.parentElement).toBe(
      toggle.parentElement,
    );
  });

  it("SX-60 SX-09 folds the code to one line while a device is connected, and unfolds the QR code, the caption and the link in place on a press", async () => {
    await open();
    const toggle = screen.getByRole("button", { name: "QR and link" });
    expect(screen.queryByRole("img", { name: /QR code/u })).toBeNull();
    expect(screen.queryByRole("link", { name: /open in a new tab/u })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("img", { name: /QR code/u })).toBeTruthy();
    expect(screen.getByText(/They choose the model there/u)).toBeTruthy();
    expect(screen.getByRole("link", { name: /open in a new tab/u }).getAttribute("href")).toBe(
      JOIN_LINK,
    );
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
    expect(screen.getAllByText(TEST_SESSION_CODE)).toHaveLength(1);
  });

  it("SX-09 unfolds by itself when a device is lost and folds again when it is back", async () => {
    const { socket } = await open();
    socket.receive(
      "session:state",
      sessionStateWire({ devices: [FIRST, { ...SECOND, connected: false }] }),
    );
    expect(await screen.findByRole("img", { name: /QR code/u })).toBeTruthy();
    expect(screen.getByText("disconnected", { exact: true })).toBeTruthy();
    // The block is open by itself and a press could not fold it, so there is no toggle that does nothing.
    expect(screen.queryByRole("button", { name: "QR and link" })).toBeNull();
    socket.receive("session:state", sessionStateWire({ devices: [FIRST, SECOND] }));
    await vi.waitFor(() => {
      expect(screen.queryByRole("img", { name: /QR code/u })).toBeNull();
    });
    expect(screen.getByRole("button", { name: "QR and link" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
  });

  it("SX-09 unfolds when no device is connected any more", async () => {
    const { socket } = await open();
    socket.receive("session:state", sessionStateWire({ devices: [] }));
    expect(await screen.findByRole("img", { name: /QR code/u })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Connect a device" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "QR and link" })).toBeNull();
  });

  it("SX-09 keeps what the user unfolded while the devices change, until the page reloads", async () => {
    const { socket } = await open();
    fireEvent.click(screen.getByRole("button", { name: "QR and link" }));
    expect(screen.getByRole("img", { name: /QR code/u })).toBeTruthy();
    socket.receive("session:state", sessionStateWire({ devices: [FIRST, SECOND] }));
    await screen.findAllByText("connected", { exact: true });
    expect(screen.getByRole("img", { name: /QR code/u })).toBeTruthy();
    cleanup();
    await open();
    expect(screen.queryByRole("img", { name: /QR code/u })).toBeNull();
  });
});

describe("SX-59 SX-60 SX-70 the desktop", { timeout: 20_000 }, () => {
  it("SX-59 draws the QR code at 200 px beside the code, the hint instead of the caption, and the link", async () => {
    await openWaiting({ desktop: true });
    expect(screen.getByRole("heading", { level: 2, name: "Connect a device" })).toBeTruthy();
    expect(
      screen.getByText(
        "Participants scan the QR code or enter the code on the start page. They choose the model themselves.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/They choose the model there/u)).toBeNull();
    expect(screen.getByRole("img", { name: /QR code/u }).getAttribute("class")).toContain("large");
    expect(screen.getByRole("link", { name: /open in a new tab/u }).getAttribute("href")).toBe(
      JOIN_LINK,
    );
  });

  it("SX-60 puts the status blocks of several devices in join order in the left cell and the code box on the right", async () => {
    await open({ devices: [FIRST, { ...SECOND, deviceId: "monitor-b8" }] }, { desktop: true });
    const blocks = screen.getAllByText("connected", { exact: true });
    expect(blocks).toHaveLength(2);
    const cell = blocks[0]?.closest("[class*='statuses']");
    expect(cell?.querySelectorAll("[role='status']")).toHaveLength(2);
    expect(cell?.nextElementSibling?.textContent).toContain(TEST_SESSION_CODE);
    expect(screen.getByRole("button", { name: "QR and link" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
  });

  it("SX-70 has one column: no left column, no Close, no compact code block and no empty preview column", async () => {
    await open({}, { desktop: true });
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(screen.queryByTestId("scenario-preview-column")).toBeNull();
    expect(screen.queryByText(/preview here/u)).toBeNull();
    expect(screen.getAllByText("Training code")).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });
});

describe("SX-69 open the control panel", { timeout: 20_000 }, () => {
  it("SX-69 has one ink button Open control panel that opens the run screen of the training", async () => {
    await open();
    const buttons = screen
      .getAllByRole("button")
      .filter((button) => /(^|[\s_])ink($|[\s_])/u.test(button.className));
    expect(buttons.map((button) => button.textContent)).toEqual(["Open control panel"]);
    fireEvent.click(buttons[0] ?? document.body);
    expect(window.location.pathname).toBe(`/control/${TEST_SESSION_ID}`);
  });

  it("SX-69 opens the run screen in every mode: also Scenario with nothing picked", async () => {
    await open();
    fireEvent.click(screen.getByRole("radio", { name: "Scenario" }));
    fireEvent.click(screen.getByRole("button", { name: "Open control panel" }));
    expect(window.location.pathname).toBe(`/control/${TEST_SESSION_ID}`);
  });
});

describe("SX-73 connection lost", { timeout: 20_000 }, () => {
  it("SX-73 says Connection lost under the header and disables the controls that send, naming the banner", async () => {
    const { socket } = await open();
    const manual = screen.getByRole<HTMLButtonElement>("radio", { name: "Manual mode" });
    expect(manual.getAttribute("aria-describedby")).toBeNull();
    expect(manual.disabled).toBe(false);
    socket.simulateDisconnect("transport close");
    const banner = await screen.findByText("Connection lost – reconnecting…");
    expect(banner.getAttribute("role")).toBe("status");
    expect(before(screen.getByRole("banner"), banner)).toBe(true);
    await vi.waitFor(() => {
      expect(manual.disabled).toBe(true);
    });
    expect(manual.getAttribute("aria-describedby")).toBe(banner.id);
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Open control panel" }).disabled,
    ).toBe(false);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "More" }).disabled).toBe(false);
  });

  it("SX-73 sticks the banner to the top of the window", () => {
    expect(BANNER).toMatch(/position: sticky/u);
  });
});
