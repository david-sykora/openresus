import { fireEvent, render, screen, within } from "@solidjs/testing-library";
import { expect, vi } from "vitest";

import type { FakeClock } from "@openresus/kernel";
import {
  InstructorTokenSchema,
  SessionDeviceSchema,
  builtinSetupProfilesOf,
} from "@openresus/protocol";
import type { InstructorToken, SessionDevice } from "@openresus/protocol";

import { App } from "../../App.js";
import { AutoConnectSocket, createTestServices } from "../../device-host/services.test-support.js";
import { deviceRegistry } from "../../devices/registry.js";
import {
  TEST_SESSION_ID,
  sessionStateWire,
  snapshotWire,
  testSessionInfo,
} from "../../session/fixtures.test-support.js";
import { SETUP_ITEMS, detailOf } from "../scenario/scenario-fixtures.test-support.js";

import type { AppServices, HttpGet, MediaQuery } from "../../services/app-services.js";

/** The instructor token of the tests. */
export const TOKEN: InstructorToken = InstructorTokenSchema.parse("A".repeat(43));

const JOIN_MS = 10_000;

/** The instance id of the second monitor of the tests. */
export const SECOND_INSTANCE = "323e4567-e89b-82d3-a456-426614174003";

/** A connected MonitorL15 that has joined. */
export const FIRST: SessionDevice = SessionDeviceSchema.parse({
  deviceInstanceId: "323e4567-e89b-82d3-a456-426614174002",
  deviceId: "monitor-l15",
  connected: true,
  label: null,
  setupProfileId: null,
});

/** The monitor models of the registry. */
export const ALL_MODELS = ["monitor-l15", "monitor-c3", "monitor-b8", "monitor-d3", "monitor-g1"];

/** Every model has the ALS training default, so the page sends none of its own. */
export const ALL_DEFAULTS_SET: Readonly<Record<string, string>> = Object.fromEntries(
  ALL_MODELS.map((model) => [model, "als-training"]),
);

/** The built-in profiles of a model as the server lists them: `factory` and `als-training` are common, the others are not (MP-09). */
function profilesOf(model: string): Record<string, unknown> {
  return {
    profiles: builtinSetupProfilesOf(model).map((entry) => ({
      id: entry.id,
      deviceId: model,
      builtin: true,
      nameKey: entry.nameKey,
    })),
  };
}

/** Moves the address of the test window; the router reads it when the app renders. */
export function visit(path: string): void {
  window.history.pushState({}, "", path);
}

function instructorAck(): Record<string, unknown> {
  return {
    ok: true,
    role: "instructor",
    session: testSessionInfo(),
    sessionTimeMs: JOIN_MS,
    snapshot: snapshotWire(1),
  };
}

/** The body of a GET request of the setup: the scenarios, the profile lists of each model, or an empty run log. */
function bodyFor(path: string): unknown {
  const url = new URL(path, "http://localhost");
  if (url.pathname === "/api/scenarios") {
    return SETUP_ITEMS;
  }
  if (url.pathname.startsWith("/api/scenarios/")) {
    return detailOf(decodeURIComponent(url.pathname.slice("/api/scenarios/".length)));
  }
  if (path.includes("/setup-profiles")) {
    return profilesOf(url.searchParams.get("deviceId") ?? "");
  }
  return { entries: [], nextAfterSeq: null };
}

/** The GET answers of the setup: the scenarios, the profile lists of each model and an empty run log. */
export function httpGetFor(): HttpGet {
  return (path) => Promise.resolve({ status: 200, json: () => Promise.resolve(bodyFor(path)) });
}

/** A media query that matches, for a window wider than `--split`. */
function matchingQuery(): MediaQuery {
  return {
    matches: true,
    addEventListener(): void {
      // The width of the test window does not change.
    },
    removeEventListener(): void {
      // Nothing was subscribed.
    },
  };
}

/** What a test can set about the page before it renders. */
export interface SetupOptions {
  /** The address to open; the setup route of the test training by default. */
  readonly path?: string;
  /** The window is wider than `--split`: the two-column layout. */
  readonly desktop?: boolean;
  /** Sends no `session:state`, so the page is still waiting for it; resolves when the socket is open. */
  readonly withoutState?: boolean;
  /** Replaces the clipboard write. */
  readonly writeClipboard?: (text: string) => Promise<void>;
  /** The language of the page: `en`, `cs` or `uk`; `en` when absent. */
  readonly locale?: "en" | "cs" | "uk";
}

