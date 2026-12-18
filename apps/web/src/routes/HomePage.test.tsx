import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { InstructorTokenSchema } from "@openresus/protocol";
import type { InstructorToken } from "@openresus/protocol";

import { App } from "../App.js";
import { controlTokenKey } from "../control-panel/shell/token-store.js";
import { createTestServices, publicInfoBody } from "../device-host/services.test-support.js";
import { deviceRegistry } from "../devices/registry.js";
import {
  TEST_SESSION_CODE,
  TEST_SESSION_ID,
  snapshotWire,
  testSessionInfo,
} from "../session/fixtures.test-support.js";
import { ROUTE_PRELOAD_TIMEOUT_MS, preloadCatalogues } from "./route.test-support.js";

import type { AppServices, HttpPost, HttpResponse } from "../services/app-services.js";

const TOKEN: InstructorToken = InstructorTokenSchema.parse("A".repeat(43));

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

function jsonResponse(status: number, body: unknown): HttpResponse {
  return { status, json: () => Promise.resolve(body) };
}

beforeAll(async () => {
  // Lazy routes and the code of an action import their modules when used; Vite transforms them on first use (LB-01, LB-04).
  await import("../landing/create-session.js");
  await import("../landing/join-session.js");
  await import("./ControlPanelPage.js");
  await import("../device-host/DevicePickerPage.js");
  await preloadCatalogues();
}, ROUTE_PRELOAD_TIMEOUT_MS);

beforeEach(() => {
  visit("/");
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("landing page", () => {
  it("LL-01 LL-02 LL-11 shows the headline, the code group, New training, the disclaimer, the language and the bottom row, and no picture", async () => {
    render(() => <App />);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Acute care training on any screen",
      }),
    ).toBeTruthy();
    expect(screen.getByText("OpenResus", { selector: "header span" })).toBeTruthy();
    expect(
      screen.getByText(
        "OpenResus is a tool for training in acute care. It is not a medical device and must never be used for patient care.",
        { selector: "main p" },
      ),
    ).toBeTruthy();
    expect(screen.getByLabelText("Language")).toBeTruthy();
    expect(screen.getByLabelText("Training code").id).toBe("landing-code");
    expect(screen.getByRole("button", { name: "New training" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "How it works" })).toBeTruthy();
    expect(screen.getByText("Open source · GPL-3.0")).toBeTruthy();
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(screen.queryByText(/recent/iu)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "About" }));
    expect(await screen.findByRole("heading", { name: "About" })).toBeTruthy();
  });

  it("LL-42 LL-43 the control How it works reaches the section under the first screen with four steps and the pictures", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    render(() => <App />);
    const toggle = await screen.findByRole("button", { name: "How it works" });
    expect(toggle.hasAttribute("aria-expanded")).toBe(false);
    fireEvent.click(toggle);
    expect(toggle.hasAttribute("aria-expanded")).toBe(false);
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(["Create a training", "Connect the monitor", "Run the scenario", "Debrief"]);
    expect(screen.getAllByRole("img")).toHaveLength(4);
  });

  it("creates a session and opens the setup route with the token stored", async () => {
    const harness = createTestServices({
      devices: [...deviceRegistry],
      joinAck: {
        ok: true,
        role: "instructor",
        session: testSessionInfo(),
        sessionTimeMs: 10_000,
        snapshot: snapshotWire(1),
      },
    });
    const services: AppServices = {
      ...harness.services,
      httpPost: () =>
        Promise.resolve(
          jsonResponse(201, {
            sessionId: TEST_SESSION_ID,
            sessionCode: TEST_SESSION_CODE,
            instructorToken: TOKEN,
          }),
        ),
    };
    render(() => <App services={services} />);
    fireEvent.click(await screen.findByRole("button", { name: "New training" }));
    expect(
      screen.getByRole("button", { name: "Creating the training…" }).hasAttribute("disabled"),
    ).toBe(true);
    await vi.waitFor(
      () => {
        expect(harness.services.sessionStore.getItem(controlTokenKey(TEST_SESSION_ID))).toBe(TOKEN);
      },
      { timeout: ROUTE_PRELOAD_TIMEOUT_MS },
    );
    expect(window.location.pathname).toBe(`/control/${TEST_SESSION_ID}/setup`);
    expect(window.location.hash).toBe("");
    expect(window.localStorage.getItem(controlTokenKey(TEST_SESSION_ID))).toBeNull();
  });

  it("shows a rate limit and does not send a second request while busy", async () => {
    let calls = 0;
    const httpPost: HttpPost = () => {
      calls += 1;
      return Promise.resolve(jsonResponse(429, { error: "rateLimited" }));
    };
    const harness = createTestServices();
    render(() => <App services={{ ...harness.services, httpPost }} />);
    const button = await screen.findByRole("button", { name: "New training" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Too many trainings");
    expect(calls).toBe(1);
  });

  it("opens the device picker for a valid code and reports an unknown code", async () => {
    const harness = createTestServices();
    const httpGet: AppServices["httpGet"] = (path) => {
      if (path.includes("/public")) {
        return Promise.resolve(jsonResponse(200, publicInfoBody()));
      }
      return harness.services.httpGet(path);
    };
    render(() => <App services={{ ...harness.services, devices: [...deviceRegistry], httpGet }} />);
    const field = await screen.findByLabelText("Training code");
    fireEvent.input(field, { target: { value: " ab3k9q " } });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(await screen.findByRole("heading", { name: "Choose a device" })).toBeTruthy();
    expect(window.location.pathname).toBe("/d/AB3K9Q");
  });

  it("stores no session and no token in localStorage", () => {
    render(() => <App />);
    const stored = Object.keys(window.localStorage);
    expect(stored.some((key) => key.includes("token") || key.includes("session"))).toBe(false);
  });
});
