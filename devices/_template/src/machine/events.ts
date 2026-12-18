/** The power button was pressed: switches the device on when it is off and off when it is on. */
export interface PowerToggleEvent {
  readonly type: "power.toggle";
}

/** Every event the template machine accepts. */
export type TemplateEvent = PowerToggleEvent;
