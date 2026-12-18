import type { Translator } from "@openresus/i18n";
import type {
  DeviceConditionsEnvelope,
  MonitorStatusView,
  SessionDevice,
} from "@openresus/protocol";

import { connectionOf } from "../device/device-rows.js";
import { controlledNeedsAttention } from "./attention.js";

import type { ChipTone } from "../../ui/Button.js";
import type { RowConnection } from "../device/device-rows.js";

/** What {@link monitorChipOf} reads. */
export interface MonitorChipInput {
  readonly t: Translator["t"];
  /** The devices of the session, in join order. */
  readonly devices: readonly SessionDevice[];
  /** The controlled device (PV-05); `undefined` while the session has none (MP-12). */
  readonly controlled: SessionDevice | undefined;
  /** The name the list gives the controlled device. */
  readonly controlledName: string;
  /** The latest status of the controlled device. */
  readonly status: MonitorStatusView | undefined;
  /** The latest conditions of the devices (the therapy cable of the attention rule). */
  readonly conditions: readonly DeviceConditionsEnvelope[];
  /** Below 700 px the chip reads "Monitor" and keeps its dot. */
  readonly compact: boolean;
}

/** The texts and the state of the monitor chip of the run header (MX-72). */
export interface MonitorChipModel {
  /** The visible words. */
  readonly label: string;
  /** The accessible name: the full words, also while the visible label is the short "Monitor". */
  readonly name: string;
  /** The dot: green for a monitor that is on, red while it needs attention, else neutral (UI-32). */
  readonly tone: ChipTone;
  /** The 2 px danger border: the controlled monitor is disconnected or reports a faulty therapy cable. */
  readonly attention: boolean;
}

/** The words of the state of the controlled device. */
function stateText(t: Translator["t"], name: string, connection: RowConnection): string {
  switch (connection) {
    case "on":
      return t("controlPanel.run.header.monitorOn", { name });
    case "off":
      return t("controlPanel.run.header.monitorOff", { name });
    case "connected":
      return t("controlPanel.run.header.monitorConnected", { name });
    case "disconnected":
      return t("controlPanel.run.header.monitorLost", { name });
    default: {
      const unexpected: never = connection;
      return unexpected;
    }
  }
}

/**
 * The chip of the controlled monitor (MX-72): "<name> · on" (green dot), "· off" (neutral dot) or
 * "· disconnected" (red dot), " · +N" for the other monitors, a 2 px danger border and a danger dot
 * while the controlled monitor is disconnected or the attention rule holds
 * (`controlledNeedsAttention`), which includes "No monitor" without a device (MX-72; the navigation
 * entry shows the same dot). Below 700 px the visible label is "Monitor".
 *
 * @param input - The devices, the controlled one and the width class.
 */
export function monitorChipOf(input: MonitorChipInput): MonitorChipModel {
  const { t, controlled, compact } = input;
  const attention = controlledNeedsAttention(controlled, input.conditions);
  if (controlled === undefined) {
    const none = t("controlPanel.run.header.monitorNone");
    return {
      label: compact ? t("controlPanel.run.header.monitorShort") : none,
      name: none,
      tone: attention ? "danger" : "neutral",
      attention,
    };
  }
  const others = input.devices.length - 1;
  const connection = connectionOf(controlled, input.status);
  const state = stateText(t, input.controlledName, connection);
  const full =
    others > 0 ? t("controlPanel.run.header.monitorMore", { text: state, count: others }) : state;
  let tone: ChipTone = "neutral";
  if (attention) {
    tone = "danger";
  } else if (connection === "on") {
    tone = "ok";
  }
  return {
    label: compact ? t("controlPanel.run.header.monitorShort") : full,
    name: t("controlPanel.run.header.monitorName", { text: full }),
    tone,
    attention,
  };
}
