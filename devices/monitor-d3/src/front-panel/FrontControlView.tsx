import { Match, Switch } from "solid-js";

import { RotaryControl } from "@openresus/device-sdk/controls";
import { Hotspot } from "@openresus/device-sdk/stage";

import { rotateEvents } from "../input/panel-events.js";
import { ModeKnob } from "./ModeKnob.js";

import type { MonitorD3Event } from "../machine/index.js";
import type { FrontControl } from "./controls.js";
import type { Component } from "solid-js";

/** Props of {@link FrontControlView}. */
export interface FrontControlViewProps {
  readonly control: FrontControl;
  /** The accessible name of the control, from the catalogue (D3-CTL-014). */
  readonly label: string;
  /** Sends an event to the machine. */
  readonly send: (event: MonitorD3Event) => void;
}

/**
 * One control of the front over its layout element (D3-CTL-012): the body of the mode knob turns
 * one detent per wheel event, per 45 degrees of drag and per arrow key (D3-CTL-061); the navigation
 * knob is a `RotaryControl` that sends one `navKnob.rotateCw` or `navKnob.rotateCcw` per detent (a
 * wheel event, 30 degrees of drag, an arrow key) and `navKnob.press` for a click or tap on its
 * centre (D3-CTL-050, D3-CTL-051); every other control is a hotspot that sends the events of its
 * definition, a key `press.<id>` at the pointer down and `release.<id>` at the pointer up
 * (D3-CTL-020). It holds no device logic (UI-41).
 */
export const FrontControlView: Component<FrontControlViewProps> = (props) => (
  <Switch>
    <Match when={props.control.element.id === "modeKnob"}>
      <ModeKnob element={props.control.element} label={props.label} send={props.send} />
    </Match>
    <Match when={props.control.element.id === "navKnob"}>
      <RotaryControl
        element={props.control.element}
        label={props.label}
        onRotate={(delta) => {
          rotateEvents(delta).forEach(props.send);
        }}
        onPress={() => {
          if (props.control.click !== undefined) {
            props.send(props.control.click);
          }
        }}
      />
    </Match>
    <Match when={true}>
      <Hotspot
        element={props.control.element}
        label={props.label}
        onDown={() => {
          if (props.control.down !== undefined) {
            props.send(props.control.down);
          }
        }}
        onUp={() => {
          if (props.control.up !== undefined) {
            props.send(props.control.up);
          }
        }}
        onClick={() => {
          if (props.control.click !== undefined) {
            props.send(props.control.click);
          }
        }}
      />
    </Match>
  </Switch>
);
