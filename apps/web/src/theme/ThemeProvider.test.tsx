import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { useThemeChoice } from "./theme-choice.js";
import { THEME_STORAGE_KEY } from "./theme-store.js";
import { FlipQuery, RecordingStore, themeServices } from "./theme.test-support.js";
import { ThemeProvider } from "./ThemeProvider.js";

import type { ThemeChoice } from "./theme-choice.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

/** Renders a provider and hands out the choice that a child component sees. */
function mountProvider(query: FlipQuery, store: RecordingStore): ThemeChoice {
  let seen: ThemeChoice | undefined;
  const Probe: Component = () => {
    seen = useThemeChoice();
    return <span />;
  };
  render(() => (
    <ThemeProvider services={themeServices(query, store)}>
      <Probe />
    </ThemeProvider>
  ));
  if (seen === undefined) {
    throw new Error("The probe did not render.");
  }
  return seen;
}

describe("theme provider", () => {
  it("shows light for a light operating system without a stored choice", () => {
    expect(mountProvider(new FlipQuery(true), new RecordingStore()).theme()).toBe("light");
  });

  it("shows dark for a dark operating system without a stored choice", () => {
    expect(mountProvider(new FlipQuery(false), new RecordingStore()).theme()).toBe("dark");
  });

  it("follows a change of the operating system until the viewer chooses", () => {
    const query = new FlipQuery(false);
    const choice = mountProvider(query, new RecordingStore());
    query.flip(true);
    expect(choice.theme()).toBe("light");
    choice.setTheme("dark");
    query.flip(true);
    expect(choice.theme()).toBe("dark");
  });

  it("uses a stored choice instead of the operating system", () => {
    const store = new RecordingStore();
    store.setItem(THEME_STORAGE_KEY, "dark");
    expect(mountProvider(new FlipQuery(true), store).theme()).toBe("dark");
  });

  it("ignores an invalid stored value", () => {
    const store = new RecordingStore();
    store.setItem(THEME_STORAGE_KEY, "sepia");
    expect(mountProvider(new FlipQuery(true), store).theme()).toBe("light");
  });

  it("applies the new theme at once and stores it", () => {
    const store = new RecordingStore();
    const choice = mountProvider(new FlipQuery(true), store);
    choice.setTheme("dark");
    expect(choice.theme()).toBe("dark");
    expect(store.values.get(THEME_STORAGE_KEY)).toBe("dark");
  });

  it("listens to the operating system while mounted and stops with the provider", () => {
    const query = new FlipQuery(false);
    mountProvider(query, new RecordingStore());
    expect(query.listenerCount()).toBe(1);
    cleanup();
    expect(query.listenerCount()).toBe(0);
  });
});
