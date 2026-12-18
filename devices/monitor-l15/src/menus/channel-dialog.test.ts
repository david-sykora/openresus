import { describe, expect, it } from "vitest";

import {
  holdOnToPowerOff,
  powerOn,
  profileWith,
  send,
  snapshotOf,
} from "../machine/harness.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import {
  chooseEntry,
  definedMenu,
  dropDownValue,
  dropDownValues,
  editingKind,
  highlightedRow,
  homeMachine,
  openAreaMenu,
  openMenuId,
  pressDial,
  rowIds,
  rowValue,
  turn,
} from "./area-menu-rig.test-support.js";
import {
  CHANNEL3_ECG_LEAD,
  WAVEFORM_ROW,
  channelChoiceOf,
  channelDialog,
  channelDialogState,
  channelSelectionOf,
} from "./channel-dialog.js";

import type { Harness } from "../machine/harness.test-support.js";
import type { SetupProfile } from "../setup-profile.js";

/** The sources of channels 2 and 3 a test sets in the profile. */
type Channels = Pick<SetupProfile["monitoring"], "channel2" | "channel3">;

function channelProfile(channels: Channels): SetupProfile {
  return { ...factoryProfile, monitoring: { ...factoryProfile.monitoring, ...channels } };
}

function sources(harness: Harness): Channels {
  const { channel2, channel3 } = snapshotOf(harness).context.settings;
  return { channel2, channel3 };
}

/** The channel dialog of channel 2 or 3 over a device with these sources. */
function dialogOn(area: "channel2" | "channel3", channels: Channels): Harness {
  const harness = homeMachine({ setup: channelProfile(channels) });
  openAreaMenu(harness, area);
  return harness;
}

const NONE: Channels = { channel2: "none", channel3: "none" };

