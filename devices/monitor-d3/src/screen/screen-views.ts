import type { AlarmStatusKind } from "../alarm/alarm-areas.js";
import type { BatterySymbol } from "../power/battery.js";
import type { Box } from "./layout.js";
import type { Component } from "solid-js";

/**
 * What the components of the main screen draw: plain data, built from the machine state, the
 * settings in force and the clock by `main-screen-model.ts` (D3-SCR-005, UI-41). A component takes
 * its view as props and holds no device logic.
 */

/** The level of an alarm message box (D3-SCR-027). */
export type AlarmLevel = "high" | "medium" | "low";

/** What an alarm area shows (D3-SCR-025, D3-SCR-026): a message in a box of its level, or a text without a box. */
export interface AlarmAreaView {
  readonly text: string;
  /** `box` fills the area in the colour of `level`; `plain` is a status text or a prompt message in `text` (D3-ALM-094, D3-ALM-097). */
  readonly look: "box" | "plain";
  readonly level: AlarmLevel;
}

/** The top row (D3-SCR-021 to D3-SCR-029). */
export interface TopRowView {
  readonly category: string;
  readonly paced: boolean;
  readonly dateTime: string;
  readonly alarmSymbol: AlarmStatusKind | undefined;
  readonly phys: AlarmAreaView | undefined;
  readonly tech: AlarmAreaView | undefined;
  readonly battery: BatterySymbol;
}

/** The styles of a soft-key label (D3-SCR-055). */
export type SoftLabelStyle = "default" | "sync" | "selected";

/** The glyph of an icon label (D3-SCR-056): drawn in `softKeyText` inside the slot's box. */
export interface SoftGlyphProps {
  readonly box: Box;
  readonly colour: string;
}

/** A blank soft-key label: nothing is drawn and the key is inactive. */
export interface BlankSoftLabel {
  readonly kind: "blank";
}

/** A soft-key label with a text in one of the styles. */
export interface TextSoftLabel {
  readonly kind: "text";
  readonly style: SoftLabelStyle;
  readonly text: string;
}

/** An icon label in the `default` style (D3-SCR-056). */
export interface IconSoftLabel {
  readonly kind: "icon";
  readonly glyph: Component<SoftGlyphProps>;
  /** The accessible name of the key (D3-SCR-056). */
  readonly name: string;
  /** What the glyph shows, as data: the views are compared as data, so a change of the picture redraws the label (`voiceVolume-high`). */
  readonly picture: string;
}

/** A soft-key label: nothing, a text in a style, or an icon in the default style. */
export type SoftLabelView = BlankSoftLabel | TextSoftLabel | IconSoftLabel;

/** The three soft-key labels, left to right. */
export type SoftLabelViews = readonly [SoftLabelView, SoftLabelView, SoftLabelView];

/** The bottom row (D3-SCR-051 to D3-SCR-058). */
export interface BottomRowView {
  readonly runtime: string;
  readonly prompt: string | undefined;
  readonly softLabels: SoftLabelViews;
}

/** The therapy window or the pacer window with its texts (D3-SCR-047 to D3-SCR-049). */
export interface WindowView {
  readonly kind: "therapy" | "pacer";
  readonly box: Box;
  /** `Manual` or `AED`; empty for the pacer window. */
  readonly modeLabel: string | undefined;
}
