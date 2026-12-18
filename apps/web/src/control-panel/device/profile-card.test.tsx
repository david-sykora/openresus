import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TEST_SESSION_ID } from "../../session/fixtures.test-support.js";
import { controlTokenKey } from "../shell/token-store.js";
import {
  DEVICE,
  SECOND_INSTANCE_ID,
  TOKEN,
  openDevices,
  runState,
  visit,
} from "./device.test-support.js";

const TIMEOUT = { timeout: 5_000 } as const;

const C3: Record<string, unknown> = {
  ...DEVICE,
  deviceInstanceId: SECOND_INSTANCE_ID,
  deviceId: "monitor-c3",
};

beforeEach(() => {
  visit("/");
  window.sessionStorage.setItem(controlTokenKey(TEST_SESSION_ID), TOKEN);
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

/** The chips of the profile card as [caption, value] pairs. */
function chipsOf(card: HTMLElement): (string | null)[][] {
  return within(card)
    .getAllByRole("listitem")
    .map((chip) => [...chip.querySelectorAll("span")].map((span) => span.textContent));
}

describe("PV-09 the profile card", { timeout: 20_000 }, () => {
  it("PV-09 MX-74 has the title with the name of the device, the profile select and the small Edit button, the paragraph, the hint and the chips", async () => {
    await openDevices(runState({ devices: [{ ...DEVICE, label: "Bed 1" }] }), 1600);
    const card = await screen.findByRole("region", { name: "Setup profile" }, TIMEOUT);
    const select = within(card).getByRole("combobox", { name: "Setup profile" });
    expect(select.closest("div[class*='profileSelect']")).not.toBeNull();
    expect(within(card).getByText("Bed 1").parentElement?.className).toContain("cardTitleName");
    expect(within(card).getByRole("button", { name: "Edit…" })).toBeTruthy();
    expect(
      within(card).getByText(
        "The monitor setup of a particular provider (ambulance service, hospital, training centre). The simulated monitor then behaves like the one the participants know from practice.",
      ),
    ).toBeTruthy();
    expect(
      within(card).getByText(
        "SpO2 and CO2 waveforms switch at once; other settings apply at the next power-on.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /⚙ Settings/u })).toBeNull();
    expect(screen.queryByRole("button", { name: "Connection QR" })).toBeNull();
  });

  it("PV-09 shows the summary chips of MonitorL15 from the profile in force", async () => {
    await openDevices(runState(), 1600);
    const card = await screen.findByRole("region", { name: "Setup profile" }, TIMEOUT);
    await waitFor(() => {
      expect(chipsOf(card)[0]?.[1]).toBe("Realistic");
    });
    expect(chipsOf(card)).toEqual([
      ["Start", "Realistic"],
      ["Default mode", "Manual"],
      ["Energy", "200 J"],
      ["Metronome", "on 30:2"],
      ["ECG transmission target", "Site 1"],
    ]);
  });

  it("PV-09 follows the profile of the device: ALS training starts instantly and sends to its station", async () => {
    await openDevices(runState({ devices: [{ ...DEVICE, setupProfileId: "als-training" }] }), 1600);
    const card = await screen.findByRole("region", { name: "Setup profile" }, TIMEOUT);
    await waitFor(() => {
      expect(chipsOf(card)[0]?.[1]).toBe("Instant");
    });
    expect(chipsOf(card)[4]).toEqual(["ECG transmission target", "Cardiac centre"]);
  });

  it("PV-09 PV-04 C3-SET-156 shows the chips of MonitorC3 with a dash for the default mode and the first destination", async () => {
    await openDevices(runState({ devices: [C3] }), 1600);
    const card = await screen.findByRole("region", { name: "Setup profile" }, TIMEOUT);
    await waitFor(() => {
      expect(chipsOf(card)[0]?.[1]).toBe("Realistic");
    });
    expect(chipsOf(card)).toEqual([
      ["Start", "Realistic"],
      ["Default mode", "–"],
      ["Energy", "200 J"],
      ["Metronome", "Off"],
      ["ECG transmission target", "Site 1"],
    ]);
    expect(
      within(card).getByText(
        "Items of the Simulation group apply at once; other settings apply at the next power-on.",
      ),
    ).toBeTruthy();
  });

  it("ST-07 PV-09 shows the factory values of the stand-in for a deleted profile and names it deleted", async () => {
    await openDevices(
      runState({ devices: [{ ...DEVICE, setupProfileId: "custom-9a8b7c6d-gone" }] }),
      1600,
    );
    const card = await screen.findByRole("region", { name: "Setup profile" }, TIMEOUT);
    // A deleted profile shows the factory values of the stand-in, like the editor (ST-07).
    await waitFor(() => {
      expect(chipsOf(card)[0]?.[1]).toBe("Realistic");
    });
    const select = within(card).getByRole("combobox", { name: "Setup profile" });
    if (!(select instanceof HTMLSelectElement)) {
      throw new Error("expected a select");
    }
    expect(select.selectedOptions[0]?.textContent).toBe("Custom profile (deleted)");
  });

  it("PV-09 opens the explainer from the quiet link and the settings editor from Edit", async () => {
    await openDevices(runState(), 1600);
    const card = await screen.findByRole("region", { name: "Setup profile" }, TIMEOUT);
    fireEvent.click(within(card).getByRole("button", { name: "What does a profile set?" }));
    const dialog = await screen.findByRole("dialog", { name: "What a setup profile is" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    fireEvent.click(within(card).getByRole("button", { name: "Edit…" }));
    expect(
      await screen.findByRole("heading", { level: 2, name: /^Settings of monitor /u }, TIMEOUT),
    ).toBeTruthy();
  });
});
