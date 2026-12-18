import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { App } from "../App.js";
import { ROUTE_PRELOAD_TIMEOUT_MS, preloadCatalogues } from "./route.test-support.js";

beforeAll(async () => {
  // Lazy routes import their modules when opened; Vite transforms them on first use (LB-01).
  await import("./DevTwelveLeadPage.js");
  await import("../services/browser-services.js");
  await preloadCatalogues();
}, ROUTE_PRELOAD_TIMEOUT_MS);

afterEach(cleanup);

function openDevPage(query: string): void {
  window.history.pushState({}, "", `/dev/twelve-lead${query}`);
  render(() => <App />);
}

describe("DevTwelveLeadPage", () => {
  it("shows a 1920 x 1080 stage with a placeholder for the device art and no button for state=empty", async () => {
    openDevPage("?state=empty");
    const stage = await screen.findByTestId("fixed-stage");
    expect([stage.style.width, stage.style.height]).toEqual(["1920px", "1080px"]);
    expect(screen.queryByRole("button", { name: /Records/ })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("mounts the 12-lead layer outside the placeholder stage and draws the sheet in its own overlay stage", async () => {
    openDevPage("?state=sheet");
    const dialog = await screen.findByRole("dialog", { name: "12-lead ECG" });
    const layer = screen.getByTestId("twelve-lead-view");
    const stages = screen.getAllByTestId("fixed-stage");
    expect(stages).toHaveLength(2);
    expect(stages[0]?.contains(layer)).toBe(false);
    expect(stages[1]?.contains(dialog)).toBe(true);
    expect(layer.contains(stages[1] ?? null)).toBe(true);
    expect([stages[0]?.style.width, stages[0]?.style.height]).toEqual(["1920px", "1080px"]);
    expect([stages[1]?.style.width, stages[1]?.style.height]).toEqual(["1920px", "1080px"]);
  });

  it("shows no record without a state parameter and for a state it does not know", async () => {
    openDevPage("");
    await screen.findByTestId("fixed-stage");
    expect(screen.queryByRole("button", { name: /Records/ })).toBeNull();
    cleanup();
    openDevPage("?state=other");
    await screen.findByTestId("fixed-stage");
    expect(screen.queryByRole("button", { name: /Records/ })).toBeNull();
  });

  it("TL-11 lists the two records with the list open for state=list", async () => {
    openDevPage("?state=list");
    await screen.findByRole("button", { name: "Records (2)" });
    const rows = Array.from(screen.getByRole("list").querySelectorAll("button")).map(
      (row) => row.textContent,
    );
    expect(rows).toEqual(["#2 · 09:46:51 · MonitorL15", "#1 · 09:41:07 · MonitorL15"]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("TL-06 shows record #2 for state=sheet: sinus 60, defaulted age and sex", async () => {
    openDevPage("?state=sheet");
    const dialog = await screen.findByRole("dialog", { name: "12-lead ECG" });
    expect(dialog.querySelector("svg[role='img']")?.getAttribute("aria-label")).toBe(
      "12-lead ECG #2, HR 60/min, 25 mm/s, 10 mm/mV, 0.05–150 Hz, Acquired 09:46:51, Age 50 (default), male (default)",
    );
    expect(screen.queryByRole("list")).toBeNull();
  });
});
