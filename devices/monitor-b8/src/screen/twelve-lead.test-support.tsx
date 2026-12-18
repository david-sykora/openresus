import type { PatientSnapshot } from "@openresus/protocol";

import { monitoredPatient, patientWith } from "../monitoring/patient.test-support.js";
import { renderOnDevice, touchAt } from "../view.test-support.js";
import { keyBoxOfSlot } from "./twelve-lead-layout.js";

import type { RenderedDevice, RenderOptions } from "../view.test-support.js";

/** The patient with the 10-wire cable and every electrode on. */
export const TWELVE_LEAD_PATIENT: PatientSnapshot = patientWith({
  attachments: { ecgLeads: { set: "twelveLead", off: [] } },
});

/** A point of the screen in logical px. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** The middle of a key of the column, from its slot. */
export function slotPoint(slot: number): ScreenPoint {
  const box = keyBoxOfSlot(slot);
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/** The middle of the key `Procedures` of the menu bar and of `12 Lead,` `Analysis` in that menu. */
const PROCEDURES_KEY = { x: 379, y: 988 } as const;
const PROCEDURES_12_LEAD = { x: 151, y: 500 } as const;

/**
 * A device on the normal screen with the 12-lead view open from `Procedures`.
 *
 * @param options - The profile, language and patient; the 10-wire cable by default.
 * @returns The rendered device.
 */
export function openTwelveLeadDevice(options: RenderOptions = {}): RenderedDevice {
  const device = renderOnDevice({ patient: TWELVE_LEAD_PATIENT, ...options });
  touchAt(device, PROCEDURES_KEY.x, PROCEDURES_KEY.y);
  touchAt(device, PROCEDURES_12_LEAD.x, PROCEDURES_12_LEAD.y);
  return device;
}

/** A touch on the key of a slot of the column. */
export function touchSlot(device: RenderedDevice, slot: number): void {
  const point = slotPoint(slot);
  touchAt(device, point.x, point.y);
}

/** Every element with a test id inside the device. */
export function all(device: RenderedDevice, testId: string): readonly Element[] {
  return [...device.view.container.querySelectorAll(`[data-testid='${testId}']`)];
}

/** The sweep canvases of the traces of the view: the ones as high as a cell, 90 px (B8-L12-008), not those of the main waveforms. */
export function cellCanvases(device: RenderedDevice): readonly Element[] {
  return all(device, "sweep-canvas").filter(
    (canvas) => canvas.getAttribute("style")?.includes("height: 90px") === true,
  );
}

/** Every element with a test id inside the 12-lead view. */
export function inView(device: RenderedDevice, testId: string): readonly Element[] {
  return [
    ...(device.view.container
      .querySelector("[data-testid='twelve-lead-view']")
      ?.querySelectorAll(`[data-testid='${testId}']`) ?? []),
  ];
}

/** The first element with a test id inside the device. */
export function one(device: RenderedDevice, testId: string): Element | null {
  return device.view.container.querySelector(`[data-testid='${testId}']`);
}

/** The labels of the keys of the view, top to bottom, with `*` after a key that is greyed. */
export function keyLabels(device: RenderedDevice): readonly string[] {
  return all(device, "twelve-lead-view").flatMap((view) =>
    [...view.querySelectorAll("[data-testid='panel-control']")]
      .filter(
        (control) =>
          control.getAttribute("data-kind") !== "list" &&
          control.getAttribute("data-kind") !== "spinner",
      )
      .map((control) => {
        const text = [...control.querySelectorAll("[data-testid='control-label']")]
          .map((label) => label.textContent)
          .join(" ");
        return `${text}${control.getAttribute("data-enabled") === "true" ? "" : "*"}`;
      }),
  );
}

export { monitoredPatient };
