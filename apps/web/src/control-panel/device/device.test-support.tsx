import { fireEvent, render, screen } from "@solidjs/testing-library";
import { expect, vi } from "vitest";

import {
  DeviceInstanceIdSchema,
  InstructorTokenSchema,
  builtinSetupProfilesOf,
} from "@openresus/protocol";
import type { InstructorToken } from "@openresus/protocol";

import { App } from "../../App.js";
import { AutoConnectSocket, createTestServices } from "../../device-host/services.test-support.js";
import { deviceRegistry } from "../../devices/registry.js";
import {
  TEST_DEVICE_INSTANCE_ID,
  TEST_SESSION_ID,
  sessionStateWire,
  snapshotWire,
  testSessionInfo,
} from "../../session/fixtures.test-support.js";
import { ProfileTransportContext } from "../settings/profile-transport.js";

import type {
  AppServices,
  HttpGet,
  MediaQuery,
  MediaQueryChange,
} from "../../services/app-services.js";
import type { ProfileTransport } from "../settings/profile-transport.js";

/** The harness of the tests that mount the whole panel and open the panel "Monitor" (PV-03..PV-09). */
export const SECOND_INSTANCE_ID = DeviceInstanceIdSchema.parse(
  "323e4567-e89b-42d3-a456-426614174077",
);
export const TOKEN: InstructorToken = InstructorTokenSchema.parse("A".repeat(43));
export const JOIN_MS = 10_000;

export const DEVICE: Record<string, unknown> = {
  deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
  deviceId: "monitor-l15",
  connected: true,
  label: null,
  setupProfileId: null,
};

export const SECOND_DEVICE: Record<string, unknown> = {
  ...DEVICE,
  deviceInstanceId: "423e4567-e89b-42d3-a456-426614174003",
};

export function visit(path: string): void {
  window.history.pushState({}, "", path);
}

export function instructorAck(): Record<string, unknown> {
  return {
    ok: true,
    role: "instructor",
    session: testSessionInfo(),
    sessionTimeMs: JOIN_MS,
    snapshot: snapshotWire(1),
  };
}

export function runState(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return sessionStateWire({
    run: { phase: "running", startedAtMs: JOIN_MS, endedAtMs: null, cycleStartedAtMs: JOIN_MS },
    devices: [DEVICE],
    ...overrides,
  });
}

/** The model a request asks about: `?deviceId=`, MonitorL15 without one (FD-03). */
function modelOf(path: string): "monitor-l15" | "monitor-c3" {
  return new URLSearchParams(path.split("?")[1]).get("deviceId") === "monitor-c3"
    ? "monitor-c3"
    : "monitor-l15";
}

/** Answers `GET /setup-profiles/:id?deviceId=` with the built-in profile of that model (FD-03). */
export function profileTransport(): ProfileTransport {
  return (request) => {
    const model = modelOf(request.path);
    const id = request.path.split("?")[0]?.split("/").at(-1);
    const found = builtinSetupProfilesOf(model).find((entry) => entry.id === id);
    return Promise.resolve({
      status: found === undefined ? 404 : 200,
      json: () =>
        Promise.resolve(
          found === undefined
            ? { error: "notFound" }
            : {
                id: found.id,
                deviceId: model,
                builtin: true,
                nameKey: found.nameKey,
                profile: found.profile,
              },
        ),
    });
  };
}

/** Answers the lists of the panel; the profile list is the factory and the ALS training profile of the asked model. */
export function httpGetFor(): HttpGet {
  return (path) => {
    let body: unknown = { entries: [], nextAfterSeq: null };
    if (path.includes("/rhythms")) {
      body = { rhythms: [] };
    } else if (path.includes("/presets")) {
      body = { presets: [] };
    } else if (path.includes("/setup-profiles")) {
      const model = modelOf(path);
      body = {
        profiles: [
          {
            id: "factory",
            deviceId: model,
            builtin: true,
            nameKey: "controlPanel.setupProfiles.builtin.factory",
          },
          {
            id: "als-training",
            deviceId: model,
            builtin: true,
            nameKey: "controlPanel.setupProfiles.builtin.alsTraining",
          },
        ],
      };
    }
    return Promise.resolve({ status: 200, json: () => Promise.resolve(body) });
  };
}

/** A window whose width the test can change; the breakpoint queries follow it. */
export interface FakeWindow {
  readonly matchMedia: (query: string) => MediaQuery;
  readonly resize: (width: number) => void;
}

/** A subscription to a `min-width` query of the fake window. */
export interface MediaWatcher {
  readonly limit: number;
  readonly listener: (event: MediaQueryChange) => void;
}

