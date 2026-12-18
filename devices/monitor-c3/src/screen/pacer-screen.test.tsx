import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { click, sendPatient } from "../machine/harness.test-support.js";
import { PACER_PATIENT, PADS_OFF, detents } from "../machine/pacer-rig.test-support.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";

beforeEach(() => {
  installCanvasStub();
});

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A device in pacer mode with the picture closed, the screen read again. */
function pacerScreen(patient: PatientOverrides = PACER_PATIENT): MonitoredScreen {
  const screen = monitoredScreen(patient);
  click(screen.harness, "pacer");
  click(screen.harness, "soft4");
  screen.refresh();
  return screen;
}

function instruction(screen: MonitoredScreen): string | null | undefined {
  return screen.byId("instruction-line").querySelector("text")?.textContent;
}

function labels(screen: MonitoredScreen): readonly (string | null)[] {
  return [...screen.byId("softkey-line").querySelectorAll("text")].map((text) => text.textContent);
}

describe("the existing lines show the texts of the pacer", () => {
  it("C3-MSG-003 C3-MSG-019 C3-PAC-016 the instruction line of pacer mode shows the text of the hooks and the softkey line the labels", () => {
    const screen = pacerScreen();
    expect(instruction(screen)).toBe("Select intensity/frequency");
    expect(screen.byId("softkey-line").getAttribute("data-mode")).toBe("pacer");
    expect(labels(screen)).toEqual(["Intens.", "Mode", "Freq."]);
  });

  it("C3-MSG-007 C3-PAC-013 the jog-dial symbol stands before the instruction while a field is selected, not before a prompt", () => {
    const screen = pacerScreen();
    click(screen.harness, "soft3");
    screen.refresh();
    expect(instruction(screen)).toBe("Select intensity");
    expect(screen.byId("instruction-line").querySelector("[data-symbol='jog']")).not.toBeNull();
    click(screen.harness, "soft7");
    detents(screen.harness, 1);
    click(screen.harness, "soft3");
    detents(screen.harness, 1);
    click(screen.harness, "soft7");
    click(screen.harness, "soft6");
    screen.refresh();
    expect(instruction(screen)).toBe("Pause pacing?");
    expect(screen.byId("instruction-line").querySelector("[data-symbol='jog']")).toBeNull();
    expect(labels(screen)).toEqual(["Yes", "No"]);
  });

  it("C3-MSG-004 C3-PAC-082 a pacer prompt replaces the instruction, and the instruction of the state returns after the answer", () => {
    const screen = pacerScreen();
    click(screen.harness, "soft3");
    detents(screen.harness, 1);
    click(screen.harness, "soft7");
    screen.refresh();
    expect(instruction(screen)).toBe("Pacing");
    click(screen.harness, "soft7");
    screen.refresh();
    expect(instruction(screen)).toBe("Switch off pacer?");
    click(screen.harness, "soft5");
    screen.refresh();
    expect(instruction(screen)).toBe("Pacing");
  });

  it("C3-PAC-090 C3-MSG-003 in monitoring mode the prompt of the pacer shows in the message line and its answers replace the monitoring labels", () => {
    const screen = pacerScreen();
    click(screen.harness, "soft3");
    detents(screen.harness, 1);
    click(screen.harness, "soft7");
    click(screen.harness, "monitor");
    click(screen.harness, "aed");
    screen.refresh();
    const line = screen.byId("message-line");
    expect(line.getAttribute("data-style")).toBe("question");
    expect(line.textContent).toContain("Switch off pacer?");
    expect(screen.byId("softkey-line").getAttribute("data-mode")).toBe("monitoring");
    expect(labels(screen)).toEqual(["OK", "Cancel"]);
  });

  it("C3-PAC-061 C3-PAC-089 the status line shows the technical texts of the pacer as information, and the instruction reads the circuit text", () => {
    const screen = pacerScreen();
    click(screen.harness, "soft3");
    detents(screen.harness, 1);
    click(screen.harness, "soft7");
    sendPatient(screen.harness, monitoredPatient(PADS_OFF));
    screen.refresh();
    expect(screen.byId("status-line").textContent).toContain("Pacer circuit open");
    expect(instruction(screen)).toBe("Circuit open - Check pacer electrodes");
  });
});