/** The rendered setup page and the handles on its fake world. */
export interface SetupHarness {
  readonly socket: AutoConnectSocket;
  readonly services: AppServices;
  readonly clock: FakeClock;
}

/** The language the page starts in: English unless a test asks for another. */
function storedLocale(options: SetupOptions): string {
  return options.locale ?? "en";
}

/**
 * Renders the app on the setup route of a test training, joined as the instructor, and sends the first
 * `session:state`; resolves once the page shows its title row.
 *
 * @param defaults - `session:state.defaultSetupProfiles`.
 * @param state - Overrides of the rest of `session:state`.
 * @param httpGet - The fake GET requests.
 * @param options - The address, the window width, the clipboard and the language.
 */
export async function openSetup(
  defaults: Record<string, string> = {},
  state: Readonly<Record<string, unknown>> = {},
  httpGet: HttpGet = httpGetFor(),
  options: SetupOptions = {},
): Promise<SetupHarness> {
  const base = createTestServices({ devices: [...deviceRegistry] });
  base.services.localStore.setItem("openresus.locale", storedLocale(options));
  const sockets: AutoConnectSocket[] = [];
  const services: AppServices = {
    ...base.services,
    httpGet,
    writeClipboard: options.writeClipboard ?? base.services.writeClipboard,
    matchMedia:
      options.desktop === true ? (): MediaQuery => matchingQuery() : base.services.matchMedia,
    createSocket: (): AutoConnectSocket => {
      const socket = new AutoConnectSocket();
      socket.respondTo("session:join", () => instructorAck());
      socket.respondTo("instructor:command", () => ({ ok: true }));
      sockets.push(socket);
      return socket;
    },
  };
  visit(options.path ?? `/control/${TEST_SESSION_ID}/setup#t=${TOKEN}`);
  render(() => <App services={services} />);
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
  if (options.withoutState === true) {
    return { socket, services, clock: base.clock };
  }
  socket.receive(
    "session:state",
    sessionStateWire({
      devices: [FIRST],
      checklistId: null,
      defaultSetupProfiles: defaults,
      ...state,
    }),
  );
  // The title row has the only `h1`, "Training setup" or, on the page More, "More".
  expect(await screen.findByRole("heading", { level: 1 }, { timeout: 10_000 })).toBeTruthy();
  return { socket, services, clock: base.clock };
}

/** The payloads of the `instructor:command` messages the page sent. */
export function commandPayloads(socket: AutoConnectSocket): unknown[] {
  return socket.sentOf("instructor:command").map((message) => message.payload);
}

/** The `setDefaultSetupProfile` commands the page sent, as they went out. */
export function defaultCommands(socket: AutoConnectSocket): Record<string, unknown>[] {
  return commandPayloads(socket).flatMap((payload) =>
    typeof payload === "object" &&
    payload !== null &&
    "type" in payload &&
    payload.type === "setDefaultSetupProfile"
      ? [{ ...payload }]
      : [],
  );
}

/** The radio buttons of the group with this name, in order. */
export function radiosOf(group: string): HTMLElement[] {
  return within(screen.getByRole("radiogroup", { name: group })).getAllByRole("radio");
}

/** The names of the radio buttons of the group with this name, in order. */
export function radioNames(group: string): string[] {
  return radiosOf(group).map((radio) => radio.textContent.trim());
}

/** The name of the checked radio button of the group, `undefined` while none is checked. */
export function checkedName(group: string): string | undefined {
  return radiosOf(group)
    .find((radio) => radio.getAttribute("aria-checked") === "true")
    ?.textContent.trim();
}

/** The page "More" of a training, with the folded "Advanced" still folded (SX-40). */
export async function openMore(
  defaults: Record<string, string> = ALL_DEFAULTS_SET,
  state: Readonly<Record<string, unknown>> = {},
  options: SetupOptions = {},
  httpGet?: HttpGet,
): Promise<SetupHarness> {
  return openSetup(defaults, state, httpGet, {
    path: `/control/${TEST_SESSION_ID}/setup?view=more#t=${TOKEN}`,
    ...options,
  });
}

/** Opens "Advanced" and waits for its content: the shared choice of the profile (SX-43). */
export async function openAdvanced(): Promise<void> {
  fireEvent.click(await screen.findByRole("button", { name: "Advanced" }));
  await screen.findByRole("radiogroup", { name: "Monitor setup profile" });
}