describe("the channel dialog", () => {
  it("L15-TRD-006 L15-SCR-050 UI03 opens for channel 2 and channel 3 with the single row Waveform on it", () => {
    for (const area of ["channel2", "channel3"] as const) {
      const harness = dialogOn(area, NONE);
      expect(openMenuId(harness), area).toBe("channel");
      expect(definedMenu(harness).channel, area).toBe(area);
      expect(rowIds(harness)).toEqual([WAVEFORM_ROW]);
      expect(highlightedRow(harness)).toBe(WAVEFORM_ROW);
      expect(rowValue(harness, WAVEFORM_ROW)).toBe("none");
    }
  });

  it("L15-TRD-006 SC-080 the drop-down of channel 2 lists None, Cascading ECG, SpO2 and CO2; Trend and ART are not listed (not in 1.0)", () => {
    const harness = dialogOn("channel2", NONE);
    pressDial(harness);
    expect(editingKind(harness)).toBe("choice");
    expect(dropDownValues(harness)).toEqual(["none", "cascade", "spo2", "co2"]);
    expect(dropDownValue(harness)).toBe("none");
  });

  it("L15-TRD-006 SC-080 the drop-down of channel 3 lists None, ECG, SpO2 and CO2", () => {
    const harness = dialogOn("channel3", NONE);
    pressDial(harness);
    expect(dropDownValues(harness)).toEqual(["none", "ecg", "spo2", "co2"]);
  });

  it("L15-ECG-009 UI26 Cascading ECG continues channel 1 on channel 2", () => {
    const harness = dialogOn("channel2", NONE);
    chooseEntry(harness, "cascade");
    expect(sources(harness)).toEqual({ channel2: "cascade", channel3: "none" });
    expect(openMenuId(harness)).toBe("channel");
    expect(rowValue(harness, WAVEFORM_ROW)).toBe("cascade");
  });

  it("L15-TRD-006 UI26 each entry of channel 2 sets the source of channel 2 only", () => {
    for (const choice of ["none", "cascade", "spo2", "co2"] as const) {
      const harness = dialogOn("channel2", { channel2: "spo2", channel3: "co2" });
      chooseEntry(harness, choice);
      expect(sources(harness), choice).toEqual({ channel2: choice, channel3: "co2" });
    }
  });

  it("L15-TRD-006 UI26 each entry of channel 3 sets the source of channel 3 only; ECG shows lead II (OQ-352)", () => {
    const expected: readonly (readonly [string, Channels["channel3"]])[] = [
      ["none", "none"],
      ["ecg", "II"],
      ["spo2", "spo2"],
      ["co2", "co2"],
    ];
    for (const [choice, source] of expected) {
      const harness = dialogOn("channel3", { channel2: "cascade", channel3: "none" });
      chooseEntry(harness, choice);
      expect(sources(harness), choice).toEqual({ channel2: "cascade", channel3: source });
    }
    expect(CHANNEL3_ECG_LEAD).toBe("II");
  });

  it("L15-TRD-006 UI26 choosing CO2 on a channel puts the capnogram on it, so the CO2 area turns orange", () => {
    const harness = dialogOn("channel3", NONE);
    chooseEntry(harness, "co2");
    expect(snapshotOf(harness).context.settings.channel3).toBe("co2");
  });

  it("L15-TRD-006 OQ-358 the same source can be chosen for channels 2 and 3 without changing the other channel", () => {
    const harness = dialogOn("channel2", NONE);
    chooseEntry(harness, "co2");
    send(harness, { type: "press.home" });
    openAreaMenu(harness, "channel3");
    chooseEntry(harness, "co2");
    expect(sources(harness)).toEqual({ channel2: "co2", channel3: "co2" });
  });

  it("L15-TRD-006 UI12 the dialog stays open after a choice and opens on it the next time", () => {
    const harness = dialogOn("channel2", NONE);
    chooseEntry(harness, "spo2");
    expect(editingKind(harness)).toBeUndefined();
    expect(openMenuId(harness)).toBe("channel");
    pressDial(harness);
    expect(dropDownValue(harness)).toBe("spo2");
  });

  it("L15-TRD-006 the drop-down stops at the first and the last entry (no wrap)", () => {
    const harness = dialogOn("channel2", NONE);
    pressDial(harness);
    turn(harness, -1, 2);
    expect(dropDownValue(harness)).toBe("none");
    turn(harness, 1, 9);
    expect(dropDownValue(harness)).toBe("co2");
  });

  it("L15-TRD-006 a source the drop-down does not list opens it on its first entry", () => {
    const unlisted: readonly [Channels, "channel2" | "channel3"][] = [
      [{ channel2: "V1", channel3: "none" }, "channel2"],
      [{ channel2: "p1", channel3: "none" }, "channel2"],
      [{ channel2: "trend", channel3: "none" }, "channel2"],
      [{ channel2: "none", channel3: "aVR" }, "channel3"],
      [{ channel2: "none", channel3: "p2" }, "channel3"],
    ];
    for (const [channels, area] of unlisted) {
      const harness = dialogOn(area, channels);
      pressDial(harness);
      expect(dropDownValue(harness), `${channels.channel2}/${channels.channel3}`).toBe("none");
    }
  });

  it("L15-TRD-006 choosing an entry replaces a source the drop-down did not list", () => {
    const harness = dialogOn("channel2", { channel2: "p1", channel3: "none" });
    chooseEntry(harness, "none");
    expect(sources(harness).channel2).toBe("none");
  });

  it("L15-TRD-006 a lead other than II on channel 3 is unlisted, lead II is the entry ECG", () => {
    expect(channelChoiceOf("channel3", "II")).toBe("ecg");
    expect(channelChoiceOf("channel3", "III")).toBeUndefined();
    expect(channelChoiceOf("channel2", "II")).toBeUndefined();
    expect(channelChoiceOf("channel2", "cascade")).toBe("cascade");
    expect(channelChoiceOf("channel3", "cascade")).toBeUndefined();
    for (const source of ["none", "spo2", "co2"] as const) {
      expect(channelChoiceOf("channel2", source)).toBe(source);
    }
    for (const source of ["p1", "p2", "trend"] as const) {
      expect(channelChoiceOf("channel3", source)).toBeUndefined();
    }
  });

  it("L15-PWR-004 a power on within 30 s keeps the channels of the dialog, a power on after 30 s off takes the profile (L15-SET-071)", () => {
    const within = dialogOn("channel2", { channel2: "spo2", channel3: "co2" });
    chooseEntry(within, "none");
    send(within, { type: "press.home" });
    holdOnToPowerOff(within);
    powerOn(within);
    expect(sources(within)).toEqual({ channel2: "none", channel3: "co2" });
    const after = dialogOn("channel2", { channel2: "spo2", channel3: "co2" });
    chooseEntry(after, "none");
    send(after, { type: "press.home" });
    holdOnToPowerOff(after);
    after.clock.advanceBy(30_000);
    powerOn(after);
    expect(sources(after)).toEqual({ channel2: "spo2", channel3: "co2" });
  });

  it("L15-SCR-053 UI13 HOME closes the dialog and a drop-down that is open", () => {
    const harness = dialogOn("channel3", NONE);
    pressDial(harness);
    send(harness, { type: "press.home" });
    expect(openMenuId(harness)).toBeUndefined();
    expect(sources(harness)).toEqual(NONE);
  });

  it("L15-SCR-052 UI14 closes the dialog on the setup timeout, 5, 10 and 30 s", () => {
    for (const seconds of [5, 10, 30] as const) {
      const harness = homeMachine({ setup: profileWith({ menuTimeoutS: seconds }) });
      openAreaMenu(harness, "channel3");
      harness.clock.advanceBy(seconds * 1000 - 1);
      expect(openMenuId(harness), `${String(seconds)} s`).toBe("channel");
      harness.clock.advanceBy(1);
      expect(openMenuId(harness), `${String(seconds)} s`).toBeUndefined();
    }
  });

  it("L15-SCR-051 UI09 a dialog opened by a region while another menu is open replaces it", () => {
    const harness = homeMachine();
    send(harness, { type: "press.options" });
    send(harness, { type: "ui.open", id: "channel" });
    expect(openMenuId(harness)).toBe("channel");
  });
});

