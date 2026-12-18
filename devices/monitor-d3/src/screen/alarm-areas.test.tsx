import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { PHYS_BOX, TECH_BOX } from "./layout.js";
import { FULL, HIGH, boxOfRect, byTestId, numberAttribute } from "./screen.test-support.js";
import { AlarmArea, alarmTextCutOf } from "./TopRow.js";

import type { PaletteColours } from "./palette.js";
import type { AlarmAreaView, AlarmLevel } from "./screen-views.js";

afterEach(cleanup);

function renderArea(
  area: "phys" | "tech",
  view: AlarmAreaView,
  colours: PaletteColours = FULL,
): HTMLElement {
  return render(() => (
    <svg>
      <AlarmArea area={area} view={view} colours={colours} />
    </svg>
  )).container;
}

describe("MonitorD3 alarm areas", () => {
  it("D3-SCR-025 a physiological message is a box x 272..518, y 3..41 with its text left at x 280, cap y 15..28, in alarmText and the class topMessage", () => {
    const root = renderArea("phys", { text: "** HR Too Low", look: "box", level: "medium" });
    expect(boxOfRect(byTestId(root, "phys-alarm-box"))).toEqual(PHYS_BOX);
    const text = byTestId(root, "phys-alarm-text");
    expect(text.textContent).toBe("** HR Too Low");
    expect([text.getAttribute("x"), text.getAttribute("y")]).toEqual(["280", "29"]);
    expect(text.getAttribute("fill")).toBe(FULL.alarmText);
    expect(text.getAttribute("data-type")).toBe("topMessage");
  });

  it("D3-SCR-025 a status text such as Alarm Off has no box and is drawn in the text token from x 272", () => {
    const root = renderArea("phys", { text: "Alarm Off", look: "plain", level: "medium" });
    expect(root.querySelectorAll("[data-testid='phys-alarm-box']")).toHaveLength(0);
    const text = byTestId(root, "phys-alarm-text");
    expect([text.getAttribute("x"), text.getAttribute("y"), text.getAttribute("fill")]).toEqual([
      "272",
      "29",
      FULL.text,
    ]);
  });

  it("D3-SCR-026 a technical message is a box x 520..743, y 1..44 with its text at x 528, cap y 15..28", () => {
    const root = renderArea("tech", { text: "NIBP Loose Cuff", look: "box", level: "low" });
    expect(boxOfRect(byTestId(root, "tech-alarm-box"))).toEqual(TECH_BOX);
    const text = byTestId(root, "tech-alarm-text");
    expect([text.getAttribute("x"), text.getAttribute("y")]).toEqual(["528", "29"]);
  });

  it("D3-SCR-026 a prompt message of the technical area is the text in the text token without a box", () => {
    const root = renderArea("tech", { text: "Pads/Paddles Off", look: "plain", level: "low" });
    expect(root.querySelectorAll("[data-testid='tech-alarm-box']")).toHaveLength(0);
    expect(byTestId(root, "tech-alarm-text").getAttribute("fill")).toBe(FULL.text);
    expect(byTestId(root, "tech-alarm-text").getAttribute("x")).toBe("528");
  });

  const FILLS: readonly (readonly ["phys" | "tech", AlarmLevel, keyof PaletteColours])[] = [
    ["phys", "high", "alarmHighFill"],
    ["phys", "medium", "alarmMediumFill"],
    ["phys", "low", "alarmMediumFill"],
    ["tech", "high", "alarmHighFill"],
    ["tech", "medium", "alarmMediumFill"],
    ["tech", "low", "alarmTechLowFill"],
  ];

  it.each(FILLS)("D3-SCR-027 the %s box of level %s is filled with %s", (area, level, token) => {
    const root = renderArea(area, { text: "X", look: "box", level });
    expect(byTestId(root, `${area}-alarm-box`).getAttribute("fill")).toBe(
      new Map(Object.entries(FULL)).get(token),
    );
  });

  it("D3-SCR-087 D3-SCR-027 the alarm boxes and their text keep their full-colour tokens in high contrast", () => {
    const root = renderArea("phys", { text: "*** Asystole", look: "box", level: "high" }, HIGH);
    expect(byTestId(root, "phys-alarm-box").getAttribute("fill")).toBe("#D2000D");
    expect(byTestId(root, "phys-alarm-text").getAttribute("fill")).toBe("#000000");
  });

  it.each([
    ["phys", PHYS_BOX, 514],
    ["tech", TECH_BOX, 739],
  ] as const)(
    "D3-SCR-027 OQ-2481 the longest catalogue text in the %s area is cut at the right edge of the box minus 4 px: x %s",
    (area, box, cut) => {
      const root = renderArea(area, {
        text: "*** Battery Depleted! System will shut down immediately.",
        look: "box",
        level: "high",
      });
      expect(alarmTextCutOf(box)).toBe(cut);
      const clip = byTestId(root, `${area}-alarm-cut`);
      expect(numberAttribute(clip, "x") + numberAttribute(clip, "width") - 1).toBe(cut);
      expect(numberAttribute(clip, "x")).toBe(box.left);
      // The cut sits on the group around the scaled text, so that it is not scaled with it (D3-SCR-121).
      expect(byTestId(root, `${area}-alarm-text`).parentElement?.getAttribute("clip-path")).toBe(
        `url(#alarm-cut-${area})`,
      );
      expect(byTestId(root, `${area}-alarm-text`).hasAttribute("clip-path")).toBe(false);
    },
  );
});
