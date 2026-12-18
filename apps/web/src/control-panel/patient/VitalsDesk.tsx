import { Index, Show, createSignal, createUniqueId } from "solid-js";

import type { Clock } from "@openresus/kernel";
import type { PartialNumericVitals, PresetSummary, RhythmSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { DisclosureRegion } from "../../ui/Disclosure.js";
import { AdvancedButton } from "../device/sensors/AdvancedButton.js";
import { PadsCard } from "../device/sensors/PadsCard.js";
import { SensorDialogs } from "../device/sensors/SensorDialogs.js";
import { SensorSlot } from "../device/sensors/SensorSlot.js";
import { createSensorControls } from "../device/sensors/use-sensor-controls.js";
import { PANEL_WIDTHS_PX } from "../shell/panel-widths.js";
import { useMinWidth } from "../shell/use-min-width.js";
import { CHANNEL_KEYS } from "./channel-model.js";
import { sensorOfChannel } from "./channel-sensor.js";
import { channelOf } from "./desk-actions.js";
import styles from "./desk.module.css";
import { DeskAdvanced } from "./DeskAdvanced.js";
import { DeskChannel } from "./DeskChannel.js";
import { DeskDraftControls } from "./DeskDraftControls.js";
import { DeskHeader } from "./DeskHeader.js";
import { forceMeasurableMode } from "./force-measurable.js";
import { createDeskController } from "./use-desk-controller.js";
import { VitalEntryDialog } from "./VitalEntryDialog.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { SensorControls, SensorDialogName } from "../device/sensors/use-sensor-controls.js";
import type { ChangeTimeMs } from "./change-time.js";
import type { ChannelModel } from "./channel-model.js";
import type { ChannelActions } from "./DeskChannel.js";
import type { ArtefactFlag } from "./patient-commands.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link VitalsDesk}. */
export interface VitalsDeskProps {
  readonly client: InstructorSessionClient;
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
  /** The panel is joined. */
  readonly enabled: boolean;
  /** A patient command is in flight. */
  readonly busy: boolean;
  readonly changeTime: ChangeTimeMs;
  /** The session time, for the time left of a trend. */
  readonly nowMs: number;
  readonly clock: Clock;
  readonly onChangeTime: (value: ChangeTimeMs) => void;
  readonly onApplyPreset: (presetId: string, transitionMs: ChangeTimeMs) => void;
  /** Sends `setVitals`; resolves to whether the session accepted it. */
  readonly onSendVitals: (vitals: PartialNumericVitals) => Promise<boolean>;
  readonly onSetArtefact: (flag: ArtefactFlag, value: boolean) => Promise<boolean>;
  readonly onForceMeasurable: (forced: boolean) => void;
  readonly onVitalRefusal: () => void;
}

/** Props of {@link Channels}. */
interface ChannelsProps {
  readonly channels: readonly ChannelModel[];
  readonly layout: "column" | "row";
  readonly busy: boolean;
  readonly enabled: boolean;
  readonly actions: ChannelActions;
  readonly sensors: SensorControls;
}

/** The dialog a channel's sliders icon opens: the ECG leads of HR, the NIBP of NIBP; the others have none (MX-67). */
const ADVANCED_DIALOGS: ReadonlyMap<ChannelModel["key"], SensorDialogName> = new Map([
  ["hr", "ecg"],
  ["bp", "nibp"],
]);

/** Props of {@link AdvancedRegion}. */
interface AdvancedRegionProps extends VitalsDeskProps {
  readonly open: boolean;
  readonly regionId: string;
}

/** The panel "Advanced" under the header: shock, artefacts and the forced measurement (MX-45). */
const AdvancedRegion: Component<AdvancedRegionProps> = (props) => {
  const snapshot = (): ReturnType<InstructorSessionClient["snapshot"]> => props.client.snapshot();
  return (
    <div class={styles["advancedSlot"]}>
      <DisclosureRegion open={props.open} regionId={props.regionId}>
        <DeskAdvanced
          client={props.client}
          presets={props.presets}
          flags={snapshot()?.flags}
          changeTime={props.changeTime}
          enabled={props.enabled}
          busy={props.busy}
          forced={forceMeasurableMode(snapshot()) === "forced"}
          onApplyPreset={props.onApplyPreset}
          onSetArtefact={props.onSetArtefact}
          onForceMeasurable={props.onForceMeasurable}
          onRefusal={props.onVitalRefusal}
        />
      </DisclosureRegion>
    </div>
  );
};

/** The sliders icon of a channel that has advanced settings (MX-67). */
function advancedOf(sensors: SensorControls, channel: ChannelModel): JSX.Element | undefined {
  const dialog = ADVANCED_DIALOGS.get(channel.key);
  return dialog === undefined ? undefined : (
    <AdvancedButton sensors={sensors} dialog={dialog} name={channel.name} />
  );
}

/**
 * The channel area: the six channels in a fixed order, each kept in the page while its values
 * change, then the pads card (MX-66), which is the last card of the area and so of the phone's
 * column.
 */
const Channels: Component<ChannelsProps> = (props) => {
  return (
    <div class={styles["channels"]} data-pads={props.sensors.padsShown() ? "" : undefined}>
      <Index each={CHANNEL_KEYS}>
        {(key) => (
          <Show when={channelOf(props.channels, key())}>
            {(channel) => (
              <DeskChannel
                channel={channel()}
                layout={props.layout}
                busy={props.busy}
                enabled={props.enabled}
                actions={props.actions}
                sensor={<SensorSlot sensors={props.sensors} kind={sensorOfChannel(key())} />}
                advanced={advancedOf(props.sensors, channel())}
              />
            )}
          </Show>
        )}
      </Index>
      <PadsCard sensors={props.sensors} />
    </div>
  );
};

/**
 * "Vital signs", the mixing desk (MX-38..MX-60): the header with the mode, "Change over" and
 * "Advanced", the panel under it, the bar of the unsent drafts and the six channels HR, SpO2, NIBP,
 * EtCO2, RR and T. Faders and − and + are coalesced as the rows were (CF-11, MX-43); with a change
 * time other than "Immediate" a drag sends once, on release. In "Prepare and send" they make drafts
 * instead (MX-54).
 */
export const VitalsDesk: Component<VitalsDeskProps> = (props) => {
  const { t } = useTranslator();
  const tablet = useMinWidth(PANEL_WIDTHS_PX.tablet);
  const regionId = createUniqueId();
  const [advancedOpen, setAdvancedOpen] = createSignal(false);
  const desk = createDeskController(props);
  const sensors = createSensorControls(props);
  const { drafts, draftControls } = desk;
  const preparing = (): boolean => drafts.mode() === "prepare";
  return (
    <section class={styles["desk"]} aria-label={t("controlPanel.patient.vitalsCard")}>
      <DeskHeader
        mode={drafts.mode()}
        onMode={draftControls.chooseMode}
        changeTime={props.changeTime}
        disabled={!props.enabled || props.busy}
        onChangeTime={props.onChangeTime}
        advancedOpen={advancedOpen()}
        regionId={regionId}
        onToggleAdvanced={setAdvancedOpen}
      />
      <AdvancedRegion {...props} open={advancedOpen()} regionId={regionId} />
      <DeskDraftControls
        drafts={drafts}
        controls={draftControls}
        compact={!tablet()}
        connectionLost={props.client.state() === "reconnecting"}
      />
      <Channels
        channels={desk.channels()}
        layout={tablet() ? "column" : "row"}
        busy={props.busy}
        enabled={props.enabled}
        actions={desk.actions}
        sensors={sensors}
      />
      <SensorDialogs sensors={sensors} />
      <VitalEntryDialog
        request={desk.entry()}
        applyLabel={t(preparing() ? "controlPanel.patient.prepare" : "controlPanel.patient.apply")}
        onClose={desk.closeEntry}
      />
    </section>
  );
};
