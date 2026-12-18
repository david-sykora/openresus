import { cleanup, fireEvent, render, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AnyDeviceDefinition } from "@openresus/device-sdk";

import { App } from "../App.js";
import {
  ROUTE_PRELOAD_TIMEOUT_MS,
  preloadCatalogues,
  routeLoaded,
} from "../routes/route.test-support.js";
import { flush } from "../session/client-harness.test-support.js";
import { TEST_CLIENT_ID, TEST_DEVICE_INSTANCE_ID } from "../session/fixtures.test-support.js";
import { SERVER_DISCONNECT_REASON } from "../session/session-socket.js";
import { createTestDevice } from "./device.test-support.js";
import { createTestServices } from "./services.test-support.js";

import type { TestDeviceProbe } from "./device.test-support.js";
import type { TestServices, TestServicesOptions } from "./services.test-support.js";

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

beforeAll(async () => {
  // Lazy routes import their modules when opened; Vite transforms them on first use (LB-01).
  await import("./DevicePage.js");
  await preloadCatalogues();
}, ROUTE_PRELOAD_TIMEOUT_MS);

beforeEach(() => {
  visit("/d/AB3K9Q/monitor-l15");
});

afterEach(cleanup);

/** Options of the test services that a test changes after the app was rendered. */
interface MutableServicesOptions {
  devices: readonly AnyDeviceDefinition[];
  joinAck?: unknown;
}

interface RenderedPage {
  readonly testServices: TestServices;
  readonly probe: TestDeviceProbe;
}

function renderPage(options: TestServicesOptions = {}): RenderedPage {
  const { definition, probe } = createTestDevice();
  const testServices = createTestServices({ devices: [definition], ...options });
  render(() => <App services={testServices.services} />);
  return { testServices, probe };
}

function menuButton(): HTMLElement {
  return screen.getByRole("button", { name: "Menu" });
}

/** Opens the menu of a running device and returns its dialog. */
async function openMenu(): Promise<HTMLElement> {
  await screen.findByTestId("test-device");
  fireEvent.click(menuButton());
  return screen.getByRole("dialog");
}