describe("the decoding of the channel dialog", () => {
  it("L15-TRD-006 reads the entries each channel offers and refuses the others", () => {
    expect(channelSelectionOf("channel2", WAVEFORM_ROW, "cascade")).toEqual({
      channel: "channel2",
      source: "cascade",
    });
    expect(channelSelectionOf("channel3", WAVEFORM_ROW, "cascade")).toBeUndefined();
    expect(channelSelectionOf("channel2", WAVEFORM_ROW, "ecg")).toBeUndefined();
    expect(channelSelectionOf("channel3", WAVEFORM_ROW, "ecg")).toEqual({
      channel: "channel3",
      source: "II",
    });
    expect(channelSelectionOf("channel3", WAVEFORM_ROW, "trend")).toBeUndefined();
    expect(channelSelectionOf("channel2", WAVEFORM_ROW, "art")).toBeUndefined();
    expect(channelSelectionOf("channel2", "other", "spo2")).toBeUndefined();
    expect(channelSelectionOf("channel2", WAVEFORM_ROW, 3)).toBeUndefined();
  });

  it("L15-TRD-006 builds a dialog per channel on the entry of the source", () => {
    expect(channelDialog("channel2").titleKey).toBe("device.monitorL15.menu.channel.title");
    expect(channelDialogState("channel2", "co2").values.get(WAVEFORM_ROW)).toBe("co2");
    expect(channelDialogState("channel3", "II").values.get(WAVEFORM_ROW)).toBe("ecg");
    expect(channelDialogState("channel3", "V4").values.get(WAVEFORM_ROW)).toBe("none");
  });
});
