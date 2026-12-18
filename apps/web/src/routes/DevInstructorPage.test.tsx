import { cleanup, fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { App } from "../App.js";
import { AutoConnectSocket, createTestServices } from "../device-host/services.test-support.js";
import { flush } from "../session/client-harness.test-support.js";
import {
  TEST_DEVICE_INSTANCE_ID,
  TEST_SESSION_ID,
  sessionStateWire,
  snapshotWire,
  testSessionInfo,
} from "../session/fixtures.test-support.js";
import { ROUTE_PRELOAD_TIMEOUT_MS, preloadCatalogues, routeLoaded } from "./route.test-support.js";

import type { TestServices } from "../device-host/services.test-support.js";
import type { AppServices } from "../services/app-services.js";

const translator = createTranslator({ locale: "en", catalogues });
const TOKEN = "A".repeat(43);

const RHYTHMS = {
  rhythms: [
    {
      id: "sinus",
      labelKey: "physiology.rhythm.sinus",
      category: "perfusing",
      defaultRateBpm: 80,
      rateRange: { minBpm: 30, maxBpm: 200 },
    },
    {
      id: "asystole",
      labelKey: "physiology.rhythm.asystole",
      category: "nonPerfusing",
      defaultRateBpm: null,
      rateRange: null,
    },
  ],
};
const PRESETS = {
  presets: [
    { id: "normal", labelKey: "physiology.preset.normal" },
    { id: "shock", labelKey: "physiology.preset.shock" },
  ],
};

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

function visitInstructor(): void {
  visit(`/dev/instructor/${TEST_SESSION_ID}#t=${TOKEN}`);
}

beforeAll(async () => {
  // Lazy routes import their modules when opened; Vite transforms them on first use (LB-01).
  await import("./DevInstructorPage.js");
  await preloadCatalogues();
}, ROUTE_PRELOAD_TIMEOUT_MS);

afterEach(cleanup);

function instructorAck(attachmentsPatch: Record<string, unknown> = {}): Record<string, unknown> {
  const snapshot = snapshotWire(1);
  return {
    ok: true,
    role: "instructor",
    session: testSessionInfo(),
    sessionTimeMs: 12_500,
    snapshot: {
      ...snapshot,
      attachments: { ...(snapshot["attachments"] as Record<string, unknown>), ...attachmentsPatch },
    },
  };
}

interface RenderedInstructor {
  readonly test: TestServices;
  readonly socket: AutoConnectSocket;
}

async function renderPage(joinAck: unknown = instructorAck()): Promise<RenderedInstructor> {
  const test = createTestServices();
  const socket = new AutoConnectSocket();
  socket.respondTo("session:join", () => joinAck);
  socket.respondTo("instructor:command", () => ({ ok: true }));
  const services: AppServices = {
    ...test.services,
    createSocket: () => socket,
    httpGet: (path) =>
      Promise.resolve({
        status: 200,
        json: () => Promise.resolve(path === "/api/rhythms" ? RHYTHMS : PRESETS),
      }),
  };
  render(() => <App services={services} />);
  await routeLoaded();
  await flush();
  return { test, socket };
}

function commands(socket: AutoConnectSocket): unknown[] {
  return socket.sentOf("instructor:command").map((message) => message.payload);
}

describe("developer instructor page", () => {
  it("joins as the instructor of the session with the token of the URL fragment", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    expect(socket.sentOf("session:join").map((message) => message.payload)).toEqual([
      expect.objectContaining({
        role: "instructor",
        sessionId: TEST_SESSION_ID,
        instructorToken: TOKEN,
      }),
    ]);
    expect(
      screen.getByText(
        translator.t("common.dev.instructor.state.connected", { sessionId: TEST_SESSION_ID }),
      ),
    ).toBeTruthy();
  });

  it("shows an error and does not connect when the address has no token", async () => {
    visit(`/dev/instructor/${TEST_SESSION_ID}`);
    const { socket } = await renderPage();
    expect(screen.getByRole("alert").textContent).toBe(
      translator.t("common.dev.instructor.state.invalidAddress"),
    );
    expect(socket.connectCalls).toBe(0);
  });

  it("shows that the session refused the instructor", async () => {
    visitInstructor();
    await renderPage({ ok: false, error: "unauthorized" });
    expect(screen.getByText(translator.t("common.dev.instructor.state.refused"))).toBeTruthy();
  });

  it("offers to detach what is attached and to attach what is not", async () => {
    visitInstructor();
    await renderPage();
    for (const sensor of ["ecgLeads", "pads", "spo2Probe", "co2Line"] as const) {
      const name = translator.t("common.dev.instructor.detach", {
        sensor: translator.t(`common.dev.instructor.sensor.${sensor}`),
      });
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    for (const sensor of ["nibpCuff", "tempProbe"] as const) {
      const name = translator.t("common.dev.instructor.attach", {
        sensor: translator.t(`common.dev.instructor.sensor.${sensor}`),
      });
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
  });

  it("sends the command that attaches or detaches a sensor", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Attach NIBP cuff" }));
    fireEvent.click(screen.getByRole("button", { name: "Detach SpO2 probe" }));
    fireEvent.click(screen.getByRole("button", { name: "Detach ECG leads" }));
    expect(commands(socket)).toEqual([
      { type: "setAttachment", attachment: "nibpCuff", value: true },
      { type: "setAttachment", attachment: "spo2Probe", value: false },
      { type: "setAttachment", attachment: "ecgLeads", value: { set: "none", off: [] } },
    ]);
    await waitFor(() => {
      expect(screen.getByText("Command sent: setAttachment")).toBeTruthy();
    });
  });

  it("follows the snapshots of the server: the button changes when the patient does", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    const snapshot = snapshotWire(2);
    socket.receive("patient:snapshot", {
      ...snapshot,
      attachments: { ...(snapshot["attachments"] as Record<string, unknown>), spo2Probe: false },
    });
    expect(screen.getByRole("button", { name: "Attach SpO2 probe" })).toBeTruthy();
  });

  it("lists the rhythms and the presets of the server and sends the chosen ones", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    const rhythm = screen.getByRole("combobox", { name: "Rhythm" });
    expect(rhythm.textContent).toBe("sinusasystole");
    fireEvent.change(rhythm, { target: { value: "asystole" } });
    fireEvent.click(screen.getByRole("button", { name: "Set rhythm" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Preset" }), {
      target: { value: "shock" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply preset" }));
    expect(commands(socket)).toEqual([
      { type: "setRhythm", rhythmId: "asystole" },
      { type: "applyPreset", presetId: "shock", transitionMs: 0 },
    ]);
  });

  it("sends the first entry of a list when nothing was chosen", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Set rhythm" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply preset" }));
    expect(commands(socket)).toEqual([
      { type: "setRhythm", rhythmId: "sinus" },
      { type: "applyPreset", presetId: "normal", transitionMs: 0 },
    ]);
  });

  it("toggles CPR with the flag of the patient", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Start CPR" }));
    const snapshot = snapshotWire(2);
    socket.receive("patient:snapshot", {
      ...snapshot,
      flags: { ...(snapshot["flags"] as Record<string, unknown>), cprInProgress: true },
    });
    fireEvent.click(screen.getByRole("button", { name: "Stop CPR" }));
    expect(commands(socket)).toEqual([
      { type: "setFlags", flags: { cprInProgress: true } },
      { type: "setFlags", flags: { cprInProgress: false } },
    ]);
  });

  it("shows why a command was refused", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    socket.respondTo("instructor:command", () => ({ ok: false, error: "conflict" }));
    fireEvent.click(screen.getByRole("button", { name: "Start CPR" }));
    await waitFor(() => {
      expect(screen.getByText("Command refused: conflict")).toBeTruthy();
    });
  });

  it("says when the rhythm and preset lists cannot be loaded", async () => {
    visitInstructor();
    const test = createTestServices({ http: "networkFailure" });
    const socket = new AutoConnectSocket();
    socket.respondTo("session:join", () => instructorAck());
    render(() => <App services={{ ...test.services, createSocket: () => socket }} />);
    await routeLoaded();
    await flush();
    expect(screen.getByRole("alert").textContent).toBe(
      translator.t("common.dev.instructor.catalogueFailed"),
    );
  });

  it("leaves the session when the page is left", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    cleanup();
    expect(socket.disconnectCalls).toBe(1);
  });
});