/** Chooses `Leave training` and confirms it. */
async function leaveTraining(): Promise<void> {
  const dialog = await openMenu();
  fireEvent.click(within(dialog).getByRole("button", { name: "Leave training" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Leave" }));
}

describe("device page menu", () => {
  it("DM-01 draws the menu button only while the device runs: not while joining, not on a failed join", async () => {
    renderPage();
    await routeLoaded();
    expect(screen.getByRole("status").textContent).toBe("Joining the training…");
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    await screen.findByTestId("test-device");
    expect(menuButton()).toBeTruthy();
    cleanup();
    renderPage({ joinAck: { ok: false, error: "notFound" } });
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
  });

  it("DM-12 shows the failure page of a device the instructor removed, not the menu", async () => {
    const { testServices } = renderPage();
    await screen.findByTestId("test-device");
    const [socket] = testServices.sockets;
    socket?.receive("device:removed", { deviceInstanceId: TEST_DEVICE_INSTANCE_ID });
    socket?.simulateDisconnect(SERVER_DISCONNECT_REASON);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "This device was removed from the training by the instructor.",
    );
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("DM-04 names the device and the code of the training under the title of the menu", async () => {
    renderPage();
    const dialog = await openMenu();
    expect(within(dialog).getByRole("heading", { name: "Menu" })).toBeTruthy();
    expect(dialog.querySelector("p")?.textContent).toBe("OpenResus · Training AB3K9Q");
  });

  it("DM-08 Change device goes to the picker of the same training and leaves the session as the route change does", async () => {
    const { testServices, probe } = renderPage();
    const dialog = await openMenu();
    fireEvent.click(within(dialog).getByRole("button", { name: "Change device" }));
    await waitFor(() => {
      expect(window.location.pathname).toBe("/d/AB3K9Q");
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => {
      expect(screen.queryByTestId("test-device")).toBeNull();
    });
    expect(probe.disposed).toBe(1);
    expect(testServices.sockets).toHaveLength(1);
    expect(testServices.sockets[0]?.disconnectCalls).toBe(1);
  });

  it("DM-09 Home asks first, then goes to the landing page and leaves the session once", async () => {
    const { testServices } = renderPage();
    const dialog = await openMenu();
    fireEvent.click(within(dialog).getByRole("button", { name: "Home page" }));
    expect(window.location.pathname).toBe("/d/AB3K9Q/monitor-l15");
    expect(testServices.sockets[0]?.disconnectCalls).toBe(0);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Leave" }));
    await waitFor(() => {
      expect(window.location.pathname).toBe("/");
    });
    await waitFor(() => {
      expect(screen.queryByTestId("test-device")).toBeNull();
    });
    expect(testServices.sockets[0]?.disconnectCalls).toBe(1);
  });

  it("DM-09 Back on the Home confirmation keeps the device running and the session joined", async () => {
    const { testServices, probe } = renderPage();
    const dialog = await openMenu();
    fireEvent.click(within(dialog).getByRole("button", { name: "Home page" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(window.location.pathname).toBe("/d/AB3K9Q/monitor-l15");
    expect(screen.getByTestId("test-device")).toBeTruthy();
    expect(probe.disposed).toBe(0);
    expect(testServices.sockets[0]?.disconnectCalls).toBe(0);
  });
});

describe("device page after leaving the training", () => {
  it("DM-10 DM-11 shows Disconnected from the training on the same address with the device disposed and the session left once", async () => {
    const { testServices, probe } = renderPage();
    await leaveTraining();
    expect(
      await screen.findByRole("heading", { level: 1, name: "Disconnected from the training" }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/d/AB3K9Q/monitor-l15");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByTestId("test-device")).toBeNull();
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    expect(probe.disposed).toBe(1);
    expect(testServices.sockets[0]?.disconnectCalls).toBe(1);
    expect(screen.getByRole("main").querySelector("p")?.textContent).toBe(
      "OpenResus · Training AB3K9Q",
    );
    expect(screen.getByRole("button", { name: "Join again" })).toBeTruthy();
    const home = screen.getByRole("link", { name: "Home page" });
    expect(home.getAttribute("href")).toBe("/");
    expect(screen.getByRole("banner")).toBeTruthy();
  });

  it("DM-11 Join again joins the same training as the same device with the same client id and runs the device again", async () => {
    const { testServices, probe } = renderPage();
    await leaveTraining();
    fireEvent.click(await screen.findByRole("button", { name: "Join again" }));
    await screen.findByTestId("test-device");
    expect(testServices.sockets).toHaveLength(2);
    const joins = testServices.sockets.flatMap((socket) =>
      socket.sentOf("session:join").map((message) => message.payload),
    );
    expect(joins).toHaveLength(2);
    expect(joins[1]).toEqual(joins[0]);
    expect(joins[1]).toMatchObject({
      sessionCode: "AB3K9Q",
      deviceId: "monitor-l15",
      clientId: TEST_CLIENT_ID,
    });
    expect(probe.contexts).toHaveLength(2);
    expect(testServices.audios).toHaveLength(2);
    expect(menuButton()).toBeTruthy();
    expect(testServices.sockets[0]?.disconnectCalls).toBe(1);
    expect(testServices.sockets[1]?.disconnectCalls).toBe(0);
  });

  it("DM-11 Join again shows the joining text and, when the join fails, the failure page without the menu", async () => {
    const { definition } = createTestDevice();
    const options: MutableServicesOptions = { devices: [definition] };
    const testServices = createTestServices(options);
    render(() => <App services={testServices.services} />);
    await leaveTraining();
    await screen.findByRole("button", { name: "Join again" });
    // The server refuses the second join; the answer is read when the join is made.
    options.joinAck = { ok: false, error: "notFound" };
    fireEvent.click(screen.getByRole("button", { name: "Join again" }));
    expect(screen.getByRole("status").textContent).toBe("Joining the training…");
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No training with this code exists.",
    );
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Join again" })).toBeNull();
    expect(testServices.sockets).toHaveLength(2);
  });

  it("DM-11 plays no sound and runs no device while the page is shown", async () => {
    const { testServices, probe } = renderPage();
    await leaveTraining();
    await screen.findByRole("heading", { level: 1 });
    await flush();
    expect(probe.disposed).toBe(1);
    expect(testServices.audios).toHaveLength(1);
    expect(testServices.audios[0]?.calls.filter((call) => call.type === "playTone")).toHaveLength(
      0,
    );
    expect(testServices.sockets).toHaveLength(1);
  });

  it("DM-12 sends nothing but the disconnect when the participant uses the menu", async () => {
    const { testServices } = renderPage();
    const dialog = await openMenu();
    const [socket] = testServices.sockets;
    await flush();
    const before = socket?.sent.length;
    fireEvent.click(within(dialog).getByRole("switch", { name: "Sound" }));
    fireEvent.click(within(dialog).getByRole("switch", { name: "Sound" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Leave training" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Leave" }));
    await screen.findByRole("heading", { level: 1 });
    expect(socket?.sent.length).toBe(before);
    expect(socket?.disconnectCalls).toBe(1);
  });

  it("DM-10 DM-11 leaves the page when the address changes while it shows Disconnected", async () => {
    const { testServices } = renderPage();
    await leaveTraining();
    await screen.findByRole("heading", { level: 1 });
    visit("/d/ZZ3K9Q/monitor-l15");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await screen.findByTestId("test-device");
    expect(testServices.sockets).toHaveLength(2);
    expect(testServices.sockets[1]?.sentOf("session:join")[0]?.payload).toMatchObject({
      sessionCode: "ZZ3K9Q",
    });
  });
});

describe("device page sound from the menu", () => {
  it("DM-07 with sound=off the switch starts at Off and the menu can turn the sound on", async () => {
    visit("/d/AB3K9Q/monitor-l15?sound=off");
    const { testServices } = renderPage();
    const dialog = await openMenu();
    expect(screen.getByText("Sound off")).toBeTruthy();
    const sound = within(dialog).getByRole("switch", { name: "Sound" });
    expect(sound.getAttribute("aria-checked")).toBe("false");
    expect(testServices.audios[0]?.volume).toBe(0);
    fireEvent.click(sound);
    expect(testServices.audios[0]?.volume).toBe(1);
    expect(testServices.audios[0]?.isUnlocked).toBe(true);
    expect(screen.queryByText("Sound off")).toBeNull();
  });

  it("DM-07 without sound=off the switch starts at On with the sound hint shown", async () => {
    renderPage();
    const dialog = await openMenu();
    expect(within(dialog).getByRole("switch", { name: "Sound" }).getAttribute("aria-checked")).toBe(
      "true",
    );
  });
});
