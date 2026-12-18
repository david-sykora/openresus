import { screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { STEPS_HEADING_ID } from "./landing/steps-section.js";

/**
 * Lets the landing page finish what it schedules. The section under the first screen mounts on an
 * idle callback (in jsdom, which has no `requestIdleCallback`, a 300 ms timer) or at once on the
 * first wheel (LL-42), so a test that ends first leaves it to run after the next test or after the
 * environment is gone, where the page throws
 * `document is not defined`. The test makes the wheel and waits for the section.
 */
async function settleLanding(): Promise<void> {
  window.dispatchEvent(new Event("wheel"));
  await vi.waitFor(() => {
    expect(document.getElementById(STEPS_HEADING_ID)).not.toBeNull();
  });
}

beforeEach(() => {
  vi.resetModules();
  window.history.pushState({}, "", "/");
});

afterEach(() => {
  document.body.replaceChildren();
});

describe("main", { timeout: 15_000 }, () => {
  it("mounts the app into the root element", async () => {
    const root = document.createElement("div");
    root.id = "root";
    document.body.append(root);
    await import("./main.js");
    const brand = await screen.findByText("OpenResus", { selector: "header span" });
    expect(root.contains(brand)).toBe(true);
    expect(
      root.contains(
        screen.getByRole("heading", {
          name: "Acute care training on any screen",
        }),
      ),
    ).toBe(true);
    await settleLanding();
  });

  it("sets Zod to jitless when the entry is evaluated", async () => {
    z.config({ jitless: false });
    const root = document.createElement("div");
    root.id = "root";
    document.body.append(root);
    await import("./main.js");
    expect(z.core.globalConfig.jitless).toBe(true);
    await settleLanding();
  });

  it("fails with a clear error when index.html has no root element", async () => {
    await expect(import("./main.js")).rejects.toThrow('no element with id "root"');
  });
});
