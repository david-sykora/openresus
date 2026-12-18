import { describe, expect, it } from "vitest";

import { ALL_RULES, SHEETS, rulesOf, valueOf } from "./style-sheet.test-support.js";

const PORTRAIT = '[data-orientation="portrait"] ';

/** The font size of a class in px in the landscape sheet (`ls`) and, when the portrait override exists, in portrait. */
function sizeOf(className: string, portrait = false): number {
  const own = valueOf(ALL_RULES, `.${className}`, "font-size");
  const override = valueOf(ALL_RULES, `${PORTRAIT}.${className}`, "font-size");
  const value = portrait ? (override ?? own) : own;
  return Number.parseFloat(value ?? "NaN");
}

/** The classes of the sizes table of G1-SCR-012 with the size (landscape, portrait) and the weight. */
const SIZES: readonly (readonly [string, number, number, number])[] = [
  ["name", 16, 16, 700],
  ["lead", 15, 15, 700],
  ["label", 14, 13, 400],
  ["numberEcg", 70, 40, 700],
  ["numberVital", 58, 36, 700],
  ["numberNibp", 51, 27, 700],
  ["line", 15, 15, 400],
  ["nibpButton", 16, 16, 700],
  ["status", 14, 14, 400],
  ["defiTitle", 18, 18, 700],
  ["paceTitle", 18, 18, 700],
  ["sync", 15, 15, 700],
  ["energyLabel", 13, 13, 400],
  ["paceLabel", 13, 13, 400],
  ["energyValue", 40, 30, 700],
  ["paceValue", 30, 30, 700],
  ["energyStep", 28, 24, 700],
  ["paceStep", 24, 24, 700],
  ["charge", 21, 21, 700],
  ["shock", 22, 22, 700],
  ["defiStatus", 15, 15, 700],
  ["paceState", 14, 14, 700],
  ["paceButton", 19, 19, 700],
];

/** The weight of a class: its own rule, or the rule of `.number` for the number classes that are used with it. */
function weightOf(className: string): number {
  const own =
    valueOf(ALL_RULES, `.${className}`, "font-weight") ??
    (className.startsWith("number") ? valueOf(ALL_RULES, ".number", "font-weight") : undefined);
  return own === undefined ? 400 : Number.parseFloat(own);
}

