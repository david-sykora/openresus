import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TEST_SESSION_ID, sessionStateWire } from "../../session/fixtures.test-support.js";
import {
  ALL_DEFAULTS_SET,
  FIRST,
  TOKEN,
  commandPayloads,
  openSetup,
  visit,
} from "./setup.test-support.js";

import type { SetupHarness } from "./setup.test-support.js";

function open(
  path: string,
  state: Readonly<Record<string, unknown>> = {},
  desktop = false,
): Promise<SetupHarness> {
  return openSetup(ALL_DEFAULTS_SET, state, undefined, {
    path: `/control/${TEST_SESSION_ID}/setup${path}#t=${TOKEN}`,
    desktop,
  });
}

/** The control of the title row: "More", or, on the page More, "Close More, back to the setup". */
function moreControl(name = "More"): HTMLElement {
  return screen.getByRole("button", { name });
}

beforeEach(() => {
  visit("/");
});

afterEach(() => {
  cleanup();
});

describe("SX-55 the title row", { timeout: 20_000 }, () => {
  it("SX-55 has the title as the only h1 and More with the three dots on the right of it", async () => {
    await open("");
    expect(screen.getAllByRole("heading", { level: 1 }).map((title) => title.textContent)).toEqual([
      "Training setup",
    ]);
    const control = moreControl();
    expect(control.textContent).toBe("More");
    expect(control.querySelector("svg[data-icon='dots']")).not.toBeNull();
    expect(control.hasAttribute("aria-current")).toBe(false);
    expect(control.className).not.toContain("moreOpen");
  });

  it("SX-55 SX-40 makes the title More and the control filled, current and named Close More, back to the setup, on the page More", async () => {
    await open("");
    fireEvent.click(moreControl());
    const title = await screen.findByRole("heading", { level: 1, name: "More" });
    expect(screen.getAllByRole("heading", { level: 1 })).toEqual([title]);
    const close = moreControl("Close More, back to the setup");
    expect(close.getAttribute("aria-current")).toBe("page");
    expect(close.className).toContain("moreOpen");
    expect(close.textContent).toBe("More");
    expect(screen.queryByRole("button", { name: "Open control panel" })).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Navigation" })).toBeNull();
  });

  it("SX-55 keeps the same element, so the focus stays on it, when it opens and closes the page", async () => {
    await open("");
    const control = moreControl();
    control.focus();
    fireEvent.click(control);
    await screen.findByRole("heading", { level: 1, name: "More" });
    expect(moreControl("Close More, back to the setup")).toBe(control);
    expect(document.activeElement).toBe(control);
  });

  it("SX-55 has the same title row on a desktop and puts the sections of More under an h2", async () => {
    await open("?view=more", {}, true);
    expect(await screen.findByRole("heading", { level: 1, name: "More" })).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 2, name: "Control from another device" }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });
});

describe("SX-56 views and history", { timeout: 20_000 }, () => {
  it("SX-56 opens More with a history entry and returns to the page with the browser back", async () => {
    await open("");
    const length = window.history.length;
    fireEvent.click(moreControl());
    await screen.findByRole("heading", { level: 1, name: "More" });
    expect(window.location.search).toBe("?view=more");
    expect(window.history.length).toBe(length + 1);
    window.history.back();
    await vi.waitFor(() => {
      expect(screen.queryByRole("heading", { level: 1, name: "More" })).toBeNull();
    });
    expect(window.location.search).toBe("");
    expect(screen.getByRole("button", { name: "Open control panel" })).toBeTruthy();
  });

  it("SX-56 closes More with the filled control by going back one entry", async () => {
    await open("");
    fireEvent.click(moreControl());
    await screen.findByRole("heading", { level: 1, name: "More" });
    const length = window.history.length;
    fireEvent.click(moreControl("Close More, back to the setup"));
    await vi.waitFor(() => {
      expect(window.location.search).toBe("");
    });
    expect(await screen.findByRole("button", { name: "Open control panel" })).toBeTruthy();
    expect(window.history.length).toBeLessThanOrEqual(length);
  });

  it("SX-56 replaces a typed address with the page when the control closes it, since there is no entry to go back to", async () => {
    await open("?view=more");
    const before = window.history.length;
    fireEvent.click(await screen.findByRole("button", { name: "Close More, back to the setup" }));
    await vi.waitFor(() => {
      expect(window.location.search).toBe("");
    });
    expect(window.history.length).toBe(before);
    expect(await screen.findByRole("heading", { level: 1, name: "Training setup" })).toBeTruthy();
  });

  it("SX-56 keeps More after a reload", async () => {
    await open("?view=more");
    expect(await screen.findByRole("heading", { level: 1, name: "More" })).toBeTruthy();
  });

  it.each([
    "?view=scenario",
    "?view=preview",
    "?view=preview&scenario=als-adult",
    "?view=bogus",
    "?view=more&view=more",
  ])(
    "SX-56 shows the page for the address %s, leaves it as typed and sends nothing",
    async (query) => {
      const { socket } = await open(query);
      const before = commandPayloads(socket).filter(
        (payload) =>
          typeof payload === "object" &&
          payload !== null &&
          "type" in payload &&
          payload.type === "selectScenario",
      );
      expect(screen.getByRole("button", { name: "Open control panel" })).toBeTruthy();
      expect(screen.getByRole("heading", { level: 1, name: "Training setup" })).toBeTruthy();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(window.location.search).toBe(query);
      expect(before).toEqual([]);
    },
  );

  it("SX-56 opens More from `view=scenario` with a new history entry", async () => {
    await open("?view=scenario");
    const length = window.history.length;
    fireEvent.click(moreControl());
    await screen.findByRole("heading", { level: 1, name: "More" });
    expect(window.location.search).toBe("?view=more");
    expect(window.history.length).toBe(length + 1);
  });
});

describe("SX-45 the run can be ended from More", { timeout: 20_000 }, () => {
  it("SX-45 offers End run while the run is going and confirms it", async () => {
    const { socket } = await open("?view=more", {
      run: { ...(sessionStateWire()["run"] as object), phase: "running", startedAtMs: 1 },
      devices: [FIRST],
    });
    fireEvent.click(await screen.findByRole("button", { name: "End run" }));
    const dialog = await screen.findByRole("dialog", { name: "End the run?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "End" }));
    expect(commandPayloads(socket)).toContainEqual({ type: "endRun" });
  });
});
