import { Show } from "solid-js";

import type { Clock } from "@openresus/kernel";
import type {
  EcgPathologyValue,
  PresetSummary,
  RhythmSummary,
  ShockOutcome,
} from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { DisclosureToggle } from "../../ui/Disclosure.js";
import { sessionCapabilities } from "../shell/session-capabilities.js";
import { IschemiaSection } from "./ischemia/IschemiaSection.js";
import { NextShockSection } from "./NextShockSection.js";
import { PacingRow } from "./pacing/PacingRow.js";
import styles from "./rhythm-column.module.css";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** Props of {@link AdvancedContent} (MX-32). */
export interface AdvancedContentProps {
  readonly client: InstructorSessionClient;
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
  readonly enabled: boolean;
  readonly shockBusy: boolean;
  readonly ecgBusy: boolean;
  readonly clock: Clock;
  readonly onSetNextShock: (outcome: ShockOutcome | null) => void;
  readonly onSetEcgPathology: (value: EcgPathologyValue) => Promise<boolean>;
  readonly onOpenPacing: () => void;
}

/**
 * The content of the open "Advanced", in this order: "After the next shock" (only while a monitor
 * of the session can shock, NT-02), "Myocardial ischemia" and the row "Pacing" (only while one can
 * pace, NT-03), which opens the Pacing dialog (MX-32).
 */
export const AdvancedContent: Component<AdvancedContentProps> = (props) => {
  const can = (): ReturnType<typeof sessionCapabilities> =>
    sessionCapabilities(props.client.sessionState());
  return (
    <div class={styles["advancedBody"]}>
      <Show when={can().shock}>
        <NextShockSection
          rhythms={props.rhythms}
          presets={props.presets}
          outcome={props.client.shockState()?.nextOutcome}
          disabled={!props.enabled}
          busy={props.shockBusy}
          onSet={props.onSetNextShock}
        />
      </Show>
      <IschemiaSection
        snapshot={props.client.snapshot()}
        enabled={props.enabled}
        busy={props.ecgBusy}
        clock={props.clock}
        onSet={props.onSetEcgPathology}
      />
      <Show when={can().pacing}>
        <PacingRow response={props.client.snapshot()?.pacingResponse} onOpen={props.onOpenPacing} />
      </Show>
    </div>
  );
};

/** Props of {@link AdvancedToggle}. */
export interface AdvancedToggleProps {
  readonly open: boolean;
  /** The id of the region the toggle controls. */
  readonly regionId: string;
  readonly onToggle: (open: boolean) => void;
}

/** The toggle "Advanced" (MX-32): in the rhythm card below 700 px, in its own row from it. */
export const AdvancedToggle: Component<AdvancedToggleProps> = (props) => {
  const { t } = useTranslator();
  return (
    <DisclosureToggle
      label={t("controlPanel.patient.advanced")}
      open={props.open}
      regionId={props.regionId}
      onToggle={props.onToggle}
    />
  );
};

/** Props of {@link AdvancedDisclosure}. */
export interface AdvancedDisclosureProps extends AdvancedContentProps {
  readonly open: boolean;
  readonly onToggle: (open: boolean) => void;
  /** The id of the region; the owner of the toggle in the card needs it. */
  readonly regionId: string;
  /** The toggle stands elsewhere (in the rhythm card below 700 px), so the disclosure draws only the region. */
  readonly toggleElsewhere: boolean;
}

/**
 * The toggle "Advanced" and the region it opens, two blocks of the rhythm column one after the
 * other (MX-32). The content is built only while the region is open; the toggle works while the
 * panel is not joined (MX-36). Below 700 px the toggle stands in the rhythm card and only the
 * region comes after the quick rhythms.
 */
export const AdvancedDisclosure: Component<AdvancedDisclosureProps> = (props) => {
  const regionId = (): string => props.regionId;
  return (
    <>
      <Show when={!props.toggleElsewhere}>
        <div class={styles["advancedToggle"]}>
          <AdvancedToggle open={props.open} regionId={regionId()} onToggle={props.onToggle} />
        </div>
      </Show>
      <div id={regionId()} class={styles["advanced"]} hidden={!props.open}>
        <Show when={props.open}>
          <AdvancedContent {...props} />
        </Show>
      </div>
    </>
  );
};
