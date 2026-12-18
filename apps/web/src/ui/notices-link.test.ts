import { describe, expect, it } from "vitest";

import { isExternalHref } from "./LinkButton.js";
import { noticesUrl } from "./notices-link.js";

describe("noticesUrl", () => {
  it("LL-13 is an address with a scheme, which opens in a new tab and not in the router", () => {
    const url = noticesUrl("http://192.168.1.20:3000");
    expect(url).toBe("http://192.168.1.20:3000/THIRD-PARTY-NOTICES.txt");
    expect(isExternalHref(url)).toBe(true);
  });
});
