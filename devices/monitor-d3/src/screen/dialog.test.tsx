import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { press, runningOn, tap, turn } from "../machine/ui.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { lineCentresOf, wrapMessage } from "./dialog-view.js";
import {
  FULL,
  allByTestId,
  boxOfRect,
  byTestId,
  nthOf,
  outerBoxOfStroked,
} from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { RenderedScreen } from "./ui-render.test-support.js";

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A running device whose knob asks for Manual Defib with an access. */
function asking(
  therapyAccess: "confirmed" | "password",
  language: "en" | "cs" | "uk" = "en",
  target: "manual" | "pacer" = "manual",
): RenderedScreen {
  const rig = runningOn("monitor", { therapyAccess, language });
  const screen = renderRig(rig, language);
  screen.send({ type: "modeKnob.turn", position: target });
  return screen;
}

/** The depleted dialog: mains off and a charge of 1 %. */
function depleted(): RenderedScreen {
  const screen = renderRig(runningOn("monitor"));
  screen.send({ type: "server.setMains", on: false, source: "instructor" });
  screen.send({ type: "server.setBattery", level: 1, source: "instructor" });
  return screen;
}

describe("MonitorD3 dialog frame", () => {
  it("D3-SCR-080 MN23 a dialog uses the frame of the panel with its owner's title; the question is centred on x 400 in menuText, type class dialogText, on y 290", () => {
    const screen = asking("confirmed");
    const frame = byTestId(screen.root, "menu-frame");
    expect(boxOfRect(frame)).toEqual({ left: 0, top: 191, right: 799, bottom: 424 });
    expect(byTestId(screen.root, "dialog-title").textContent).toBe("Prompt");
    const lines = allByTestId(screen.root, "dialog-line");
    expect(lines.map((line) => line.textContent)).toEqual([
      "Are you sure to enter [Manual Defib]?",
    ]);
    const [line] = lines;
    expect(line?.getAttribute("x")).toBe("400");
    expect(line?.getAttribute("text-anchor")).toBe("middle");
    expect(line?.getAttribute("fill")).toBe(FULL.menuText);
    expect(line?.getAttribute("data-type")).toBe("dialogText");
    expect(Number(line?.getAttribute("y")) - 11).toBe(290);
  });

  it("D3-SCR-080 the Pacer question is Are you sure to enter [Pacer]? in the language of the screen", () => {
    expect(
      allByTestId(asking("confirmed", "en", "pacer").root, "dialog-line").map(
        (line) => line.textContent,
      ),
    ).toEqual(["Are you sure to enter [Pacer]?"]);
    expect(byTestId(asking("confirmed", "cs").root, "dialog-title").textContent).toBe("Dotaz");
  });

  it("D3-SCR-080 a message of one to three lines is 34 px apart and centred as a block on y 290", () => {
    expect(lineCentresOf(1)).toEqual([290]);
    expect(lineCentresOf(2)).toEqual([273, 307]);
    expect(lineCentresOf(3)).toEqual([256, 290, 324]);
    expect(wrapMessage("short")).toEqual(["short"]);
    expect(wrapMessage("a ".repeat(60).trim())).toHaveLength(3);
  });

  it("D3-SCR-083 D3-SCR-019 a dialog covers the lower screen: Monitor mode keeps what is above y 191", () => {
    const screen = asking("confirmed");
    expect(byTestId(screen.root, "main-area").getAttribute("data-covered-from")).toBe("191");
  });

  it("D3-SCR-083 the dialog closes at every mode change", () => {
    const screen = asking("confirmed");
    screen.send({ type: "modeKnob.turn", position: "aed" });
    expect(allByTestId(screen.root, "dialog")).toHaveLength(0);
  });
});

describe("MonitorD3 dialog answers on soft keys", () => {
  it("D3-SCR-081 D3-PWR-071 OQ-2419 soft1 is blank, soft2 Confirm in the selected style and soft3 Cancel in the default style", () => {
    const screen = asking("confirmed");
    const labels = allByTestId(screen.root, "soft-label");
    expect(labels.map((label) => label.getAttribute("data-style"))).toEqual([
      "selected",
      "default",
    ]);
    expect(labels.map((label) => label.querySelector("text")?.textContent)).toEqual([
      "Confirm",
      "Cancel",
    ]);
    expect(allByTestId(screen.root, "soft-slot-1")).toHaveLength(1);
  });

  it("D3-SCR-081 MN24 a detent moves the selected style to the next answer in slot order, wrapping", () => {
    const screen = asking("confirmed");
    turn(screen.rig, 1);
    screen.refresh();
    expect(
      allByTestId(screen.root, "soft-label").map((label) => label.getAttribute("data-style")),
    ).toEqual(["default", "selected"]);
    turn(screen.rig, 1);
    screen.refresh();
    expect(
      allByTestId(screen.root, "soft-label").map((label) => label.getAttribute("data-style")),
    ).toEqual(["selected", "default"]);
  });

  it("D3-SCR-081 the answers are translated: Czech Potvrdit and Zrušit", () => {
    const screen = asking("confirmed", "cs");
    expect(
      allByTestId(screen.root, "soft-label").map(
        (label) => label.querySelector("text")?.textContent,
      ),
    ).toEqual(["Potvrdit", "Zrušit"]);
  });

  it("D3-SCR-081 a knob press acts like the soft key of the focused answer", () => {
    const screen = asking("confirmed");
    press(screen.rig);
    screen.refresh();
    expect(allByTestId(screen.root, "dialog")).toHaveLength(0);
    expect(byTestId(screen.root, "main-screen").getAttribute("data-mode")).toBe("manual");
  });
});

