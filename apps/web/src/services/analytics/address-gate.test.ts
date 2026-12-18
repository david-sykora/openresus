import { describe, expect, it } from "vitest";

import { holdsTokenFragment, whenAddressIsClean } from "./address-gate.js";
import { announceAddressCleaned } from "./analytics-context.js";
import { createFakeWindow } from "./analytics.test-support.js";

const TOKEN_FRAGMENT = `#t=${"A".repeat(43)}`;

async function settled(promise: Promise<void>): Promise<boolean> {
  let done = false;
  void promise.then(() => {
    done = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  return done;
}

describe("holdsTokenFragment", () => {
  it.each([
    ["", false],
    ["#", false],
    ["#how-it-works", false],
    [TOKEN_FRAGMENT, true],
    ["#x&t=abc", true],
  ])("AN-05 judges the fragment %j: %s", (hash, expected) => {
    expect(holdsTokenFragment(hash)).toBe(expected);
  });
});

describe("whenAddressIsClean", () => {
  it("AN-05 opens at once when the address holds no #t= fragment", async () => {
    expect(await settled(whenAddressIsClean(createFakeWindow("")))).toBe(true);
    expect(await settled(whenAddressIsClean(createFakeWindow("#how")))).toBe(true);
  });

  it("AN-05 AN-07 stays closed while the fragment is there, also after unrelated events", async () => {
    const page = createFakeWindow(TOKEN_FRAGMENT);
    const gate = whenAddressIsClean(page);
    expect(await settled(gate)).toBe(false);
    page.dispatchEvent(new Event("hashchange"));
    page.dispatchEvent(new Event("popstate"));
    expect(await settled(gate)).toBe(false);
  });

  it("AN-05 opens when the app announces that it removed the fragment", async () => {
    const page = createFakeWindow(TOKEN_FRAGMENT);
    const gate = whenAddressIsClean(page);
    page.setHash("");
    announceAddressCleaned(page);
    expect(await settled(gate)).toBe(true);
  });

  it("AN-05 opens when a hashchange or a popstate shows that the fragment is gone", async () => {
    for (const name of ["hashchange", "popstate"]) {
      const page = createFakeWindow(TOKEN_FRAGMENT);
      const gate = whenAddressIsClean(page);
      page.setHash("");
      page.dispatchEvent(new Event(name));
      expect(await settled(gate)).toBe(true);
    }
  });

  it("AN-05 stays closed when the announcement comes but the fragment is still there", async () => {
    const page = createFakeWindow(TOKEN_FRAGMENT);
    const gate = whenAddressIsClean(page);
    announceAddressCleaned(page);
    expect(await settled(gate)).toBe(false);
  });
});
