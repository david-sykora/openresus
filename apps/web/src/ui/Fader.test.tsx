import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { FADER_GLIDE_MS } from "./fader-math.js";
import { Fader } from "./Fader.js";
import STYLES from "./Fader.module.css?raw";

import type { FaderProps } from "./Fader.js";
import type { Component } from "solid-js";

/** Spies of the callbacks of a fader. */
interface Spies {
  readonly onInput: ReturnType<typeof vi.fn<(value: number) => void>>;
  readonly onCommit: ReturnType<typeof vi.fn<(value: number) => void>>;
}

const setPointerCapture = vi.fn();

beforeEach(() => {
  HTMLElement.prototype.setPointerCapture = setPointerCapture;
});

afterEach(() => {
  cleanup();
  setPointerCapture.mockClear();
});

/** Props of a heart-rate fader at 100 that reports to the spies. */
function rateProps(spies: Spies, over: Partial<FaderProps> = {}): FaderProps {
  return {
    label: "Heart rate",
    valueText: "100 per minute",
    orientation: "vertical",
    min: 0,
    max: 300,
    step: 1,
    largeStep: 10,
    value: 100,
    decimals: 0,
    tone: "sent",
    onInput: spies.onInput,
    onCommit: spies.onCommit,
    ...over,
  };
}

function newSpies(): Spies {
  return { onInput: vi.fn<(value: number) => void>(), onCommit: vi.fn<(value: number) => void>() };
}

/** Gives the track of the rendered fader a box, since jsdom has no layout. */
function layOutTrack(box: Partial<DOMRect>): void {
  const track = screen.getByRole("slider").firstElementChild;
  if (track === null) {
    throw new Error("The slider has no track");
  }
  const rect: DOMRect = {
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
    ...box,
  };
  vi.spyOn(track, "getBoundingClientRect").mockReturnValue(rect);
}

/** A vertical track of 200 px from y 100 to y 300. */
const VERTICAL_BOX: Partial<DOMRect> = { left: 10, top: 100, width: 40, height: 200 };
/** A horizontal track of 300 px from x 20 to x 320. */
const HORIZONTAL_BOX: Partial<DOMRect> = { left: 20, top: 50, width: 300, height: 24 };

/** Dispatches a pointer event with a position. */
function pointer(
  type: "pointerDown" | "pointerMove" | "pointerUp" | "pointerCancel",
  x: number,
  y: number,
  pointerId = 1,
  button = 0,
): void {
  const target = screen.getByRole("slider");
  const init = { clientX: x, clientY: y, pointerId, button };
  switch (type) {
    case "pointerDown":
      fireEvent.pointerDown(target, init);
      return;
    case "pointerMove":
      fireEvent.pointerMove(target, init);
      return;
    case "pointerUp":
      fireEvent.pointerUp(target, init);
      return;
    case "pointerCancel":
      fireEvent.pointerCancel(target, init);
      return;
    default: {
      const unexpected: never = type;
      throw new Error(String(unexpected));
    }
  }
}

