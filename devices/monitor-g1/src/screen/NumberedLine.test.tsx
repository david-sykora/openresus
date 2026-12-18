import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { NumberedLine } from "./NumberedLine.js";

afterEach(cleanup);

describe("NumberedLine", () => {
  it("G1-SCR-011 the number inside the text is drawn Bold and the text around it plain", () => {
    const { container } = render(() => <NumberedLine text="PR 80 /min" value="80" />);
    expect(container.textContent).toBe("PR 80 /min");
    expect(container.firstElementChild?.tagName).toBe("SPAN");
    expect(container.querySelector("span span")?.textContent).toBe("80");
  });

  it("G1-SCR-011 the missing number `–` is drawn Bold in the same place", () => {
    const { container } = render(() => <NumberedLine text="RR – /min" value="–" />);
    expect(container.querySelector("span span")?.textContent).toBe("–");
    expect(container.textContent).toBe("RR – /min");
  });

  it("G1-SCR-011 a text that does not contain its number is drawn whole without a Bold part", () => {
    const { container } = render(() => <NumberedLine text="Attach the cuff" value="80" />);
    expect(container.textContent).toBe("Attach the cuff");
    expect(container.querySelector("span span")).toBeNull();
  });
});
