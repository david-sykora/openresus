import type { MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { catalogueText } from "../catalogue.test-support.js";
import { createRig, withStartMode } from "../machine/machine-rig.test-support.js";
import { panelViewOf } from "../machine/selectors.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { pageOf } from "./menu-pages.js";

import type { WindowId } from "../machine/events.js";
import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { ChoiceControl, ControlDefinition } from "./menu-definition.js";

const rigs: MachineRig[] = [];

/** Stops every rig of the test; call from `afterEach`. */
export function stopMenuRigs(): void {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
}

/**
 * A device on the normal screen with the menu of a window open.
 *
 * @param window - The window whose menu opens.
 * @param patient - The patient the server gave to the device; every sensor attached by default.
 * @returns The rig.
 */
export function openMenuOf(
  window: WindowId,
  patient: PatientSnapshot = monitoredPatient(),
): MachineRig {
  const rig = createRig({ setup: withStartMode("instant") });
  rigs.push(rig);
  rig.send({ type: "patient.updated", snapshot: patient });
  rig.send({ type: "press.power" });
  rig.send({ type: "window.open", window });
  rig.take();
  return rig;
}

/**
 * A device on the normal screen with the `Alarms Setup` panel open.
 *
 * @param tab - The tab to open at; the first one when omitted.
 * @param setup - The profile the device starts with; the factory profile with the instant start by default.
 * @param patient - The patient the server gave to the device; every sensor attached by default.
 * @returns The rig.
 */
export function openAlarmsSetup(
  tab?: string,
  setup: MonitorB8SetupProfile = withStartMode("instant"),
  patient: PatientSnapshot = monitoredPatient(),
): MachineRig {
  const rig = createRig({ setup });
  rigs.push(rig);
  rig.send({ type: "patient.updated", snapshot: patient });
  rig.send({ type: "press.power" });
  rig.send({ type: "panel.open", menu: "alarmsSetup", ...(tab === undefined ? {} : { tab }) });
  rig.take();
  return rig;
}

/** The controls of the page the panel shows. */
export function pageControls(rig: MachineRig): readonly ControlDefinition[] {
  const view = panelViewOf(rig.snapshot().context);
  return view === undefined ? [] : pageOf(view.menu, view.state).controls;
}

/** A control of the page the panel shows. */
export function controlOf(rig: MachineRig, id: string): ControlDefinition {
  const found = pageControls(rig).find((control) => control.id === id);
  if (found === undefined) {
    throw new Error(`The page has no control ${id}`);
  }
  return found;
}

/** The choices of a list, spinner or volume spinner as English text. */
export function choiceTexts(rig: MachineRig, id: string): readonly string[] {
  const control = controlOf(rig, id);
  if (control.kind !== "list" && control.kind !== "spinner" && control.kind !== "volume") {
    throw new Error(`${id} has no choices`);
  }
  return textsOf(control);
}

function textsOf(control: ChoiceControl): readonly string[] {
  return control.choices.map((choice) =>
    choice.kind === "text" ? choice.text : (catalogueText("en", choice.key) ?? choice.key),
  );
}

/** The value the panel shows for a control. */
export function valueOf(rig: MachineRig, id: string): number | undefined {
  return panelViewOf(rig.snapshot().context)?.values.numbers.get(id);
}

/** Opens the list of a control and applies a row, like a touch on the field and on the row. */
export function pick(rig: MachineRig, id: string, row: number): void {
  rig.send({ type: "panel.activate", control: id });
  rig.send({ type: "panel.listRow", row });
}

/** The message keys that show. */
export function noticeShown(rig: MachineRig): boolean {
  return rig.snapshot().context.messages.entries.some((entry) => entry.key === "notImplemented");
}
