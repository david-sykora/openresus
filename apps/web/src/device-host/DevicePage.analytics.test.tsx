import { cleanup, fireEvent, render, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { App } from "../App.js";
import {
  ROUTE_PRELOAD_TIMEOUT_MS,
  preloadCatalogues,
  routeLoaded,
} from "../routes/route.test-support.js";
import { createRecordingSink } from "../services/analytics/recording-sink.test-support.js";
import { TEST_SESSION_ID } from "../session/fixtures.test-support.js";
import { createTestDevice } from "./device.test-support.js";
import { createTestServices } from "./services.test-support.js";

import type { RecordingSink } from "../services/analytics/recording-sink.test-support.js";

beforeAll(async () => {
  // Lazy routes import their modules when opened; Vite transforms them on first use (LB-01).
  await import("./DevicePage.js");
  await preloadCatalogues();
}, ROUTE_PRELOAD_TIMEOUT_MS);

beforeEach(() => {
  window.history.pushState({}, "", "/d/AB3K9Q/monitor-l15");
});

afterEach(cleanup);

/** Renders the device page with services that report to a recording sink. */
function renderPage(): RecordingSink {
  const { definition } = createTestDevice();
  const { services } = createTestServices({ devices: [definition] });
  const analytics = createRecordingSink();
  render(() => <App services={{ ...services, analytics }} />);
  return analytics;
}

async function openMenu(): Promise<HTMLElement> {
  await screen.findByTestId("test-device");
  fireEvent.click(screen.getByRole("button", { name: "Menu" }));
  return screen.getByRole("dialog");
}

describe("the device page and analytics", () => {
  it("AE-04 AE-05 joins the training as a participant and reports device-joined with the model once", async () => {
    const analytics = renderPage();
    await routeLoaded();
    await screen.findByTestId("test-device");
    expect(analytics.calls.map((call) => call.kind)).toEqual([
      "setContext",
      "joinTraining",
      "track",
    ]);
    expect(analytics.calls[0]).toEqual({ kind: "setContext", context: { role: "participant" } });
    expect(analytics.calls[1]).toEqual({
      kind: "joinTraining",
      role: "participant",
      sessionId: TEST_SESSION_ID,
    });
    expect(analytics.calls[2]).toEqual({
      kind: "track",
      name: "device-joined",
      properties: { deviceId: "monitor-l15" },
    });
  });

  it("AE-04 reports device-left once for Change device, and nothing else with it", async () => {
    const analytics = renderPage();
    const dialog = await openMenu();
    fireEvent.click(within(dialog).getByRole("button", { name: "Change device" }));
    await waitFor(() => {
      expect(window.location.pathname).toBe("/d/AB3K9Q");
    });
    expect(analytics.eventNames()).toEqual(["device-joined", "device-left"]);
  });

  it("AE-04 reports device-left once for Home page, after the confirmation and not before", async () => {
    const analytics = renderPage();
    const dialog = await openMenu();
    fireEvent.click(within(dialog).getByRole("button", { name: "Home page" }));
    expect(analytics.eventNames()).toEqual(["device-joined"]);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Leave" }));
    await waitFor(() => {
      expect(window.location.pathname).toBe("/");
    });
    expect(analytics.eventNames()).toEqual(["device-joined", "device-left"]);
  });

  it("AE-04 reports device-left once for Leave training, and reports nothing for Back", async () => {
    const analytics = renderPage();
    const dialog = await openMenu();
    fireEvent.click(within(dialog).getByRole("button", { name: "Leave training" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(analytics.eventNames()).toEqual(["device-joined"]);
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Leave training" }),
    );
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Leave" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Disconnected from the training" }),
    ).toBeTruthy();
    expect(analytics.eventNames()).toEqual(["device-joined", "device-left"]);
  });
});