const SECOND_INSTANCE_ID = "523e4567-e89b-82d3-a456-426614174005";

function sessionState(connected = true): Record<string, unknown> {
  return sessionStateWire({
    devices: [
      {
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        deviceId: "monitor-l15",
        connected,
        label: null,
        setupProfileId: null,
      },
      {
        deviceInstanceId: SECOND_INSTANCE_ID,
        deviceId: "monitor-l15",
        connected: true,
        label: null,
        setupProfileId: null,
      },
    ],
  });
}

describe("developer instructor page device controls", () => {
  it("says that no device has joined before the session state lists one", async () => {
    visitInstructor();
    await renderPage();
    expect(screen.getByText(translator.t("common.dev.instructor.device.none"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Connect therapy cable" })).toBeNull();
  });

  it("lists the devices of the session and follows the session state", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    socket.receive("session:state", sessionState(false));
    const select = screen.getByRole("combobox", { name: "Device instance" });
    expect(
      Array.from(select.querySelectorAll("option")).map((option) => option.textContent),
    ).toEqual(["monitor-l15 323e4567 (disconnected)", "monitor-l15 523e4567 (connected)"]);
    socket.receive("session:state", sessionState(true));
    expect(select.querySelector("option")?.textContent).toBe("monitor-l15 323e4567 (connected)");
  });

  it("sends the cable and the auxiliary power commands to the chosen device", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    socket.receive("session:state", sessionState());
    fireEvent.click(screen.getByRole("button", { name: "Make therapy cable faulty" }));
    fireEvent.click(screen.getByRole("button", { name: "Connect therapy cable" }));
    fireEvent.click(screen.getByRole("button", { name: "Connect auxiliary power" }));
    fireEvent.click(screen.getByRole("button", { name: "Disconnect auxiliary power" }));
    expect(commands(socket)).toEqual([
      { type: "setTherapyCable", deviceInstanceId: TEST_DEVICE_INSTANCE_ID, connected: false },
      { type: "setTherapyCable", deviceInstanceId: TEST_DEVICE_INSTANCE_ID, connected: true },
      { type: "setAuxPower", deviceInstanceId: TEST_DEVICE_INSTANCE_ID, on: true },
      { type: "setAuxPower", deviceInstanceId: TEST_DEVICE_INSTANCE_ID, on: false },
    ]);
  });

  it("sends the commands to the device that was chosen in the selector", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    socket.receive("session:state", sessionState());
    fireEvent.change(screen.getByRole("combobox", { name: "Device instance" }), {
      target: { value: SECOND_INSTANCE_ID },
    });
    fireEvent.click(screen.getByRole("button", { name: "Connect auxiliary power" }));
    expect(commands(socket)).toEqual([
      { type: "setAuxPower", deviceInstanceId: SECOND_INSTANCE_ID, on: true },
    ]);
  });

  it("sets the level of a battery well from 0 to 100 and takes a battery out", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    socket.receive("session:state", sessionState());
    fireEvent.input(screen.getByLabelText("Battery 1 level (%)"), { target: { value: "42" } });
    fireEvent.click(screen.getByRole("button", { name: "Set battery 1" }));
    fireEvent.input(screen.getByLabelText("Battery 2 level (%)"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Set battery 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove battery 2" }));
    expect(commands(socket)).toEqual([
      { type: "setBattery", deviceInstanceId: TEST_DEVICE_INSTANCE_ID, well: 1, levelPercent: 42 },
      { type: "setBattery", deviceInstanceId: TEST_DEVICE_INSTANCE_ID, well: 2, levelPercent: 0 },
      {
        type: "setBattery",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        well: 2,
        levelPercent: "absent",
      },
    ]);
  });

  it("sends no battery command for an empty level or one outside 0 to 100", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    socket.receive("session:state", sessionState());
    fireEvent.click(screen.getByRole("button", { name: "Set battery 1" }));
    for (const value of ["101", "-1"]) {
      fireEvent.input(screen.getByLabelText("Battery 1 level (%)"), { target: { value } });
      fireEvent.click(screen.getByRole("button", { name: "Set battery 1" }));
    }
    expect(commands(socket)).toEqual([]);
  });

  it("sets the next analysis decision for the session", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Set decision" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Decision" }), {
      target: { value: "noShock" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Set decision" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Decision" }), {
      target: { value: "shock" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Set decision" }));
    expect(commands(socket)).toEqual([
      { type: "setNextAnalysisOverride", decision: "auto" },
      { type: "setNextAnalysisOverride", decision: "noShock" },
      { type: "setNextAnalysisOverride", decision: "shock" },
    ]);
  });

  it("toggles motion with the flag of the patient", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Start motion" }));
    const snapshot = snapshotWire(2);
    socket.receive("patient:snapshot", {
      ...snapshot,
      flags: { ...(snapshot["flags"] as Record<string, unknown>), motion: true },
    });
    fireEvent.click(screen.getByRole("button", { name: "Stop motion" }));
    expect(commands(socket)).toEqual([
      { type: "setFlags", flags: { motion: true } },
      { type: "setFlags", flags: { motion: false } },
    ]);
  });

  it("offers the pads control that attaches and detaches the pads", async () => {
    visitInstructor();
    const { socket } = await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Detach Therapy pads" }));
    expect(commands(socket)).toEqual([{ type: "setAttachment", attachment: "pads", value: false }]);
  });
});
