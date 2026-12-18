import { cleanup, fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { DEVICE_REMOVED_MESSAGE, PROTOCOL_VERSION } from "@openresus/protocol";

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

import type { TestDeviceOptions, TestDeviceProbe } from "./device.test-support.js";
import type { TestServices, TestServicesOptions } from "./services.test-support.js";

const translator = createTranslator({ locale: "en", catalogues });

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

interface RenderedPage {
  readonly testServices: TestServices;
  readonly probe: TestDeviceProbe;
}

function renderPage(
  options: TestServicesOptions = {},
  deviceOptions: TestDeviceOptions = {},
): RenderedPage {
  const { definition, probe } = createTestDevice(deviceOptions);
  const testServices = createTestServices({ devices: [definition], ...options });
  render(() => <App services={testServices.services} />);
  return { testServices, probe };
}

async function alertText(): Promise<string | null> {
  return (await screen.findByRole("alert")).textContent;
}

describe("device page", () => {
  it("shows a joining message until the join is answered", async () => {
    renderPage();
    await routeLoaded();
    expect(screen.getByRole("status").textContent).toBe(translator.t("common.deviceHost.joining"));
  });

  it("joins the session and runs the device inside the fixed stage", async () => {
    const { testServices, probe } = renderPage();
    const view = await screen.findByTestId("test-device");
    expect(view.closest("[data-testid='fixed-stage']")).not.toBeNull();
    expect(probe.contexts).toHaveLength(1);
    const [socket] = testServices.sockets;
    expect(socket?.sentOf("session:join").map((message) => message.payload)).toEqual([
      {
        sessionCode: "AB3K9Q",
        role: "device",
        deviceId: "monitor-l15",
        clientId: TEST_CLIENT_ID,
        protocolVersion: PROTOCOL_VERSION,
      },
    ]);
    expect(testServices.sockets).toHaveLength(1);
  });

  it("OQ-276 runs the setup profile of the query parameter profile", async () => {
    visit("/d/AB3K9Q/monitor-l15?profile=czech");
    const { probe } = renderPage();
    await screen.findByTestId("test-device");
    expect(probe.contexts[0]?.setup).toEqual({ language: "cs" });
  });

  it("OQ-276 runs the factory profile when the query parameter profile is empty", async () => {
    visit("/d/AB3K9Q/monitor-l15?profile=");
    const { probe } = renderPage();
    await screen.findByTestId("test-device");
    expect(probe.contexts[0]?.setup).toEqual({ language: "en" });
  });

  it("OQ-276 shows the start error for a profile the device does not have", async () => {
    visit("/d/AB3K9Q/monitor-l15?profile=missing");
    renderPage();
    expect(await alertText()).toBe(translator.t("common.deviceHost.error.startFailed"));
  });

  it("gives the device one audio service on the session clock", async () => {
    const { testServices, probe } = renderPage();
    await screen.findByTestId("test-device");
    expect(testServices.audios).toHaveLength(1);
    expect(probe.contexts[0]?.audio).toBe(testServices.audios[0]);
  });

  it("disposes the device and leaves the session when the page is left", async () => {
    const { testServices, probe } = renderPage();
    await screen.findByTestId("test-device");
    cleanup();
    expect(probe.disposed).toBe(1);
    expect(testServices.sockets[0]?.disconnectCalls).toBe(1);
  });

  it("L15-SND-005 OQ-205 shows the sound hint beside the device and unlocks audio on the first click", async () => {
    const { testServices } = renderPage();
    await screen.findByTestId("test-device");
    const hint = translator.t("common.deviceHost.audioHint");
    expect(screen.getByText(hint).closest("[data-testid='fixed-stage']")).toBeNull();
    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(testServices.audios[0]?.isUnlocked).toBe(true);
    });
    expect(screen.queryByText(hint)).toBeNull();
  });

  it("shows a translated error when the session refuses the join", async () => {
    renderPage({ joinAck: { ok: false, error: "notFound" } });
    expect(await alertText()).toBe(translator.t("common.deviceHost.error.notFound"));
    expect(screen.queryByTestId("test-device")).toBeNull();
  });

  it("shows a translated error when the join is not allowed or the session is full", async () => {
    renderPage({ joinAck: { ok: false, error: "unauthorized" } });
    expect(await alertText()).toBe(translator.t("common.deviceHost.error.deviceNotAllowed"));
    cleanup();
    renderPage({ joinAck: { ok: false, error: "conflict" } });
    expect(await alertText()).toBe(translator.t("common.deviceHost.error.sessionFull"));
  });

  it("MP-08 says the scenario cannot run on the device when the join is refused with scenarioNeedsMonitor, with a way back to the picker", async () => {
    renderPage({ joinAck: { ok: false, error: "scenarioNeedsMonitor" } });

    expect(await alertText()).toBe(translator.t("common.deviceHost.error.scenarioNeedsMonitor"));
    const back = screen.getByRole("link", {
      name: translator.t("common.deviceHost.error.chooseAnother"),
    });
    expect(back.getAttribute("href")).toBe("/d/AB3K9Q");
    expect(screen.queryByTestId("test-device")).toBeNull();
  });

  it("MP-08 offers no way back for the other refusals", async () => {
    renderPage({ joinAck: { ok: false, error: "notFound" } });

    await alertText();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says that the instructor removed the device and does not try to join again", async () => {
    const { testServices } = renderPage({
      joinAck: { ok: false, error: "conflict", message: DEVICE_REMOVED_MESSAGE },
    });

    expect(await alertText()).toBe(translator.t("common.deviceHost.error.removed"));
    await flush();
    expect(screen.queryByTestId("test-device")).toBeNull();
    expect(testServices.sockets).toHaveLength(1);
    expect(testServices.sockets[0]?.sentOf("session:join")).toHaveLength(1);
    expect(testServices.sockets[0]?.connectCalls).toBe(1);
  });

  it("replaces a running device by the removal message when the instructor removes it", async () => {
    const { testServices, probe } = renderPage();
    await screen.findByTestId("test-device");
    const [socket] = testServices.sockets;

    socket?.receive("device:removed", { deviceInstanceId: TEST_DEVICE_INSTANCE_ID });
    socket?.simulateDisconnect(SERVER_DISCONNECT_REASON);

    expect(await alertText()).toBe(translator.t("common.deviceHost.error.removed"));
    await flush();
    expect(screen.queryByTestId("test-device")).toBeNull();
    expect(probe.disposed).toBe(1);
    expect(testServices.sockets).toHaveLength(1);
    expect(socket?.sentOf("session:join")).toHaveLength(1);
    expect(socket?.connectCalls).toBe(1);
  });

  it("shows the unavailable error for a join acknowledgement that breaks the protocol", async () => {
    const { testServices } = renderPage({ joinAck: { ok: true } });
    expect(await alertText()).toBe(translator.t("common.deviceHost.error.unavailable"));
    await flush();
    expect(testServices.logger.entries.map((entry) => entry.message)).toContain(
      "Dropped an invalid payload",
    );
  });

  it("shows an error for a code of the wrong shape without connecting", async () => {
    visit("/d/nope/monitor-l15");
    const { testServices } = renderPage();
    expect(await alertText()).toBe(translator.t("common.deviceHost.error.invalidCode"));
    expect(testServices.sockets).toHaveLength(0);
  });

  it("shows an error for a device the app does not have without connecting", async () => {
    visit("/d/AB3K9Q/unknown-device");
    const { testServices } = renderPage();
    expect(await alertText()).toBe(
      translator.t("common.deviceHost.error.unknownDevice", { deviceId: "unknown-device" }),
    );
    expect(testServices.sockets).toHaveLength(0);
  });

  it("shows an error for a device that no registry entry matches", async () => {
    const testServices = createTestServices();
    render(() => <App services={testServices.services} />);
    expect(await alertText()).toBe(
      translator.t("common.deviceHost.error.unknownDevice", { deviceId: "monitor-l15" }),
    );
  });

  it("PR-07 keeps a device opened with sound=off silent", async () => {
    visit("/d/AB3K9Q/monitor-l15?sound=off");
    const { testServices } = renderPage();
    expect(await screen.findByText("Sound off")).toBeTruthy();
    expect(screen.queryByText(translator.t("common.deviceHost.audioHint"))).toBeNull();
    expect(testServices.audios[0]?.volume).toBe(0);
  });

  it("does not start the device when the page is left at once", async () => {
    const { testServices, probe } = renderPage();
    await routeLoaded();
    cleanup();
    await flush();
    expect(probe.contexts).toHaveLength(0);
    expect(testServices.sockets[0]?.disconnectCalls).toBeGreaterThanOrEqual(1);
  });
});