describe("MonitorD3 password dialog", () => {
  it("D3-PWR-073 OQ-2418 the password dialog: title Enter Password, the field x 226..360 with the label at x 67, the keys 0..9 each 58 px wide from x 61 with 8 px gaps, DEL, OK and Cancel", () => {
    const screen = asking("password");
    expect(byTestId(screen.root, "dialog-title").textContent).toBe("Enter Password");
    const label = byTestId(screen.root, "password-label");
    expect(label.textContent).toBe("Enter Password");
    expect(label.getAttribute("x")).toBe("67");
    expect(boxOfRect(byTestId(screen.root, "password-field"))).toEqual({
      left: 226,
      top: 236,
      right: 360,
      bottom: 275,
    });
    const keyBox = (key: string): ReturnType<typeof outerBoxOfStroked> =>
      outerBoxOfStroked(
        nthOf(
          [...byTestId(screen.root, `password-key-${key}`).querySelectorAll("rect[stroke]")],
          0,
        ),
      );
    expect(keyBox("0")).toEqual({ left: 61, top: 284, right: 118, bottom: 323 });
    expect(keyBox("1").left).toBe(127);
    expect(keyBox("9")).toEqual({ left: 655, top: 284, right: 712, bottom: 323 });
    expect(keyBox("del")).toEqual({ left: 61, top: 332, right: 176, bottom: 371 });
    expect(keyBox("ok")).toEqual({ left: 421, top: 332, right: 536, bottom: 371 });
    expect(keyBox("cancel")).toEqual({ left: 605, top: 332, right: 720, bottom: 371 });
  });

  it("D3-PWR-073 the field shows one * per digit, the focused key is drawn in menuFocusFill and the soft-key labels are blank", () => {
    const screen = asking("password");
    expect(byTestId(screen.root, "password-stars").textContent).toBe("");
    expect(byTestId(screen.root, "password-key-0").getAttribute("data-focused")).toBe("true");
    expect(
      byTestId(screen.root, "password-key-0").querySelector("rect")?.getAttribute("fill"),
    ).toBe(FULL.menuFocusFill);
    expect(allByTestId(screen.root, "soft-label")).toHaveLength(0);
    press(screen.rig);
    turn(screen.rig, 1);
    press(screen.rig);
    screen.refresh();
    expect(byTestId(screen.root, "password-stars").textContent).toBe("**");
    expect(byTestId(screen.root, "password-key-1").getAttribute("data-focused")).toBe("true");
    expect(byTestId(screen.root, "password-key-0").getAttribute("data-focused")).toBe("false");
  });

  it("D3-PWR-073 the labels DEL, OK and Cancel are translated", () => {
    const screen = asking("password", "uk");
    expect(byTestId(screen.root, "dialog-title").textContent).toBe("Введіть пароль");
    expect(byTestId(screen.root, "password-key-cancel").textContent).toBe("Скасувати");
    expect(byTestId(screen.root, "password-key-ok").textContent).toBe("OK");
  });
});

describe("MonitorD3 depleted dialog", () => {
  it("D3-SCR-082 D3-PWR-045 OQ-2420 the depleted dialog is drawn in the dialog frame without a title and without buttons or answers; its text is wrapped on up to three lines", () => {
    const screen = depleted();
    const dialog = byTestId(screen.root, "dialog");
    expect(dialog.getAttribute("data-password")).toBe("false");
    expect(byTestId(screen.root, "dialog-title").textContent).toBe("");
    const lines = allByTestId(screen.root, "dialog-line").map((line) => line.textContent);
    expect(lines).toHaveLength(3);
    expect(lines.join(" ")).toBe(
      "Battery Depleted! System will shut down immediately. Connect to AC mains or replace battery.",
    );
    expect(allByTestId(screen.root, "menu-item-exit")).toHaveLength(0);
  });

  it("D3-SCR-082 D3-PWR-046 the dialog has no focus and takes no input: every control acts as without it, the soft keys stay, menus open under it", () => {
    const screen = depleted();
    expect(
      allByTestId(screen.root, "soft-label").map(
        (label) => label.querySelector("text")?.textContent,
      ),
    ).toEqual(["Freeze", "Trends", "Alarm Reset"]);
    tap(screen.rig, "menu");
    screen.refresh();
    expect(screen.rig.snapshot().context.panel?.menu).toBe("main");
    expect(allByTestId(screen.root, "dialog")).toHaveLength(1);
  });

  it("D3-SCR-083 D3-PWR-046 the depleted dialog uses the layout of D3-SCR-019: the therapy window is not drawn in Manual Defib", () => {
    const rig = runningOn("manual");
    const screen = renderRig(rig);
    expect(allByTestId(screen.root, "therapy-window")).toHaveLength(1);
    screen.send({ type: "server.setMains", on: false, source: "instructor" });
    screen.send({ type: "server.setBattery", level: 2, source: "instructor" });
    expect(allByTestId(screen.root, "therapy-window")).toHaveLength(0);
    screen.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(allByTestId(screen.root, "therapy-window")).toHaveLength(1);
  });

  it("D3-SCR-082 without the depleted condition no dialog is drawn", () => {
    const screen = renderRig(runningOn("monitor"));
    expect(allByTestId(screen.root, "dialog")).toHaveLength(0);
  });
});
