import type { TranslationKey } from "@openresus/i18n";
import { DEVICE_CONDITION_SCHEMAS } from "@openresus/protocol";
import type { DeviceId, MonitorConditionsView } from "@openresus/protocol";

import { PowerSection } from "./PowerSection.js";

import type { BatterySelectLevel } from "./battery-levels.js";
import type { BatteryWell } from "./device-commands.js";
import type { ReportedPower } from "./reported-power.js";
import type { Component } from "solid-js";

/** Props of the power card of the controlled monitor (PV-03, PV-09). */
export interface DeviceSectionsProps {
  /** The name of the controlled device, shown after the title in the head of the card (PV-09, MX-74). */
  readonly deviceName: string;
  /** The model of the controlled device; `undefined` while none is known. */
  readonly model: DeviceId | undefined;
  /** The conditions of the selected instance, with every battery slot of its model. */
  readonly conditions: MonitorConditionsView;
  /** The label of each battery slot by slot key, from the device definition. */
  readonly slotLabelKeys: Readonly<Record<string, TranslationKey>> | undefined;
  /** The power the selected instance reports in its status, shown beside the levels set (DV-04). */
  readonly reportedPower: ReportedPower;
  readonly disabled: boolean;
  /** The controlled device is not connected: the card is disabled and says so (MX-74). */
  readonly unavailable?: boolean | undefined;
  readonly busy: boolean;
  /** The battery level texts carry the MonitorL15 hint words (CC-05). */
  readonly levelHints: boolean;
  readonly onBattery: (well: BatteryWell, level: BatterySelectLevel) => void;
  readonly onMains: (on: boolean) => void;
}

/**
 * Whether a model has a mains connection the instructor can set (OQ-2600, G1-PWR-003): its conditions
 * have the field `mains` (MonitorC3, MonitorB8, MonitorD3) or `auxPower` (MonitorL15). MonitorG1's do
 * not, so the control panel shows no `Mains` switch for it. An unknown model keeps the switch.
 */
export function hasMainsConnection(model: DeviceId | undefined): boolean {
  // A map, so that a model id coming from outside is never used as a property name.
  const schema = new Map(Object.entries(DEVICE_CONDITION_SCHEMAS)).get(model ?? "");
  return schema === undefined || "mains" in schema.shape || "auxPower" in schema.shape;
}

/**
 * The card of the controlled monitor in the panel "Monitor": "Power · <name>"
 * (PV-03, PV-09, MX-74). The sensors, the pads, the ECG leads and the NIBP failures are not here:
 * they are on the mixing desk and in the dialogs of its channels (MX-61..MX-66, MX-69). The card
 * names the controlled device in its head.
 */
export const DeviceSections: Component<DeviceSectionsProps> = (props) => {
  return (
    <PowerSection
      conditions={props.conditions}
      reported={props.reportedPower}
      slotLabelKeys={props.slotLabelKeys}
      disabled={props.disabled}
      busy={props.busy}
      levelHints={props.levelHints}
      mains={hasMainsConnection(props.model)}
      deviceName={props.deviceName}
      unavailable={props.unavailable}
      onBattery={props.onBattery}
      onMains={props.onMains}
    />
  );
};
