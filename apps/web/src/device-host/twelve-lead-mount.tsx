import { Show, createMemo } from "solid-js";

import type { DeviceInstance, DeviceManifest, TwelveLeadPublication } from "@openresus/device-sdk";
import { TwelveLeadView } from "@openresus/device-sdk/twelve-lead";
import type { TwelveLeadEntry, TwelveLeadRecord } from "@openresus/device-sdk/twelve-lead";
import type { TranslationKey } from "@openresus/i18n";
import type { ReportId } from "@openresus/protocol";

import { useTranslator } from "../i18n/translator-context.js";
import { titleText } from "./title-text.js";

import type { Component } from "solid-js";

/**
 * Numbers records `#1..#n` in the order they appear on the page: a record keeps the
 * number it got when it first appeared, and a new one gets the next free number.
 *
 * @param records - The records the device publishes now.
 * @param known - The numbers handed out so far; it grows with every new record.
 * @returns The records with their numbers, in the order given.
 */
export function numberRecords(
  records: readonly TwelveLeadRecord[],
  known: Map<ReportId, number>,
): readonly TwelveLeadEntry[] {
  return records.map((record): TwelveLeadEntry => {
    const existing = known.get(record.id);
    const number = existing ?? known.size + 1;
    known.set(record.id, number);
    return { record, number };
  });
}

/** Props of {@link TwelveLeadMount}. */
export interface TwelveLeadMountProps {
  /** What the running device publishes. */
  readonly publication: TwelveLeadPublication;
  /** The `titleKey` of the device's manifest: the model name in the list. */
  readonly titleKey: TranslationKey;
  /** Starts with the list open (the developer page). */
  readonly initialListOpen?: boolean;
}

/**
 * Mounts the shared 12-lead view for a device that publishes records: numbers the
 * records, names the model from the manifest and gives the view the device's open request. The
 * view keeps only its own state; nothing is sent to the server and the device is never touched.
 * A new mount starts with no numbers, so a reload starts with no record (TL-02).
 */
export const TwelveLeadMount: Component<TwelveLeadMountProps> = (props) => {
  const translator = useTranslator();
  const numbers = new Map<ReportId, number>();
  const entries = createMemo(() => numberRecords(props.publication.records(), numbers));
  return (
    <TwelveLeadView
      entries={entries()}
      openRequest={props.publication.openRequest()}
      modelName={titleText(translator, props.titleKey)}
      translator={translator}
      {...(props.initialListOpen === undefined ? {} : { initialListOpen: props.initialListOpen })}
    />
  );
};

/** Props of {@link InstanceTwelveLead}. */
export interface InstanceTwelveLeadProps {
  /** The running device. */
  readonly instance: DeviceInstance<unknown>;
  /** The manifest of the device's model. */
  readonly manifest: DeviceManifest;
}

/** The 12-lead mount of a running device; nothing when the device publishes no records (TL-11). */
export const InstanceTwelveLead: Component<InstanceTwelveLeadProps> = (props) => (
  <Show when={props.instance.twelveLead}>
    {(publication) => (
      <TwelveLeadMount publication={publication()} titleKey={props.manifest.titleKey} />
    )}
  </Show>
);