describe("MonitorG1 typography", () => {
  it.each(SIZES)(
    "G1-SCR-012 G1-SCR-013 the class %s has the size of the table in landscape and in portrait, and its weight",
    (name, landscape, portrait, weight) => {
      expect(sizeOf(name), `${name} landscape`).toBe(landscape);
      expect(sizeOf(name, true), `${name} portrait`).toBe(portrait);
      expect(weightOf(name), `${name} weight`).toBe(weight);
    },
  );

  it("G1-SCR-013 only the value labels, the three numbers, the energy value and the energy glyphs change size in portrait", () => {
    const overridden = ALL_RULES.filter((rule) => rule.selector.startsWith(PORTRAIT)).map((rule) =>
      rule.selector.slice(PORTRAIT.length),
    );
    expect(overridden.sort()).toEqual(
      [".label", ".numberEcg", ".numberVital", ".numberNibp", ".energyValue", ".energyStep"].sort(),
    );
  });

  it("G1-STG-013 every font size of the screen is at least 13 px in both stages", () => {
    const sizes = ALL_RULES.flatMap((rule) => {
      const size = rule.declarations.get("font-size");
      return size === undefined ? [] : [Number.parseFloat(size)];
    });
    expect(sizes.length).toBeGreaterThan(20);
    expect(Math.min(...sizes)).toBe(13);
    for (const [name, , portrait] of SIZES) {
      expect(portrait, name).toBeGreaterThanOrEqual(13);
    }
  });

  it("G1-SCR-011 the numbers use tabular figures, Bold, line height 1 and the letter spacing -0.02 em in px of their font size", () => {
    const numbers = [
      ["number", ".number"],
      ["lineNumber", ".lineNumber"],
    ] as const;
    for (const [, selector] of numbers) {
      expect(valueOf(ALL_RULES, selector, "font-variant-numeric")).toBe("tabular-nums");
      expect(valueOf(ALL_RULES, selector, "font-feature-settings")).toBe('"tnum" 1');
      expect(valueOf(ALL_RULES, selector, "font-weight")).toBe("700");
    }
    expect(valueOf(ALL_RULES, ".number", "line-height")).toBe("1");
    const spaced: readonly (readonly [string, boolean])[] = [
      ["numberEcg", false],
      ["numberVital", false],
      ["numberNibp", false],
      ["lineNumber", false],
      ["energyValue", false],
      ["paceValue", false],
      ["numberEcg", true],
      ["numberVital", true],
      ["numberNibp", true],
      ["energyValue", true],
    ];
    for (const [name, portrait] of spaced) {
      const selector = `${portrait ? PORTRAIT : ""}.${name}`;
      const spacing = Number.parseFloat(valueOf(ALL_RULES, selector, "letter-spacing") ?? "NaN");
      expect(spacing, selector).toBeCloseTo(
        sizeOf(name === "lineNumber" ? "line" : name, portrait) * -0.02,
        2,
      );
    }
  });

  it("G1-SCR-012 SHOCK has the letter spacing 0.04 em of its 22 px", () => {
    expect(Number.parseFloat(valueOf(ALL_RULES, ".shock", "letter-spacing") ?? "NaN")).toBeCloseTo(
      0.88,
      2,
    );
  });

  it("G1-SCR-010 UI-06 the face is Noto Sans in Regular (400) and Bold (700) from files of the package, no network", () => {
    const text = SHEETS.fonts;
    expect(text.match(/@font-face/gu)).toHaveLength(2);
    expect(text).toContain('url("../../assets/fonts/NotoSans-Regular.ttf")');
    expect(text).toContain('url("../../assets/fonts/NotoSans-Bold.ttf")');
    expect(text).not.toMatch(/https?:|\/\//u);
    expect(text).not.toMatch(/Inter/u);
    expect(text).toMatch(/font-weight: 400/u);
    expect(text).toMatch(/font-weight: 700/u);
  });

  it("G1-STG-001 G1-SCR-001 UI-01 UI-02 the device CSS has px only: no percent, em, rem, vw, vh, clamp, media query or container query", () => {
    for (const css of Object.values(SHEETS)) {
      const text = css.replaceAll(/\/\*[\s\S]*?\*\//gu, "");
      expect(text).not.toMatch(/-?\d*\.?\d+\s*(%|em|rem|vw|vh|vmin|vmax|fr|ch)\b/iu);
      expect(text).not.toMatch(/\bclamp\(|@media|@container/u);
    }
  });
});

describe("MonitorG1 shapes and states", () => {
  const colours: readonly (readonly [string, string, string])[] = [
    [".card", "background-color", "var(--g1-card)"],
    [".bar", "background-color", "var(--g1-line)"],
    [".root", "background-color", "var(--g1-bg)"],
    [".lead", "background-color", "var(--g1-well)"],
    [".lead", "border", "1px solid var(--g1-chip-line)"],
    [".lead", "color", "var(--g1-text)"],
    [".lead", "border-radius", "10px"],
    ['.lead[aria-pressed="true"]', "background-color", "var(--g1-ecg)"],
    ['.lead[aria-pressed="true"]', "border-color", "var(--g1-ecg)"],
    ['.lead[aria-pressed="true"]', "color", "var(--g1-on-accent)"],
    [".nibpButton", "background-color", "var(--g1-nibp)"],
    [".nibpButton", "color", "var(--g1-on-accent)"],
    [".nibpButton", "border-radius", "12px"],
    [".defiBlock", "background-color", "var(--g1-defi-card)"],
    [".defiBlock", "box-shadow", "inset 0 0 0 1px var(--g1-defi-line)"],
    [".defiTitle", "color", "var(--g1-defi)"],
    [".sync", "background-color", "transparent"],
    [".sync", "border", "2px solid var(--g1-sync)"],
    [".sync", "color", "var(--g1-sync)"],
    ['.sync[aria-pressed="true"]', "background-color", "var(--g1-sync)"],
    ['.sync[aria-pressed="true"]', "color", "var(--g1-on-accent)"],
    [".energyWell", "background-color", "var(--g1-well)"],
    [".energyWell", "border-radius", "12px"],
    [".energyLabel", "color", "var(--g1-defi-muted)"],
    [".energyValue", "color", "var(--g1-defi)"],
    [".energyStep", "background-color", "var(--g1-defi-card)"],
    [".energyStep", "border", "1px solid var(--g1-defi-line)"],
    [".energyStep", "color", "var(--g1-defi)"],
    [".charge", "background-color", "var(--g1-defi-card)"],
    [".charge", "border", "2px solid var(--g1-defi)"],
    [".charge", "color", "var(--g1-defi)"],
    [".chargeBar", "background-color", "var(--g1-defi)"],
    [".chargeBar", "height", "8px"],
    [".shock", "background-color", "var(--g1-shock)"],
    [".shock", "color", "var(--g1-shock-fg)"],
    [".defiStatus", "color", "var(--g1-defi-soft)"],
    [".paceBlock", "background-color", "var(--g1-pace-card)"],
    [".paceBlock", "box-shadow", "inset 0 0 0 1px var(--g1-pace-line)"],
    [".paceTitle", "color", "var(--g1-pace)"],
    [".paceState", "color", "var(--g1-muted)"],
    ['.paceState[data-running="true"]', "color", "var(--g1-pace)"],
    [".paceWell", "background-color", "var(--g1-well)"],
    [".paceLabel", "color", "var(--g1-pace-muted)"],
    [".paceValue", "color", "var(--g1-pace)"],
    [".paceStep", "background-color", "var(--g1-pace-card)"],
    [".paceStep", "border", "1px solid var(--g1-pace-line)"],
    [".paceButton", "background-color", "var(--g1-pace-card)"],
    [".paceButton", "border", "2px solid var(--g1-pace)"],
    [".paceButton", "color", "var(--g1-pace)"],
    ['.paceButton[data-running="true"]', "background-color", "var(--g1-pace)"],
    ['.paceButton[data-running="true"]', "color", "var(--g1-on-accent)"],
    [".ecg", "color", "var(--g1-ecg)"],
    [".spo2", "color", "var(--g1-spo2)"],
    [".co2", "color", "var(--g1-co2)"],
    [".nibp", "color", "var(--g1-nibp)"],
    [".label", "color", "var(--g1-muted)"],
    [".status", "color", "var(--g1-muted)"],
  ];

  it.each(colours)(
    "G1-SCR-009 G1-SCR-014 the rule of %s sets %s to %s, the colour and shape of its row in the table of colours by region",
    (selector, property, value) => {
      expect(valueOf(ALL_RULES, selector, property)).toBe(value);
    },
  );

  it("G1-SCR-014 the card and block border is 1 px and the cards have the radius 14", () => {
    expect(valueOf(ALL_RULES, ".card", "box-shadow")).toBe("inset 0 0 0 1px var(--g1-line)");
    expect(valueOf(ALL_RULES, ".card", "border-radius")).toBe("14px");
    expect(valueOf(ALL_RULES, ".defiBlock", "border-radius")).toBe("14px");
    expect(valueOf(ALL_RULES, ".paceBlock", "border-radius")).toBe("14px");
  });

  const buttons = [
    "lead",
    "nibpButton",
    "sync",
    "energyStep",
    "charge",
    "shock",
    "paceStep",
    "paceButton",
  ] as const;

  it.each(buttons)(
    "G1-SCR-015 the disabled look of the button %s is opacity 0.35 with the pointer not allowed",
    (name) => {
      const rule = rulesOf(SHEETS.controls).find(
        (candidate) => candidate.selector === `.${name}:disabled`,
      );
      expect(rule?.declarations.get("opacity")).toBe("0.35");
      expect(rule?.declarations.get("cursor")).toBe("not-allowed");
    },
  );

  it.each(buttons)(
    "G1-SCR-016 the focus ring of the button %s is a 3 px outline in the focus token with an offset of 2 px",
    (name) => {
      const rule = rulesOf(SHEETS.controls).find(
        (candidate) => candidate.selector === `.${name}:focus-visible`,
      );
      expect(rule?.declarations.get("outline")).toBe("3px solid var(--g1-focus)");
      expect(rule?.declarations.get("outline-offset")).toBe("2px");
    },
  );

  it("G1-SCR-015 the disabled look changes nothing but the opacity: the rule sets neither a colour, a border nor a size", () => {
    const rule = rulesOf(SHEETS.controls).find(
      (candidate) => candidate.selector === ".lead:disabled",
    );
    expect([...(rule?.declarations.keys() ?? [])].sort()).toEqual(["cursor", "opacity"]);
  });

  it("G1-SCR-017 the only motion of the device CSS is the armed pulse of SHOCK: one second, ease-in-out, repeating; no transition and no media query", () => {
    expect(SHEETS.screen).not.toMatch(/animation|transition|@keyframes|@media/u);
    expect(SHEETS.controls).not.toMatch(/transition|@media/u);
    const animations = SHEETS.controls.match(/animation:[^;]*;/gu);
    expect(animations).toEqual(["animation: armed-pulse 1s ease-in-out infinite;"]);
    expect(valueOf(ALL_RULES, ".shock:enabled", "animation")).toBe(
      "armed-pulse 1s ease-in-out infinite",
    );
    expect(valueOf(ALL_RULES, ".shock:disabled", "animation")).toBeUndefined();
  });

  it("G1-SCR-017 the ring is 0 px wide in the glow colour at the start and the end of each second and 12 px wide and transparent at the middle", () => {
    const keyframes = /@keyframes armed-pulse \{([\s\S]*?\n)\}/u.exec(SHEETS.controls);
    const frames = new Map<string, string>();
    for (const frame of (keyframes?.[1] ?? "").matchAll(/([0-9%,\s]+)\{([^{}]*)\}/gu)) {
      frames.set(
        String(frame[1]).replaceAll(/\s+/gu, ""),
        String(frame[2]).replaceAll(/\s+/gu, " ").trim(),
      );
    }
    expect([...frames.keys()]).toEqual(["0%,100%", "50%"]);
    expect(frames.get("0%,100%")).toBe("box-shadow: 0 0 0 0 var(--g1-glow);");
    expect(frames.get("50%")).toBe("box-shadow: 0 0 0 12px transparent;");
  });

  it("G1-SCR-022 the visually hidden heading draws no pixel", () => {
    expect(valueOf(ALL_RULES, ".heading", "opacity")).toBe("0");
    expect(valueOf(ALL_RULES, ".heading", "width")).toBe("1px");
  });
});
