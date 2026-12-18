import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { TEST_DEVICE_INSTANCE_ID } from "../../session/fixtures.test-support.js";
import {
  SECOND_DEVICE_ID,
  deviceWire,
  renderOnClient,
  rhythmAdvanced,
  snapshotOf,
} from "./pacing/pacing.test-support.js";
import { PatientTab } from "./PatientTab.js";

import type { RenderedOnClient } from "./pacing/pacing.test-support.js";

afterEach(() => {
  cleanup();
});

/** The run screen in a session whose first joined device is of the given model, with more devices joined. */
function tab(
  model: string,
  devices: readonly Readonly<Record<string, unknown>>[] = [],
): RenderedOnClient {
  const rendered = renderOnClient(
    (fake, enabled) => (
      <PatientTab client={fake.client} rhythms={[]} presets={[]} enabled={enabled()} />
    ),
    {
      snapshot: snapshotOf(),
      devices: [{ ...deviceWire(TEST_DEVICE_INSTANCE_ID), deviceId: model }, ...devices],
    },
  );
  fireEvent.click(advanced());
  return rendered;
}

const nextShock = (): HTMLElement | null => screen.queryByText("After the next shock");
const pacing = (): HTMLElement | null => screen.queryByRole("button", { name: /^Pacing/u });
const advancedRegion = (): HTMLElement => {
  const id = advanced().getAttribute("aria-controls");
  const region = id === null ? null : document.getElementById(id);
  if (region === null) {
    throw new Error("The region of Advanced is missing");
  }
  return region;
};
const advanced = rhythmAdvanced;

describe("NT-02 the next-shock section follows the session capability shock", () => {
  it("MP-11 NT-02 MX-32 is not rendered in a session with only a MonitorB8 joined", () => {
    tab("monitor-b8");

    expect(nextShock()).toBeNull();
    expect(screen.getByText("Patient rhythm")).toBeDefined();
    expect(screen.getByRole("button", { name: /^Change/u })).toBeDefined();
  });

  it("NT-02 MX-32 the open Advanced keeps its other blocks in order, without a gap", () => {
    tab("monitor-b8");

    expect(advancedRegion().querySelectorAll("section")).toHaveLength(1);
    expect(within(advancedRegion()).getAllByRole("region")).toHaveLength(1);
  });

  it.each(["monitor-l15", "monitor-c3", "monitor-d3"])(
    "NT-02 FD-10 MX-32 is rendered in a %s session, before the ischemia",
    (model) => {
      tab(model);

      expect(nextShock()).not.toBeNull();
      const body = screen.getByRole("region", { name: "Myocardial ischemia" }).parentElement;
      expect(body?.firstElementChild?.getAttribute("aria-labelledby")).toBe(nextShock()?.id);
    },
  );

  it("NT-02 comes back when a MonitorL15 is joined to a MonitorB8 session", () => {
    tab("monitor-b8", [deviceWire(SECOND_DEVICE_ID)]);

    expect(nextShock()).not.toBeNull();
  });
});

describe("NT-03 the Pacing row follows the session capability pacing", () => {
  it("NT-03 MX-32 is not rendered in a MonitorB8 session; Myocardial ischemia is the only block", () => {
    tab("monitor-b8");

    expect(pacing()).toBeNull();
    expect(advancedRegion().querySelectorAll("section")).toHaveLength(1);
  });

  it.each(["monitor-l15", "monitor-c3", "monitor-d3"])(
    "NT-03 FD-10 MX-32 is rendered in a %s session after the ischemia block",
    (model) => {
      tab(model);

      const row = pacing();
      expect(row).not.toBeNull();
      const ischemia = screen.getByRole("region", { name: "Myocardial ischemia" });
      expect(
        ischemia.compareDocumentPosition(row ?? ischemia) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).not.toBe(0);
    },
  );

  it("NT-03 comes back when a MonitorL15 is joined to a MonitorB8 session", () => {
    tab("monitor-b8", [deviceWire(SECOND_DEVICE_ID)]);

    expect(pacing()).not.toBeNull();
  });
});
