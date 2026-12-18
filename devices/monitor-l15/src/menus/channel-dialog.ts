import { createMenuState } from "@openresus/device-sdk";
import type { MenuChoice, MenuDefinition, MenuState, MenuValue } from "@openresus/device-sdk";

import type { SetupProfile } from "../setup-profile.js";

/** The ID of the row of the channel dialog (SC-079). */
export const WAVEFORM_ROW = "waveform";

/** The channels that have a dialog: channels 2 and 3 (channel 1 has no menu, UI05). */
export type LowerChannel = "channel2" | "channel3";

/** What a lower channel is set to (L15-SET-071); channel 2 also knows the cascade. */
export type ChannelSource = SetupProfile["monitoring"]["channel2"];

/** The settings of the two lower channels, as `RestorableSettings` keeps them. */
export interface ChannelSettings {
  readonly channel2: SetupProfile["monitoring"]["channel2"];
  readonly channel3: SetupProfile["monitoring"]["channel3"];
}

/** The entries of the drop-down of channel 2; `ART` and `Trend` are not in 1.0 (docs/ideas.md). */
export type Channel2Choice = "none" | "cascade" | "spo2" | "co2";

/** The entries of the drop-down of channel 3; `Trend` is not in 1.0 (docs/ideas.md). */
export type Channel3Choice = "none" | "ecg" | "spo2" | "co2";

/** An entry of the `Waveform` drop-down. */
export type ChannelChoice = Channel2Choice | Channel3Choice;

/**
 * The lead that the entry `ECG` of channel 3 shows: lead II, whatever channel 1
 * shows (OQ-352).
 */
export const CHANNEL3_ECG_LEAD = "II";

/** The entries of channel 2 in the order of the drop-down (L15-TRD-006, SC-080). */
const CHANNEL2_CHOICES: readonly Channel2Choice[] = ["none", "cascade", "spo2", "co2"];

/** The entries of channel 3 in the order of the drop-down (L15-TRD-006, SC-080). */
const CHANNEL3_CHOICES: readonly Channel3Choice[] = ["none", "ecg", "spo2", "co2"];

/** The text of an entry of the drop-down. */
function labelOf(choice: ChannelChoice): MenuChoice["labelKey"] {
  switch (choice) {
    case "none":
      return "device.monitorL15.menu.channel.waveform.none";
    case "cascade":
      return "device.monitorL15.menu.channel.waveform.cascadingEcg";
    case "ecg":
      return "device.monitorL15.menu.channel.waveform.ecg";
    case "spo2":
      return "device.monitorL15.menu.channel.waveform.spo2";
    case "co2":
      return "device.monitorL15.menu.channel.waveform.co2";
  }
}

/** Channel 2 was set to a source (UI26). */
export interface Channel2Selection {
  readonly channel: "channel2";
  readonly source: SetupProfile["monitoring"]["channel2"];
}

/** Channel 3 was set to a source (UI26). */
export interface Channel3Selection {
  readonly channel: "channel3";
  readonly source: SetupProfile["monitoring"]["channel3"];
}

/** What a select intent of the channel dialog sets. */
export type ChannelSelection = Channel2Selection | Channel3Selection;

/**
 * What a lower channel is set to.
 *
 * @param settings - The settings of the device.
 * @param channel - Channel 2 or channel 3.
 * @returns The source of that channel.
 */
export function sourceOfChannel(settings: ChannelSettings, channel: LowerChannel): ChannelSource {
  return channel === "channel3" ? settings.channel3 : settings.channel2;
}

function choicesOf(channel: LowerChannel): readonly ChannelChoice[] {
  return channel === "channel2" ? CHANNEL2_CHOICES : CHANNEL3_CHOICES;
}

/**
 * The channel dialog (SC-079, L15-TRD-006): the single row `Waveform` with the drop-down of its
 * channel. The row `Trend` and the entry `ART` are not offered: they are not in 1.0 (docs/ideas.md).
 *
 * @param channel - Channel 2 or channel 3.
 * @returns The menu definition.
 */
export function channelDialog(channel: LowerChannel): MenuDefinition {
  return {
    id: "channel",
    titleKey: "device.monitorL15.menu.channel.title",
    items: [
      {
        id: WAVEFORM_ROW,
        kind: "valueChoice",
        labelKey: "device.monitorL15.menu.channel.row.waveform",
        choices: choicesOf(channel).map((choice) => ({
          value: choice,
          labelKey: labelOf(choice),
        })),
        initialValue: "none",
      },
    ],
    initialIndex: 0,
  };
}

/**
 * The entry of the drop-down that a source belongs to.
 *
 * @param channel - Channel 2 or channel 3.
 * @param source - What the channel is set to.
 * @returns The entry; `undefined` for a source the drop-down does not list (an ECG lead on channel
 * 2, a lead other than II on channel 3, P1, P2 or a trend).
 */
export function channelChoiceOf(
  channel: LowerChannel,
  source: ChannelSource,
): ChannelChoice | undefined {
  if (source === "cascade") {
    return channel === "channel2" ? "cascade" : undefined;
  }
  if (source === CHANNEL3_ECG_LEAD) {
    return channel === "channel3" ? "ecg" : undefined;
  }
  return source === "none" || source === "spo2" || source === "co2" ? source : undefined;
}

/**
 * The channel dialog with the source in force.
 *
 * @param channel - Channel 2 or channel 3.
 * @param source - What the channel is set to. A source that is not an entry of the drop-down
 * leaves the row on its first entry, so the drop-down opens on it.
 * @returns The open menu state with `Waveform` highlighted.
 */
export function channelDialogState(channel: LowerChannel, source: ChannelSource): MenuState {
  const choice = channelChoiceOf(channel, source) ?? "none";
  return createMenuState(
    channelDialog(channel),
    new Map<string, MenuValue>([[WAVEFORM_ROW, choice]]),
  );
}

/**
 * Reads what a select intent of the channel dialog sets.
 *
 * @param channel - Channel 2 or channel 3.
 * @param address - The address of the row.
 * @param value - The value of the intent.
 * @returns The source the entry stands for; `undefined` for another row or an entry the channel
 * does not offer.
 */
export function channelSelectionOf(
  channel: LowerChannel,
  address: string,
  value: MenuValue | undefined,
): ChannelSelection | undefined {
  if (address !== WAVEFORM_ROW) {
    return undefined;
  }
  if (channel === "channel2") {
    const choice = CHANNEL2_CHOICES.find((entry) => entry === value);
    return choice === undefined ? undefined : { channel, source: choice };
  }
  const choice = CHANNEL3_CHOICES.find((entry) => entry === value);
  return choice === undefined
    ? undefined
    : { channel, source: choice === "ecg" ? CHANNEL3_ECG_LEAD : choice };
}
