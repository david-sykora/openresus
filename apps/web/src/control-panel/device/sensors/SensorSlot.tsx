import { Show, createEffect, createSignal, untrack } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { useTranslator } from "../../../i18n/translator-context.js";
import { SensorSwitch } from "../../../ui/SensorSwitch.js";
import { sensorAttached } from "../../patient/channel-sensor.js";
import { createPendingToggle } from "../../pending-toggle.js";
import { ecgLeadsValue } from "../ecg-leads.js";

import type { SensorKind } from "../../patient/channel-sensor.js";
import type { SensorControls } from "./use-sensor-controls.js";
import type { Component } from "solid-js";

/** Props of {@link SensorSlot}. */
export interface SensorSlotProps {
  readonly sensors: SensorControls;
  /** The sensor of the channel; `undefined` is the dashed "no sensor" slot of RR. */
  readonly kind: SensorKind | undefined;
}

/** Props of {@link SensorToggle}. */
interface SensorToggleProps {
  readonly sensors: SensorControls;
  readonly kind: SensorKind;
}

/** What a switch is called, "ECG leads" (MX-61). */
function labelOf(t: Translator["t"], kind: SensorKind): string {
  switch (kind) {
    case "ecgLeads":
      return t("controlPanel.device.ecgLeads");
    case "spo2Probe":
      return t("controlPanel.device.spo2");
    case "nibpCuff":
      return t("controlPanel.device.nibp");
    case "co2Line":
      return t("controlPanel.device.co2");
    case "tempProbe":
      return t("controlPanel.device.temp");
    default: {
      const unexpected: never = kind;
      return unexpected;
    }
  }
}

/** Sends the change of a switch: the cable "None" for the ECG (it is only turned off here), else `setAttachment`. */
function sendChange(sensors: SensorControls, kind: SensorKind, wanted: boolean): Promise<boolean> {
  return kind === "ecgLeads"
    ? sensors.setEcgLeads(ecgLeadsValue("none", []))
    : sensors.setAttachment(kind, wanted);
}

/**
 * One sensor switch with an optimistic state (`createPendingToggle`). A probe sends
 * `setAttachment`; the ECG switch sends "None" when it is turned off and opens the ECG dialog when
 * it is turned on, so nothing is sent before "Apply" (MX-63). While a command waits for its answer
 * the switch is busy (MX-03); while the controls are disabled it is described by the reason
 * (MX-68).
 */
const SensorToggle: Component<SensorToggleProps> = (props) => {
  const { t } = useTranslator();
  const [inFlight, setInFlight] = createSignal(false);
  const toggle = untrack(() =>
    createPendingToggle({
      clock: props.sensors.client.clock,
      snapshotSeq: () => props.sensors.client.snapshot()?.seq ?? 0,
      send: async (wanted) => {
        setInFlight(true);
        try {
          return await sendChange(props.sensors, props.kind, wanted);
        } finally {
          setInFlight(false);
        }
      },
      // The command already reported the refusal to the desk, which tells the assistive technology.
      onRefusal: () => undefined,
    }),
  );
  createEffect(() => {
    toggle.onSnapshotSeq(props.sensors.client.snapshot()?.seq ?? 0);
  });
  const attached = (): boolean => {
    const attachments = props.sensors.attachments();
    return attachments !== undefined && sensorAttached(attachments, props.kind);
  };
  const shown = (): boolean => toggle.wanted() ?? attached();
  const stateText = (): string => {
    if (props.sensors.disabled()) {
      return t("controlPanel.device.afterConnect");
    }
    return shown() ? t("controlPanel.device.on") : t("controlPanel.device.off");
  };
  return (
    <SensorSwitch
      label={labelOf(t, props.kind)}
      checked={shown()}
      pending={inFlight()}
      disabled={props.sensors.disabled()}
      stateText={stateText()}
      onChange={(next) => {
        if (props.kind === "ecgLeads" && next) {
          props.sensors.openEcgOn();
        } else {
          toggle.press(attached());
        }
      }}
    />
  );
};

/**
 * The slot on top of a channel (MX-61): the sensor switch of the channel, or the dashed placeholder
 * "no sensor" for RR, which has no sensor of its own and follows Capnography.
 */
export const SensorSlot: Component<SensorSlotProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Show
      when={props.kind}
      fallback={<SensorSwitch variant="placeholder" label={t("controlPanel.device.sensorNone")} />}
    >
      {(kind) => <SensorToggle sensors={props.sensors} kind={kind()} />}
    </Show>
  );
};
