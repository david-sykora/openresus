import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { FullCatalogues } from "../../i18n/catalogues.test-support.js";
import { createFakeInstructorClient } from "../client/fake-instructor-client.test-support.js";
import { ConnectionBanner } from "./ConnectionBanner.js";
import { RunBar } from "./RunBar.js";

afterEach(() => {
  cleanup();
});

const LOST = "The connection to the training ended. Reload the page to join again.";

describe("MX-85 the bar of a connection that is over for good", () => {
  it("MX-85 shows the text and Reload on the run screen once the panel was refused after it had joined", () => {
    const fake = createFakeInstructorClient({ clock: createFakeClock(), startedAtMs: 0 });
    let reloads = 0;
    render(() => (
      <FullCatalogues>
        <RunBar
          client={fake.client}
          onOpenDebriefing={() => undefined}
          reload={() => {
            reloads += 1;
          }}
        />
      </FullCatalogues>
    ));
    expect(screen.queryByText(LOST)).toBeNull();
    fake.setLink("refused");
    const bar = screen.getByRole("status");
    expect(bar.getAttribute("data-kind")).toBe("lost");
    expect(bar.id).toBe("run-connection-banner");
    expect(screen.getByText(LOST)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(reloads).toBe(1);
  });

  it("SX-14 MX-85 shows the same text and Reload on the setup screen, and the lost connection while it joins again", () => {
    let reloads = 0;
    const { unmount } = render(() => (
      <FullCatalogues>
        <ConnectionBanner state="reconnecting" id="reason" />
      </FullCatalogues>
    ));
    expect(screen.getByRole("status").textContent).toBe("Connection lost – reconnecting…");
    unmount();
    render(() => (
      <FullCatalogues>
        <ConnectionBanner
          state="full"
          id="reason"
          reload={() => {
            reloads += 1;
          }}
        />
      </FullCatalogues>
    ));
    expect(
      screen.getByText(
        "The training already has the most control panels. Close another one and reload this page.",
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(reloads).toBe(1);
  });

  it("SX-14 shows nothing while the panel is joined or connecting", () => {
    render(() => (
      <FullCatalogues>
        <ConnectionBanner state="joined" />
        <ConnectionBanner state="connecting" />
      </FullCatalogues>
    ));
    expect(screen.queryByRole("status")).toBeNull();
  });
});
