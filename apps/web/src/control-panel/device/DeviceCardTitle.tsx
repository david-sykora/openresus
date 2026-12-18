import styles from "./device.module.css";

import type { Component } from "solid-js";

/** Props of {@link DeviceCardTitle}. */
export interface DeviceCardTitleProps {
  /** The title of the card: "Power", "Setup profile". */
  readonly title: string;
  /** The name of the controlled device. */
  readonly name: string;
}

/**
 * The visible head of a card of the controlled monitor (the first line of its body, under the
 * hidden heading): the bold title and, after a dot, the muted name of the monitor ("Power ·
 * MonitorL15", MX-74). The card keeps its plain title as its hidden heading and accessible name, so
 * the title word and the dot are hidden from assistive technology (the heading already says it) and
 * the name stays readable: a screen reader still hears which monitor the card belongs to (WCAG
 * 1.3.1).
 */
export const DeviceCardTitle: Component<DeviceCardTitleProps> = (props) => (
  <span class={styles["cardTitle"]}>
    <span aria-hidden="true">{props.title}</span>
    <span class={styles["cardTitleName"]}>
      <span aria-hidden="true">{" · "}</span>
      <span>{props.name}</span>
    </span>
  </span>
);
