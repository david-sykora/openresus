import { cleanup, render, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { MONITOR_CAPABILITIES, builtinSetupProfilesOf } from "@openresus/protocol";
import type { DeviceId, MonitorCapabilities } from "@openresus/protocol";

import { findDeviceDefinition } from "../../devices/registry.js";
import { TranslatorContext } from "../../i18n/translator-context.js";
import { monitorB8Definition } from "../preparation/fake-registry.test-support.js";
import { ProfileCard } from "./ProfileCard.js";

import type { JsonValue } from "../settings/json-value.js";
import type { ProfileLoad } from "../settings/load-profile.js";

afterEach(() => {
  cleanup();
});

const { "monitor-l15": WITH_THERAPY } = MONITOR_CAPABILITIES;
const { "monitor-b8": WITHOUT_THERAPY } = MONITOR_CAPABILITIES;

function loadedFactory(model: DeviceId): ProfileLoad {
  const profile: JsonValue = structuredClone(
    builtinSetupProfilesOf(model).find((entry) => entry.id === "factory")?.profile ?? {},
  );
  return { kind: "ready", profile, builtin: true, name: undefined };
}

function chipCaptions(model: DeviceId, capabilities: MonitorCapabilities): string[] {
  const definition = model === "monitor-b8" ? monitorB8Definition() : findDeviceDefinition(model);
  render(() => (
    <TranslatorContext.Provider value={createTranslator({ locale: "en", catalogues })}>
      <ProfileCard
        deviceName="Test monitor"
        model={model}
        capabilities={capabilities}
        definition={definition}
        profileId="factory"
        profiles={[]}
        values={loadedFactory(model)}
        enabled
        editDisabled={false}
        onSelect={() => undefined}
        onEdit={() => undefined}
      />
    </TranslatorContext.Provider>
  ));
  const chips = screen.getByRole("list", { name: "Profile summary" });
  return within(chips)
    .getAllByRole("listitem")
    .map((chip) => chip.querySelector("span")?.textContent ?? "");
}

describe("NT-07 the chips of the profile card follow the session capabilities", () => {
  it("NT-07 leaves out the energy and the metronome chip in a session without shock and metronome", () => {
    expect(chipCaptions("monitor-b8", WITHOUT_THERAPY)).toEqual([
      "Start",
      "Default mode",
      "ECG transmission target",
    ]);
  });

  it("NT-07 shows the MonitorB8 start chip and the dash for mode and transmission", () => {
    chipCaptions("monitor-b8", WITHOUT_THERAPY);

    const chips = screen.getAllByRole("listitem").map((chip) => chip.textContent);
    expect(chips[0]).toMatch(/^Start/u);
    expect(chips[0]).not.toMatch(/–$/u);
    expect(chips.slice(1)).toEqual(["Default mode–", "ECG transmission target–"]);
  });

  it("NT-07 keeps all five chips in order for a session with therapy", () => {
    expect(chipCaptions("monitor-l15", WITH_THERAPY)).toEqual([
      "Start",
      "Default mode",
      "Energy",
      "Metronome",
      "ECG transmission target",
    ]);
  });

  it("NT-07 keeps the chips of a joined MonitorL15 in a MonitorB8 session (the union)", () => {
    expect(chipCaptions("monitor-b8", WITH_THERAPY)).toHaveLength(5);
  });

  it("NT-07 leaves out only the chip of the capability that is missing", () => {
    expect(chipCaptions("monitor-l15", { ...WITH_THERAPY, metronome: false })).toEqual([
      "Start",
      "Default mode",
      "Energy",
      "ECG transmission target",
    ]);
  });
});
