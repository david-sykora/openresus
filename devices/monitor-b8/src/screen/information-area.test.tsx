import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { InformationArea } from "./InformationArea.js";
import { SCREEN_THEME } from "./theme.js";

import type { InformationAreaProps } from "./InformationArea.js";

afterEach(cleanup);

const HOUR = 3_600_000;
const MINUTE = 60_000;

/** The default props: the factory profile name on line 4 and the time 8:42:00.100. */
const BASE: InformationAreaProps = {
  patientLines: ["", "", "", "Adult ICU"],
  clockMs: 100,
  localTimeMs: 8 * HOUR + 42 * MINUTE + 100,
  focusedBox: undefined,
};

function renderArea(props: Partial<InformationAreaProps> = {}): HTMLElement {
  return render(() => (
    <svg>
      <InformationArea {...BASE} {...props} />
    </svg>
  )).container;
}

function box(root: HTMLElement, id: string): Element {
  const found = root.querySelector(`[data-testid='${id}']`);
  if (found === null) {
    throw new Error(`No ${id}`);
  }
  return found;
}

describe("MonitorB8 information area", () => {
  it("B8-SCR-021 B8-SCR-009 two boxes with a 2 px outline in windowFrame: the patient box x 961..1132, y 7..103 and the time box x 1136..1276, y 7..103", () => {
    const root = renderArea();
    const outlines = [
      ...root.querySelectorAll(
        "[data-testid='patient-box'] > rect, [data-testid='time-box'] > rect",
      ),
    ];
    expect(
      outlines.map((rect) => [
        rect.getAttribute("x"),
        rect.getAttribute("y"),
        rect.getAttribute("width"),
        rect.getAttribute("height"),
      ]),
    ).toEqual([
      ["962", "8", "170", "95"],
      ["1137", "8", "139", "95"],
    ]);
    expect(new Set(outlines.map((rect) => rect.getAttribute("stroke")))).toEqual(
      new Set([SCREEN_THEME.windowFrame]),
    );
    expect(new Set(outlines.map((rect) => rect.getAttribute("stroke-width")))).toEqual(
      new Set(["2"]),
    );
  });

  it("B8-SCR-022 the patient box has a white person icon at x 1110..1125, y 12..30 and four lines at x 965 with the capitals at y 15, 37, 59 and 81 in the type class infoText", () => {
    const root = renderArea({ patientLines: ["Novak", "Jan", "Bed 4", "Adult ICU"] });
    const icon = box(root, "person-icon");
    expect(icon.getAttribute("transform")).toBe("translate(1110 12)");
    expect(icon.getAttribute("fill")).toBe(SCREEN_THEME.infoText);
    const lines = [1, 2, 3, 4].map((n) => box(root, `patient-line-${String(n)}`));
    expect(lines.map((line) => line.getAttribute("x"))).toEqual(["965", "965", "965", "965"]);
    // The baseline is the first row of the capitals plus the cap height 12.
    expect(lines.map((line) => line.getAttribute("y"))).toEqual(["27", "49", "71", "93"]);
    expect(lines.map((line) => line.getAttribute("fill"))).toEqual(
      new Array<string>(4).fill(SCREEN_THEME.infoText),
    );
    expect(lines.map((line) => line.textContent)).toEqual(["Novak", "Jan", "Bed 4", "Adult ICU"]);
  });

  it("B8-SCR-022 B8-SET-011 without patient data lines 1 to 3 are empty and line 4 shows the profile name: the empty lines are not drawn", () => {
    const root = renderArea();
    expect(root.querySelector("[data-testid='patient-line-1']")).toBeNull();
    expect(root.querySelector("[data-testid='patient-line-2']")).toBeNull();
    expect(root.querySelector("[data-testid='patient-line-3']")).toBeNull();
    expect(box(root, "patient-line-4").textContent).toBe("Adult ICU");
  });

  it("B8-SCR-023 B8-SET-034 the time box shows H:MM in white, right-aligned at x 1270 with the digits starting at y 17, in the type class time", () => {
    const root = renderArea();
    const time = box(root, "time-text");
    expect(time.textContent).toBe("8:42");
    expect(time.getAttribute("text-anchor")).toBe("end");
    expect(time.getAttribute("x")).toBe("1270");
    // The capitals start at y 17 and are 20 px high.
    expect(time.getAttribute("y")).toBe("37");
    expect(time.getAttribute("fill")).toBe(SCREEN_THEME.infoText);
    expect(time.getAttribute("data-face")).toBe("text");
  });

  it("B8-SCR-023 the hour has no leading zero and the minutes have two digits: 13:49 and 0:05", () => {
    expect(box(renderArea({ localTimeMs: 13 * HOUR + 49 * MINUTE }), "time-text").textContent).toBe(
      "13:49",
    );
    cleanup();
    expect(box(renderArea({ localTimeMs: 5 * MINUTE }), "time-text").textContent).toBe("0:05");
  });

  it("B8-SCR-024 the colon shows in the first half of a second of the session clock and hides in the second half, and the digits and the colon keep their place", () => {
    const shown = renderArea({ clockMs: 499 });
    expect(box(shown, "time-text").getAttribute("data-colon")).toBe("shown");
    expect(box(shown, "time-colon").getAttribute("fill-opacity")).toBe("1");
    cleanup();
    const hidden = renderArea({ clockMs: 500 });
    expect(box(hidden, "time-text").getAttribute("data-colon")).toBe("hidden");
    expect(box(hidden, "time-colon").getAttribute("fill-opacity")).toBe("0");
    // The hidden colon is still in the text, so the digits do not move.
    expect(box(hidden, "time-text").textContent).toBe("8:42");
    expect(box(hidden, "time-text").getAttribute("x")).toBe("1270");
  });

  it("B8-SCR-025 nothing but the person icon is drawn in the information area: no battery gauge, module label, network symbol, bed or unit name", () => {
    const root = renderArea();
    expect(root.querySelectorAll("image, img, use, circle")).toHaveLength(1);
    expect(root.querySelectorAll("[data-testid='person-icon'] circle")).toHaveLength(1);
    expect(root.textContent.toLowerCase()).not.toMatch(/batter|network|bed|unit|module/u);
  });

  it("B8-SCR-026 B8-SCR-079 the focused box has the 3 px focus outline in the focus colour on its outer edge, and only that box", () => {
    const patient = renderArea({ focusedBox: "patient" });
    const outlines = [...patient.querySelectorAll("[data-testid='focus-outline']")];
    expect(outlines).toHaveLength(1);
    expect(outlines[0]?.getAttribute("stroke")).toBe(SCREEN_THEME.focus);
    expect(outlines[0]?.getAttribute("stroke-width")).toBe("3");
    expect(outlines[0]?.closest("[data-testid='patient-box']")?.getAttribute("data-focused")).toBe(
      "true",
    );
    cleanup();
    const time = renderArea({ focusedBox: "time" });
    expect(time.querySelectorAll("[data-testid='focus-outline']")).toHaveLength(1);
    expect(
      time.querySelector("[data-testid='time-box'] [data-testid='focus-outline']"),
    ).not.toBeNull();
    cleanup();
    expect(renderArea().querySelectorAll("[data-testid='focus-outline']")).toHaveLength(0);
  });

  it("OQ-1428 the focus outline is drawn inside the box over its own outline: 3 px from the outer edge", () => {
    const outline = box(renderArea({ focusedBox: "patient" }), "focus-outline");
    expect([
      outline.getAttribute("x"),
      outline.getAttribute("y"),
      outline.getAttribute("width"),
      outline.getAttribute("height"),
    ]).toEqual(["962.5", "8.5", "169", "94"]);
  });
});