describe("Fader ARIA", () => {
  it("MX-01 is a slider with its limits, value, value text and orientation", () => {
    render(() => <Fader {...rateProps(newSpies())} />);
    const slider = screen.getByRole("slider", { name: "Heart rate" });
    expect(slider.getAttribute("aria-valuemin")).toBe("0");
    expect(slider.getAttribute("aria-valuemax")).toBe("300");
    expect(slider.getAttribute("aria-valuenow")).toBe("100");
    expect(slider.getAttribute("aria-valuetext")).toBe("100 per minute");
    expect(slider.getAttribute("aria-orientation")).toBe("vertical");
    expect(slider.getAttribute("tabindex")).toBe("0");
    expect(slider.hasAttribute("aria-disabled")).toBe(false);
  });

  it("MX-01 follows the value, the value text and the orientation of its props", () => {
    const Harness: Component = () => {
      const [value, setValue] = createSignal(100);
      return (
        <div>
          <Fader
            {...rateProps(newSpies(), { orientation: "horizontal", value: value() })}
            valueText={`${String(value())} per minute`}
          />
          <button
            type="button"
            onClick={() => {
              setValue(250);
            }}
          >
            {"Raise"}
          </button>
        </div>
      );
    };
    render(() => <Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Raise" }));
    const slider = screen.getByRole("slider");
    expect(slider.getAttribute("aria-valuenow")).toBe("250");
    expect(slider.getAttribute("aria-valuetext")).toBe("250 per minute");
    expect(slider.getAttribute("aria-orientation")).toBe("horizontal");
    expect(slider.firstElementChild?.getAttribute("style")).toContain("--fader-fraction: 0.8333");
  });

  it("MX-02 labels the ends with the limits in the decimals, or with the writer of the owner", () => {
    const spies = newSpies();
    render(() => (
      <div>
        <Fader {...rateProps(spies, { min: 20, max: 45, step: 0.1, decimals: 1, value: 36.8 })} />
        <Fader {...rateProps(spies, { formatValue: (value) => `${String(value)}/min` })} />
      </div>
    ));
    const ends = [...document.querySelectorAll("[data-end]")].map((end) => [
      end.getAttribute("data-end"),
      end.textContent,
      end.getAttribute("aria-hidden"),
    ]);
    expect(ends).toEqual([
      ["max", "45.0", "true"],
      ["min", "20.0", "true"],
      ["max", "300/min", "true"],
      ["min", "0/min", "true"],
    ]);
  });
});

describe("Fader keys", () => {
  it.each([
    ["ArrowUp", 101],
    ["ArrowRight", 101],
    ["ArrowDown", 99],
    ["ArrowLeft", 99],
    ["PageUp", 110],
    ["PageDown", 90],
    ["Home", 0],
    ["End", 300],
  ])("MX-01 %s reports and commits %d", (key, expected) => {
    const spies = newSpies();
    render(() => <Fader {...rateProps(spies)} />);
    const slider = screen.getByRole("slider");
    const prevented = !fireEvent.keyDown(slider, { key });
    expect(prevented).toBe(true);
    expect(spies.onInput).toHaveBeenCalledExactlyOnceWith(expected);
    expect(spies.onCommit).toHaveBeenCalledExactlyOnceWith(expected);
  });

  it("MX-01 reports nothing at a limit and ignores other keys", () => {
    const spies = newSpies();
    render(() => <Fader {...rateProps(spies, { value: 300 })} />);
    const slider = screen.getByRole("slider");
    fireEvent.keyDown(slider, { key: "ArrowUp" });
    fireEvent.keyDown(slider, { key: "End" });
    const prevented = !fireEvent.keyDown(slider, { key: "a" });
    expect(prevented).toBe(false);
    expect(spies.onInput).not.toHaveBeenCalled();
    expect(spies.onCommit).not.toHaveBeenCalled();
  });

  it("MX-01 keeps decimals clean with a step of 0.1", () => {
    const spies = newSpies();
    render(() => (
      <Fader
        {...rateProps(spies, {
          min: 20,
          max: 45,
          step: 0.1,
          largeStep: 1,
          decimals: 1,
          value: 36.8,
        })}
      />
    ));
    fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowUp" });
    expect(spies.onCommit).toHaveBeenCalledExactlyOnceWith(36.9);
  });
});

describe("Fader pointer", () => {
  it("MX-01 a press on a vertical track sets the value there, captures the pointer and a release commits it", () => {
    const spies = newSpies();
    render(() => <Fader {...rateProps(spies)} />);
    layOutTrack(VERTICAL_BOX);
    pointer("pointerDown", 30, 200);
    expect(setPointerCapture).toHaveBeenCalledWith(1);
    expect(spies.onInput).toHaveBeenCalledExactlyOnceWith(150);
    expect(spies.onCommit).not.toHaveBeenCalled();
    pointer("pointerUp", 30, 200);
    expect(spies.onCommit).toHaveBeenCalledExactlyOnceWith(150);
    expect(spies.onInput).toHaveBeenCalledOnce();
  });

  it("MX-01 a drag follows the pointer, snapped and clamped, and reports only changes", () => {
    const spies = newSpies();
    render(() => <Fader {...rateProps(spies)} />);
    layOutTrack(VERTICAL_BOX);
    pointer("pointerDown", 30, 300);
    pointer("pointerMove", 30, 200);
    pointer("pointerMove", 30, 200);
    pointer("pointerMove", 30, 0);
    pointer("pointerMove", 30, 900);
    pointer("pointerUp", 30, 900);
    expect(spies.onInput.mock.calls.map(([value]) => value)).toEqual([0, 150, 300, 0]);
    expect(spies.onCommit).toHaveBeenCalledExactlyOnceWith(0);
  });

  it("MX-01 a horizontal track grows to the right and ignores the vertical position", () => {
    const spies = newSpies();
    render(() => <Fader {...rateProps(spies, { orientation: "horizontal" })} />);
    layOutTrack(HORIZONTAL_BOX);
    pointer("pointerDown", 20, 400);
    pointer("pointerMove", 320, -400);
    pointer("pointerUp", 170, 0);
    expect(spies.onInput.mock.calls.map(([value]) => value)).toEqual([0, 300, 150]);
    expect(spies.onCommit).toHaveBeenCalledExactlyOnceWith(150);
  });

  it("MX-01 commits the value of a press at the value it already has without reporting an input", () => {
    const spies = newSpies();
    render(() => <Fader {...rateProps(spies, { value: 150 })} />);
    layOutTrack(VERTICAL_BOX);
    pointer("pointerDown", 30, 200);
    pointer("pointerUp", 30, 200);
    expect(spies.onInput).not.toHaveBeenCalled();
    expect(spies.onCommit).toHaveBeenCalledExactlyOnceWith(150);
  });

  it("MX-01 a cancel by the browser ends the drag at the last value", () => {
    const spies = newSpies();
    render(() => <Fader {...rateProps(spies)} />);
    layOutTrack(VERTICAL_BOX);
    pointer("pointerDown", 30, 200);
    pointer("pointerMove", 30, 100);
    pointer("pointerCancel", 30, 0);
    expect(spies.onCommit).toHaveBeenCalledExactlyOnceWith(300);
    pointer("pointerMove", 30, 300);
    expect(spies.onInput).toHaveBeenCalledTimes(2);
  });

  it("MX-01 ignores another pointer, a move without a press, a secondary button and a release without a press", () => {
    const spies = newSpies();
    render(() => <Fader {...rateProps(spies)} />);
    layOutTrack(VERTICAL_BOX);
    pointer("pointerMove", 30, 200);
    pointer("pointerUp", 30, 200);
    pointer("pointerDown", 30, 200, 1, 2);
    expect(setPointerCapture).not.toHaveBeenCalled();
    pointer("pointerDown", 30, 200, 1);
    pointer("pointerMove", 30, 100, 2);
    pointer("pointerUp", 30, 100, 2);
    expect(spies.onInput.mock.calls.map(([value]) => value)).toEqual([150]);
    expect(spies.onCommit).not.toHaveBeenCalled();
  });
});

describe("Fader tones", () => {
  it.each([
    ["draft", "toneDraft"],
    ["trend", "toneTrend"],
    ["disabled", "toneDisabled"],
  ] as const)("MX-02 the %s tone sets the %s class", (tone, className) => {
    const { container } = render(() => <Fader {...rateProps(newSpies(), { tone })} />);
    expect(container.firstElementChild?.className).toContain(className);
  });

  it("MX-02 the sent tone is the base look and sets no tone class", () => {
    const { container } = render(() => <Fader {...rateProps(newSpies(), { tone: "sent" })} />);
    expect(container.firstElementChild?.className).not.toContain("tone");
  });

  it("MX-02 the tone colours are ink for sent, warn for draft and trend and muted when disabled", () => {
    expect(declarationsOf(STYLES, ".fader").get("--fader-fill-colour")).toBe("var(--color-ink)");
    expect(declarationsOf(STYLES, ".toneDraft, .toneTrend").get("--fader-fill-colour")).toBe(
      "var(--color-warn)",
    );
    expect(declarationsOf(STYLES, ".toneDraft, .toneTrend").get("--fader-line-colour")).toBe(
      "var(--color-warn)",
    );
    expect(declarationsOf(STYLES, ".toneDisabled").get("--fader-fill-colour")).toBe(
      "var(--color-hairline)",
    );
    expect(declarationsOf(STYLES, ".toneDisabled").get("--fader-line-colour")).toBe(
      "var(--color-field-border)",
    );
  });

  it("MX-02 a disabled fader is aria-disabled, out of the tab order and does not react", () => {
    const spies = newSpies();
    render(() => <Fader {...rateProps(spies, { tone: "disabled" })} />);
    layOutTrack(VERTICAL_BOX);
    const slider = screen.getByRole("slider");
    expect(slider.getAttribute("aria-disabled")).toBe("true");
    expect(slider.getAttribute("tabindex")).toBe("-1");
    pointer("pointerDown", 30, 200);
    pointer("pointerUp", 30, 200);
    const prevented = !fireEvent.keyDown(slider, { key: "ArrowUp" });
    expect(prevented).toBe(false);
    expect(setPointerCapture).not.toHaveBeenCalled();
    expect(spies.onInput).not.toHaveBeenCalled();
    expect(spies.onCommit).not.toHaveBeenCalled();
  });
});

describe("Fader look", () => {
  it("MX-02 draws a hairline track on the paper, a 4 px line and the ink focus ring", () => {
    const track = declarationsOf(STYLES, ".track");
    expect(track.get("background-color")).toBe("var(--color-paper)");
    expect(track.get("border")).toBe("var(--border-width) solid var(--color-field-border)");
    expect(declarationsOf(STYLES, ".line").get("height")).toBe("var(--app-space-1)");
    expect(declarationsOf(STYLES, ".line").get("box-shadow")).toBe("0 0 0 1px var(--color-paper)");
    const ring = declarationsOf(STYLES, ".control:focus-visible .track");
    expect(ring.get("outline")).toBe("var(--focus-ring-width) solid var(--color-ink)");
    expect(ring.get("outline-offset")).toBe("var(--focus-ring-offset)");
  });

  it("MX-02 keeps a vertical track at 80 px or more and a horizontal one 24 px high in a 44 px hit area", () => {
    expect(declarationsOf(STYLES, ".control").get("min-height")).toBe("5rem");
    expect(declarationsOf(STYLES, ".horizontal .track").get("height")).toBe("1.5rem");
    expect(declarationsOf(STYLES, ".horizontal .control").get("min-height")).toBe(
      "var(--target-min)",
    );
  });
});

/** The marker of the target of the rendered fader, if there is one. */
function marker(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>("[data-testid='fader-target']");
}

/** The track of the rendered fader. */
function trackOf(container: HTMLElement): HTMLElement {
  const track = container.querySelector<HTMLElement>("[role='slider'] > div");
  if (track === null) {
    throw new Error("The slider has no track");
  }
  return track;
}

describe("Fader target marker", () => {
  it("MX-117 draws no marker without a target", () => {
    const { container } = render(() => <Fader {...rateProps(newSpies())} />);
    expect(marker(container)).toBeNull();
    expect(trackOf(container).style.getPropertyValue("--fader-target-fraction")).toBe("0");
  });

  it("MX-117 draws the marker for a target, hidden from assistive technology, and leaves the fill at the value", () => {
    const { container } = render(() => <Fader {...rateProps(newSpies(), { target: 150 })} />);
    const target = marker(container);
    expect(target?.getAttribute("aria-hidden")).toBe("true");
    expect(trackOf(container).style.getPropertyValue("--fader-target-fraction")).toBe("0.5");
    expect(trackOf(container).style.getPropertyValue("--fader-fraction")).toBe(String(1 / 3));
    expect(screen.getByRole("slider").getAttribute("aria-valuenow")).toBe("100");
  });

  it.each([
    ["the minimum", 0, "0"],
    ["one step above the minimum", 1, String(1 / 300)],
    ["one step below the maximum", 299, String(299 / 300)],
    ["the maximum", 300, "1"],
    ["below the minimum", -1, "0"],
    ["above the maximum", 301, "1"],
  ])(
    "MX-117 puts the marker of a target at %s on the track, kept inside it",
    (_name, target, fraction) => {
      const { container } = render(() => <Fader {...rateProps(newSpies(), { target })} />);
      expect(trackOf(container).style.getPropertyValue("--fader-target-fraction")).toBe(fraction);
    },
  );

  it("MX-117 draws the marker for a running change in front of the fill and behind the handle, and removes it when the change ends", () => {
    const Harness: Component = () => {
      const [target, setTarget] = createSignal<number | undefined>(120);
      return (
        <div>
          <Fader {...rateProps(newSpies(), { tone: "trend" })} target={target()} />
          <button
            type="button"
            onClick={() => {
              setTarget(undefined);
            }}
          >
            {"end"}
          </button>
        </div>
      );
    };
    const { container } = render(() => <Harness />);
    const parts = Array.from(trackOf(container).children).map((part) => part.className);
    expect(parts[0]).toContain("fill");
    expect(parts[1]).toContain("target");
    expect(parts[2]).toContain("line");
    fireEvent.click(screen.getByRole("button", { name: "end" }));
    expect(marker(container)).toBeNull();
  });

  it("MX-117 draws the marker as a 2 px line across the track in the warn colour, with a paper halo", () => {
    const target = declarationsOf(STYLES, ".target");
    expect(target.get("height")).toBe("0.125rem");
    expect(target.get("width")).toBe("100%");
    expect(target.get("background-color")).toBe("var(--color-warn)");
    expect(target.get("box-shadow")).toBe("0 0 0 1px var(--color-paper)");
    expect(declarationsOf(STYLES, ".horizontal .target").get("width")).toBe("0.125rem");
    expect(declarationsOf(STYLES, ".horizontal .target").get("height")).toBe("100%");
  });

  it("MX-117 the value text of the owner, with the target in it, is the value text of the slider", () => {
    render(() => (
      <Fader {...rateProps(newSpies(), { target: 120, valueText: "88 per minute, target 120" })} />
    ));
    expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe(
      "88 per minute, target 120",
    );
  });
});

describe("Fader glide", () => {
  it("MX-118 names the interval between two snapshots, 250 ms, once as a constant and once in the style sheet", () => {
    expect(FADER_GLIDE_MS).toBe(250);
    expect(declarationsOf(STYLES, ".fader").get("--fader-glide")).toBe(
      `${String(FADER_GLIDE_MS)}ms`,
    );
  });

  it("MX-118 a smooth fader moves its fill and its handle with a linear transition of that time", () => {
    const { container } = render(() => <Fader {...rateProps(newSpies(), { smooth: true })} />);
    expect(container.firstElementChild?.className).toContain("smooth");
    const transition = declarationsOf(STYLES, ".smooth .fill, .smooth .line").get("transition");
    expect(transition?.replaceAll(/\s+/gu, " ")).toBe(
      "height var(--fader-glide) linear, bottom var(--fader-glide) linear",
    );
    const horizontal = declarationsOf(
      STYLES,
      ".smooth.horizontal .fill, .smooth.horizontal .line",
    ).get("transition");
    expect(horizontal?.replaceAll(/\s+/gu, " ")).toBe(
      "width var(--fader-glide) linear, left var(--fader-glide) linear",
    );
  });

  it("MX-118 a fader that is not smooth has no transition class, so a drag, a key and an entry are never held back", () => {
    const { container } = render(() => <Fader {...rateProps(newSpies(), { smooth: false })} />);
    expect(container.firstElementChild?.className).not.toContain("smooth");
  });

  it("MX-118 with reduced motion the fill and the handle jump", () => {
    const reduced = declarationsOf(
      STYLES,
      ".smooth .fill, .smooth .line, .smooth.horizontal .fill, .smooth.horizontal .line",
    );
    expect(reduced.get("transition")).toBe("none");
    expect(STYLES).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.smooth \.fill/u);
  });

  it("MX-118 the slider value always equals the value shown, also while the fader is smooth", () => {
    const Harness: Component = () => {
      const [value, setValue] = createSignal(100);
      return (
        <div>
          <Fader {...rateProps(newSpies(), { smooth: true })} value={value()} />
          <button
            type="button"
            onClick={() => {
              setValue(value() + 1);
            }}
          >
            {"next"}
          </button>
        </div>
      );
    };
    const { container } = render(() => <Harness />);
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(screen.getByRole("slider").getAttribute("aria-valuenow")).toBe("101");
    expect(trackOf(container).style.getPropertyValue("--fader-fraction")).toBe(String(101 / 300));
  });
});