/** A `matchMedia` for a window of this width, so breakpoints such as `--wide` match. */
export function fakeWindow(initialWidth: number): FakeWindow {
  let width = initialWidth;
  const watchers: MediaWatcher[] = [];
  return {
    matchMedia: (query: string): MediaQuery => {
      const limit = Number(/min-width:\s*(\d+)px/u.exec(query)?.[1]);
      return {
        get matches(): boolean {
          return Number.isFinite(limit) && width >= limit;
        },
        addEventListener(_type, listener): void {
          watchers.push({ limit, listener });
        },
        removeEventListener(_type, listener): void {
          const at = watchers.findIndex((watcher) => watcher.listener === listener);
          watchers.splice(at, at < 0 ? 0 : 1);
        },
      };
    },
    resize: (next): void => {
      width = next;
      for (const watcher of [...watchers]) {
        watcher.listener({ matches: next >= watcher.limit });
      }
    },
  };
}

/** What a test opens on the run screen: the panel "Monitor", or only the screen with the mixing desk (it shows first). */
type OpenedView = "devices" | "patient";

/**
 * Mounts the whole panel on a fake socket with the session state of the test and opens the panel
 * "Monitor" with the chip of the header, or leaves the screen with the mixing desk.
 */
async function openPanel(
  view: OpenedView,
  state: Record<string, unknown>,
  width: number | FakeWindow | undefined,
  overrides: Partial<AppServices>,
): Promise<AutoConnectSocket> {
  const viewport = typeof width === "number" ? fakeWindow(width) : width;
  const base = createTestServices({ devices: deviceRegistry });
  base.services.localStore.setItem("openresus.locale", "en");
  const sockets: AutoConnectSocket[] = [];
  const services: AppServices = {
    ...base.services,
    ...(viewport === undefined ? {} : { matchMedia: viewport.matchMedia }),
    httpGet: httpGetFor(),
    ...overrides,
    createSocket: () => {
      const socket = new AutoConnectSocket();
      socket.respondTo("session:join", () => instructorAck());
      socket.respondTo("instructor:command", () => ({ ok: true }));
      sockets.push(socket);
      return socket;
    },
  };
  visit(`/control/${TEST_SESSION_ID}#t=${TOKEN}`);
  render(() => (
    <ProfileTransportContext.Provider value={profileTransport()}>
      <App services={services} />
    </ProfileTransportContext.Provider>
  ));
  await vi.waitFor(
    () => {
      expect(sockets[0]).toBeDefined();
    },
    { timeout: 10_000 },
  );
  const socket = sockets[0];
  if (socket === undefined) {
    throw new Error("The panel did not open a socket");
  }
  socket.receive("session:state", state);
  if (view === "devices") {
    fireEvent.click(
      await screen.findByRole("button", { name: /^(Monitor: |No monitor$)/u }, { timeout: 10_000 }),
    );
    await screen.findByRole("dialog", { name: "Monitor" }, { timeout: 10_000 });
  } else {
    await screen.findByRole("region", { name: "Vital signs" }, { timeout: 10_000 });
  }
  return socket;
}

/**
 * Opens the panel "Monitor" on the run screen; with a `width` the window is that wide. `overrides` replace
 * services of the test, for example a clipboard that records, or a session storage that a second
 * panel of the same test shares (a reload).
 */
export function openDevices(
  state: Record<string, unknown> = runState(),
  width?: number | FakeWindow,
  overrides: Partial<AppServices> = {},
): Promise<AutoConnectSocket> {
  return openPanel("devices", state, width, overrides);
}

/** Opens the run screen, whose mixing desk holds the sensors and the pads (MX-61, MX-66). */
export function openDesk(
  state: Record<string, unknown> = runState(),
  width?: number | FakeWindow,
  overrides: Partial<AppServices> = {},
): Promise<AutoConnectSocket> {
  return openPanel("patient", state, width, overrides);
}

/** Opens the AED group of the editor, in the select or the list (it opens on the first group) and toggles stacked shocks. */
export async function changeStackedShocks(): Promise<void> {
  // Every editor on screen opens on its first group: show the AED group in each. Two editors
  // share the id of the group select, so it is found by attribute, not by label.
  const selects = (): HTMLSelectElement[] => [
    ...document.querySelectorAll<HTMLSelectElement>("select[id='settings-group-select']"),
  ];
  await vi.waitFor(() => {
    const editors = screen.getAllByRole("button", { name: /^Save to profile$/u }).length;
    const lists = screen.queryAllByRole("navigation", { name: /Setting groups/u }).length;
    expect(selects().length + lists).toBe(editors);
  });
  for (const select of selects()) {
    fireEvent.change(select, { target: { value: "aed" } });
  }
  for (const button of screen.queryAllByRole("button", { name: /^AED\d/u })) {
    fireEvent.click(button);
  }
  fireEvent.click(await screen.findByRole("button", { name: "Stacked shocks Off" }));
}
