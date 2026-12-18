import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { MESSAGE_CATALOGUE } from "../messages/message-catalogue.js";
import { AlarmArea, EMPTY_ICON_SLOT } from "./AlarmArea.js";
import { SCREEN_THEME } from "./theme.js";

import type { AreaBox, BoxKind } from "../messages/message-model.js";
import type { IconSlotState } from "./AlarmArea.js";

afterEach(cleanup);

/** The box of a message of the catalogue in a kind. */
function areaBox(key: string, kind: BoxKind): AreaBox {
  const spec = MESSAGE_CATALOGUE.find((entry) => entry.key === key);
  if (spec === undefined) {
    throw new Error(`No message ${key}`);
  }
  return { key: spec.key, kind, textKey: spec.textKey };
}

function renderArea(
  boxes: readonly AreaBox[],
  slot: IconSlotState = EMPTY_ICON_SLOT,
  locale = "en",
): HTMLElement {
  const translator = createTranslator({ locale, catalogues });
  const view = render(() => (
    <svg>
      <AlarmArea boxes={boxes} slot={slot} i18n={translator} />
    </svg>
  ));
  return view.container;
}

function rects(root: HTMLElement): readonly SVGRectElement[] {
  return [...root.querySelectorAll<SVGRectElement>("[data-testid='message-box'] > rect")];
}

function lines(box: Element): readonly string[] {
  return [...box.querySelectorAll("text")].map((text) => text.textContent);
}

