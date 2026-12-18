import { untrack } from "solid-js";

import type { EcgLeadsDescription } from "@openresus/device-sdk";
import { emptyConditionsView } from "@openresus/protocol";
import type {
  EcgLeads,
  MonitorConditionsView,
  MonitorStatusView,
  SessionDevice,
} from "@openresus/protocol";

import { findDeviceDefinition } from "../../../devices/registry.js";
import { useServices } from "../../../services/services-context.js";
import { conditionsOfInstance } from "../conditions-of.js";
import { EcgLeadsDialog } from "../EcgLeadsDialog.js";
import { NibpDialog } from "../nibp/NibpDialog.js";
import { statusOfInstance } from "../status-strip-model.js";
import { PadsDialog } from "./PadsDialog.js";

import type { AppServices } from "../../../services/app-services.js";
import type { SensorControls } from "./use-sensor-controls.js";
import type { Component } from "solid-js";

/** Props of {@link SensorDialogs}. */
export interface SensorDialogsProps {
  readonly sensors: SensorControls;
}

/** What nothing is attached means for the form of the ECG dialog. */
const NO_LEADS: EcgLeads = { set: "none", off: [] };

/** The conditions of the controlled monitor; before the first `device:conditions`, the view in which nothing was set. */
function conditionsOf(sensors: SensorControls, device: SessionDevice): MonitorConditionsView {
  return (
    conditionsOfInstance(sensors.client.conditions(), device.deviceInstanceId) ??
    emptyConditionsView(device.deviceId)
  );
}

/** What the dialogs read of the controlled monitor: its lead table, its conditions and its NIBP status. */
interface ControlledView {
  readonly leadTable: () => EcgLeadsDescription | undefined;
  readonly conditions: () => MonitorConditionsView | undefined;
  readonly nibp: () => MonitorStatusView | undefined;
}

function controlledViewOf(sensors: SensorControls, services: AppServices): ControlledView {
  const device = (): SessionDevice | undefined => sensors.device();
  return {
    leadTable: (): EcgLeadsDescription | undefined => {
      const found = device();
      return found === undefined
        ? undefined
        : findDeviceDefinition(found.deviceId, services.devices)?.ecgLeads;
    },
    conditions: (): MonitorConditionsView | undefined => {
      const found = device();
      return found === undefined ? undefined : conditionsOf(sensors, found);
    },
    nibp: (): MonitorStatusView | undefined => {
      const found = device();
      return found === undefined
        ? undefined
        : statusOfInstance(sensors.client.statuses(), found.deviceInstanceId);
    },
  };
}

/** The word of the therapy cable control: `ok`, `faulty`, or empty while the conditions are not known. */
function cableValueOf(conditions: MonitorConditionsView | undefined): string {
  if (conditions?.therapyCable === undefined) {
    return "";
  }
  return conditions.therapyCable ? "ok" : "faulty";
}

/**
 * The three dialogs of the advanced settings of the sensors (MX-64..MX-66): the ECG leads, the NIBP of
 * the controlled monitor and its pads with the therapy cable. Each opens from its sliders icon or, for
 * the ECG, from its switch; none opens while the controls are disabled (MX-68).
 */
export const SensorDialogs: Component<SensorDialogsProps> = (props) => {
  const sensors = (): SensorControls => props.sensors;
  const services = useServices();
  const view = controlledViewOf(
    untrack(() => props.sensors),
    services,
  );
  return (
    <>
      <EcgLeadsDialog
        open={sensors().dialog() === "ecg"}
        current={sensors().attachments()?.ecgLeads ?? NO_LEADS}
        seed={sensors().ecgSeed()}
        leadTable={view.leadTable()}
        disabled={sensors().disabled()}
        busy={sensors().busy()}
        onClose={sensors().close}
        onApply={(value) => {
          void sensors().setEcgLeads(value);
        }}
      />
      <NibpDialog
        open={sensors().dialog() === "nibp"}
        armed={view.conditions()?.nextNibpFailure}
        nibp={view.nibp()?.nibp}
        busy={sensors().busy()}
        available={!sensors().disabled()}
        onClose={sensors().close}
        onArm={sensors().armNibp}
        onFailNow={sensors().failNibp}
      />
      <PadsDialog
        open={sensors().dialog() === "pads"}
        model={sensors().device()?.deviceId}
        cable={cableValueOf(view.conditions())}
        disabled={sensors().disabled() || sensors().busy()}
        onClose={sensors().close}
        onCable={sensors().setTherapyCable}
      />
    </>
  );
};
