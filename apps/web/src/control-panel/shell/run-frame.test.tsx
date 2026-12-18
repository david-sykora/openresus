import { describe, expect, it } from "vitest";

import { declarationsOf } from "../../styles/css-rules.test-support.js";
import TOKENS from "../../styles/tokens.css?raw";
import DESK from "../patient/desk.module.css?raw";
import PATIENT from "../patient/patient.module.css?raw";
import AREA_FRAME from "./area-frame.module.css?raw";
import RUN_SCREEN from "./run-screen.module.css?raw";

/** The first `@container (min-width: 700px)` block of a style sheet, up to its closing brace. */
function containerBlock(css: string): string {
  const start = css.indexOf("@container (min-width: 700px) {");
  expect(start).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("\n}\n", start) + 2);
}

describe("the sizes of the run screen", () => {
  it("RS-04 keeps the header 60 px and the dock 108 px high", () => {
    const tokens = declarationsOf(TOKENS, ":root");
    expect(tokens.get("--header-height")).toBe("3.75rem");
    expect(tokens.get("--bar-height")).toBe("6.75rem");
  });

  it("MX-60 gives the toast the height of the dock as its inset, so it stands above the dock", () => {
    expect(declarationsOf(RUN_SCREEN, ".page").get("--toast-inset")).toBe("var(--bar-height)");
  });
});

describe("MX-91 the grid of the run screen", () => {
  it("MX-91 MX-10 has the rows header, strip, bar, content and dock in one column at every width, and no navigation row or rail", () => {
    expect(RUN_SCREEN).toMatch(
      /"header" auto\s+"strip" auto\s+"bar" auto\s+"content" minmax\(0, 1fr\)\s+"dock" auto\s+\/ minmax\(0, 1fr\);/u,
    );
    expect(RUN_SCREEN).not.toContain('"nav"');
    expect(RUN_SCREEN).not.toMatch(/5\.75rem/u);
    expect(RUN_SCREEN).not.toContain("@media (--split)");
  });

  it("MX-91 makes the page exactly the window high and never lets the document scroll", () => {
    const page = declarationsOf(RUN_SCREEN, ".page");
    expect(page.get("height")).toBe("100dvh");
    expect(page.get("max-height")).toBe("100dvh");
    expect(page.get("overflow")).toBe("hidden");
  });

  it("MX-91 scrolls the content below 700 px and not from it", () => {
    expect(declarationsOf(RUN_SCREEN, ".content").get("overflow")).toBe("auto");
    const wide = containerBlock(RUN_SCREEN);
    expect(wide).toMatch(/\.content \{[^}]*display: flex;[^}]*overflow: hidden;/u);
    expect(wide).toMatch(/\.content > \.inner \{[^}]*flex: 1 1 0;[^}]*min-height: 0;/u);
  });

  it("MX-91 MX-24 has no right column and no run log at any width", () => {
    expect(RUN_SCREEN).not.toMatch(/\blog\b/u);
    expect(RUN_SCREEN).not.toContain("20rem");
    expect(PATIENT).not.toMatch(/grid-template-columns:[^;]*\d+rem [^;]*\d+rem [^;]*\d+rem/u);
  });

  it("MX-91 lets the rhythm column and the vitals section scroll from 700 px, and not the content", () => {
    const wide = containerBlock(PATIENT);
    expect(wide).toMatch(/\.column \{[^}]*overflow-y: auto;/u);
    expect(wide).toMatch(
      /\.columns \{[^}]*grid-template-rows: minmax\(0, auto\) minmax\(min\(20rem, 55%\), 1fr\);/u,
    );
  });

  it("MX-91 MX-94 lets the frame span the rows from the strip to the content and scroll inside itself", () => {
    const frame = declarationsOf(AREA_FRAME, ".frame");
    expect(frame.get("grid-row")).toBe("strip-start / content-end");
    expect(declarationsOf(AREA_FRAME, ".body").get("overflow")).toBe("auto");
    // The hidden labels of the content (`position: absolute`) stay in the scrolling pane (FX-02).
    expect(declarationsOf(AREA_FRAME, ".body").get("position")).toBe("relative");
    expect(declarationsOf(RUN_SCREEN, ".screen").get("display")).toBe("contents");
    expect(declarationsOf(RUN_SCREEN, ".screen[hidden]").get("display")).toBe("none");
  });
});

describe("MX-92 the content by width", () => {
  it("MX-92 puts the rhythm column 300 px beside the desk from --split, 360 px from --wide, and nothing more", () => {
    const split = PATIENT.slice(PATIENT.indexOf("@media (--split)"));
    expect(split).toMatch(/grid-template-columns: 18\.75rem minmax\(0, 1fr\);/u);
    expect(split).toMatch(/grid-template-rows: minmax\(0, 1fr\);/u);
    const wide = PATIENT.slice(PATIENT.indexOf("@media (--wide)"));
    expect(wide).toMatch(/grid-template-columns: 22\.5rem minmax\(0, 1fr\);/u);
    expect(PATIENT.match(/@media \(--\w+\)/gu)).toEqual(["@media (--split)", "@media (--wide)"]);
  });

  it("MX-92 stands the rhythm card across the width above the desk between 700 and 1099 px, and in one column below 700 px", () => {
    expect(declarationsOf(PATIENT, ".columns").get("grid-template-columns")).toBe("minmax(0, 1fr)");
    const wide = containerBlock(PATIENT);
    expect(wide).not.toMatch(/grid-template-columns/u);
    expect(wide).toMatch(/grid-template-rows: minmax\(0, auto\) minmax/u);
  });

  it("MX-92 MX-93 gives the desk the height that is left from 700 px, with a floor that keeps a fader at 80 px", () => {
    expect(DESK).toMatch(
      /@container \(min-width: 700px\) \{\s*\.desk \{[^}]*grid-template-rows: max-content max-content max-content minmax\(min-content, 1fr\);[^}]*height: 100%;/u,
    );
  });
});