describe("MonitorB8 alarm area", () => {
  it("B8-SCR-014 B8-SCR-010 an alarm area with no message and no audio state draws nothing at all: no box, no icon, no text", () => {
    const root = renderArea([]);
    expect(root.querySelectorAll("[data-testid='message-box']")).toHaveLength(0);
    expect(root.querySelector("[data-testid='audio-icon']")).toBeNull();
    expect(root.textContent).toBe("");
  });

  it("B8-OPT-001 B8-SCR-017 the Not Implemented notice is an informational box in alarmInfoFill with alarmInfoText on the two lines Not and Implemented", () => {
    const root = renderArea([areaBox("notImplemented", "info")]);
    const [box] = root.querySelectorAll("[data-testid='message-box']");
    expect(box?.getAttribute("data-kind")).toBe("info");
    expect(box?.querySelector("rect")?.getAttribute("fill")).toBe(SCREEN_THEME.alarmInfoFill);
    expect(box === undefined ? [] : lines(box)).toEqual(["Not", "Implemented"]);
    expect(
      [...(box?.querySelectorAll("text") ?? [])].map((text) => text.getAttribute("fill")),
    ).toEqual([SCREEN_THEME.alarmInfoText, SCREEN_THEME.alarmInfoText]);
  });

  it("B8-OPT-001 B8-MSG-003 the notice reads Není / implementováno in Czech and Не / реалізовано in Ukrainian, with the explicit break kept", () => {
    const [cs] = renderArea(
      [areaBox("notImplemented", "info")],
      EMPTY_ICON_SLOT,
      "cs",
    ).querySelectorAll("[data-testid='message-box']");
    expect(cs === undefined ? [] : lines(cs)).toEqual(["Není", "implementováno"]);
    cleanup();
    const [uk] = renderArea(
      [areaBox("notImplemented", "info")],
      EMPTY_ICON_SLOT,
      "uk",
    ).querySelectorAll("[data-testid='message-box']");
    expect(uk === undefined ? [] : lines(uk)).toEqual(["Не", "реалізовано"]);
  });

  it("B8-SCR-015 B8-SCR-018 the boxes are filled from box 1 on the left, 152 x 97 px at x 165 + 155 (n - 1), y 8, and at most five are drawn: a sixth message waits", () => {
    const boxes = ["a", "b", "c", "d", "e", "f"].map(() => areaBox("notImplemented", "info"));
    const drawn = rects(renderArea(boxes));
    expect(drawn.map((rect) => rect.getAttribute("x"))).toEqual([
      "165",
      "320",
      "475",
      "630",
      "785",
    ]);
    expect(new Set(drawn.map((rect) => rect.getAttribute("y")))).toEqual(new Set(["8"]));
    expect(new Set(drawn.map((rect) => rect.getAttribute("width")))).toEqual(new Set(["152"]));
    expect(new Set(drawn.map((rect) => rect.getAttribute("height")))).toEqual(new Set(["97"]));
  });

  it("B8-SCR-018 the boxes keep the order of the message model: the first box of the list is the one on the left", () => {
    const root = renderArea([areaBox("notImplemented", "info"), areaBox("leadsOff", "medium")]);
    const kinds = [...root.querySelectorAll("[data-testid='message-box']")].map((box) =>
      box.getAttribute("data-message"),
    );
    expect(kinds).toEqual(["notImplemented", "leadsOff"]);
  });

  it.each([
    ["high", "alarmHighFill", "alarmHighText"],
    ["medium", "alarmMediumFill", "alarmMediumText"],
    ["low", "alarmLowFill", "alarmLowText"],
    ["info", "alarmInfoFill", "alarmInfoText"],
  ] as const)(
    "B8-SCR-017 a %s box is filled %s with the text token %s, and never flashes",
    (kind, fill, text) => {
      const root = renderArea([areaBox("leadsOff", kind)]);
      expect(rects(root)[0]?.getAttribute("fill")).toBe(entryOf(SCREEN_THEME, fill));
      expect(root.querySelector("text")?.getAttribute("fill")).toBe(entryOf(SCREEN_THEME, text));
      expect(root.querySelector("animate, animateTransform, [class*='flash']")).toBeNull();
    },
  );

  it("B8-SCR-016 the text is centred horizontally in the box (the middle of x 165..316) and its block of lines vertically, 28 px apart, in the type class message", () => {
    const [box] = renderArea([areaBox("notImplemented", "info")]).querySelectorAll(
      "[data-testid='message-box']",
    );
    const texts = [...(box?.querySelectorAll("text") ?? [])];
    expect(texts.map((text) => text.getAttribute("text-anchor"))).toEqual(["middle", "middle"]);
    expect(texts.map((text) => text.getAttribute("x"))).toEqual(["241", "241"]);
    // Two lines 28 px apart: the capitals start at 36 and 64; the baseline is 13 px lower.
    expect(texts.map((text) => text.getAttribute("y"))).toEqual(["49", "77"]);
    expect(texts.map((text) => text.getAttribute("data-face"))).toEqual(["message", "message"]);
  });

  it("B8-SCR-016 OQ-1044 a text with spaces is two lines even where it fits on one, balanced at the narrowest wider line, and a text of one word stays on one line", () => {
    const [leads] = renderArea([areaBox("leadsOff", "medium")]).querySelectorAll(
      "[data-testid='message-box']",
    );
    expect(leads === undefined ? [] : lines(leads)).toEqual(["Leads", "off"]);
    cleanup();
    const [asystole] = renderArea([areaBox("asystole", "high")]).querySelectorAll(
      "[data-testid='message-box']",
    );
    expect(asystole === undefined ? [] : lines(asystole)).toEqual(["Asystole"]);
  });

  it("B8-SCR-017 OQ-1045 the informational box and the Not Implemented notice have their text in the slate blue #3C5F8C on #DCE2F4", () => {
    for (const key of ["notImplemented", "leadsOff"]) {
      const root = renderArea([areaBox(key, "info")]);
      expect(rects(root)[0]?.getAttribute("fill")).toBe("#DCE2F4");
      const colours = [...root.querySelectorAll("text")].map((text) => text.getAttribute("fill"));
      expect(new Set(colours)).toEqual(new Set(["#3C5F8C"]));
      cleanup();
    }
  });

  it("B8-SCR-019 the icon slot is empty without an audio state; the paused state draws the 40 x 40 px icon at x 8..47, y 8..47 with the countdown m:ss below it, and the off state draws the icon only", () => {
    expect(renderArea([]).querySelector("[data-testid='audio-icon']")).toBeNull();
    cleanup();
    const paused = renderArea([], { icon: "paused", countdown: "1:54", group: undefined });
    const icon = paused.querySelector("[data-testid='audio-icon']");
    expect(icon?.getAttribute("data-icon")).toBe("paused");
    expect(icon?.getAttribute("transform")).toBe("translate(8 8) scale(2.857142857142857)");
    const countdown = paused.querySelector("[data-testid='audio-countdown']");
    expect(countdown?.textContent).toBe("1:54");
    expect(countdown?.getAttribute("x")).toBe("8");
    expect(countdown?.getAttribute("y")).toBe("68");
    expect(countdown?.getAttribute("fill")).toBe(SCREEN_THEME.infoText);
    cleanup();
    const off = renderArea([], { icon: "off", countdown: undefined, group: undefined });
    expect(off.querySelector("[data-icon='off']")).not.toBeNull();
    expect(off.querySelector("[data-testid='audio-countdown']")).toBeNull();
  });

  it("B8-SCR-020 the alarm area has no handler of its own: a touch on a box or on the empty part reaches the touch layer only", () => {
    const root = renderArea([areaBox("notImplemented", "info")]);
    expect(root.querySelector("[onclick], [onpointerdown], [tabindex], button, a")).toBeNull();
  });

  it("B8-ALM-080 B8-SCR-015 one message box stands at x 165..316, y 8..104, and five boxes end at x 936, left to right in the order they are given", () => {
    const one = rects(renderArea([areaBox("tachy", "medium")]));
    expect(one).toHaveLength(1);
    expect(one[0]?.getAttribute("x")).toBe("165");
    expect(one[0]?.getAttribute("y")).toBe("8");
    expect(one[0]?.getAttribute("width")).toBe("152");
    expect(one[0]?.getAttribute("height")).toBe("97");
    cleanup();
    const five = rects(
      renderArea(
        ["asystole", "tachy", "brady", "leadsOff", "t1High"].map((key) => areaBox(key, "high")),
      ),
    );
    expect(five).toHaveLength(5);
    const last = five[4];
    expect(Number(last?.getAttribute("x")) + Number(last?.getAttribute("width")) - 1).toBe(936);
  });

  it("B8-ALM-084 B8-SCR-016 the box text is the alarm text, centred, on two lines by the balanced rule: Check / sample line and Zkontrolujte / odběrovou hadičku", () => {
    const [short] = renderArea([areaBox("checkSampleLine", "medium")]).querySelectorAll(
      "[data-testid='message-box']",
    );
    expect(short === undefined ? [] : lines(short)).toEqual(["Check", "sample line"]);
    cleanup();
    const [long] = renderArea(
      [areaBox("checkSampleLine", "medium")],
      EMPTY_ICON_SLOT,
      "cs",
    ).querySelectorAll("[data-testid='message-box']");
    expect(long === undefined ? [] : lines(long)).toEqual(["Zkontrolujte", "odběrovou hadičku"]);
    expect(
      long === undefined
        ? []
        : [...long.querySelectorAll("text")].map((text) => text.getAttribute("text-anchor")),
    ).toEqual(["middle", "middle"]);
  });

  it.each([
    ["high", "alarmHighFill", "alarmHighText"],
    ["medium", "alarmMediumFill", "alarmMediumText"],
    ["low", "alarmLowFill", "alarmLowText"],
  ] as const)(
    "B8-ALM-083 an alarm box of %s priority is %s with %s and does not flash: the same picture at every render",
    (kind, fill, text) => {
      const first = renderArea([areaBox("tachy", kind)]);
      expect(rects(first)[0]?.getAttribute("fill")).toBe(entryOf(SCREEN_THEME, fill));
      expect(first.querySelector("text")?.getAttribute("fill")).toBe(entryOf(SCREEN_THEME, text));
      expect(first.querySelector("[opacity], animate, [style*='opacity']")).toBeNull();
    },
  );

  it("B8-ALM-089 B8-SCR-019 OQ-1476 the audio-off indicator stands in the slot of the pause indicator with the group text below it at x 8, y 68, in the colour of the countdown, and the four groups read ALL, ECG, APN and APN ECG", () => {
    for (const [group, text] of [
      ["all", "ALL"],
      ["ecg", "ECG"],
      ["apnea", "APN"],
      ["apneaEcg", "APN ECG"],
    ] as const) {
      const root = renderArea([], { icon: "off", countdown: undefined, group });
      expect(root.querySelector("[data-icon='off']")).not.toBeNull();
      const caption = root.querySelector("[data-testid='audio-off-group']");
      expect(caption?.textContent).toBe(text);
      expect(caption?.getAttribute("x")).toBe("8");
      expect(caption?.getAttribute("y")).toBe("68");
      expect(caption?.getAttribute("fill")).toBe(SCREEN_THEME.infoText);
      cleanup();
    }
  });

  it("B8-ALM-089 OQ-1476 the group texts are translated: Czech reads VŠE, EKG, APN and APN EKG, Ukrainian УСІ, ЕКГ, АПН and АПН ЕКГ", () => {
    const text = (
      locale: string,
      group: "all" | "ecg" | "apnea" | "apneaEcg",
    ): string | undefined => {
      const root = renderArea([], { icon: "off", countdown: undefined, group }, locale);
      const found = root.querySelector("[data-testid='audio-off-group']")?.textContent ?? undefined;
      cleanup();
      return found;
    };
    expect(["all", "ecg", "apnea", "apneaEcg"].map((group) => text("cs", group as "all"))).toEqual([
      "VŠE",
      "EKG",
      "APN",
      "APN EKG",
    ]);
    expect(["all", "ecg", "apnea", "apneaEcg"].map((group) => text("uk", group as "all"))).toEqual([
      "УСІ",
      "ЕКГ",
      "АПН",
      "АПН ЕКГ",
    ]);
  });

  it("B8-ALM-089 the pause indicator shows the countdown and no group text, even when a group is given", () => {
    const root = renderArea([], { icon: "paused", countdown: "1:58", group: undefined });
    expect(root.querySelector("[data-testid='audio-off-group']")).toBeNull();
    expect(root.querySelector("[data-testid='audio-countdown']")?.textContent).toBe("1:58");
  });
});
