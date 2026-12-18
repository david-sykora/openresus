import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { applyDocumentTheme, useRouteTheme, withRouteTheme } from "./route-theme.js";
import { useThemeChoice } from "./theme-choice.js";
import { FlipQuery, RecordingStore, themeServices } from "./theme.test-support.js";
import { ThemeProvider } from "./ThemeProvider.js";

import type { ThemeChoice } from "./theme-choice.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
});

function pageTheme(): string | null {
  return document.documentElement.getAttribute("data-theme");
}

const Page: Component = () => <main data-testid="route-page" />;

describe("route theme", () => {
  it("sets data-theme on the document element", () => {
    applyDocumentTheme("light");
    expect(pageTheme()).toBe("light");
    applyDocumentTheme("dark");
    expect(pageTheme()).toBe("dark");
  });

  it("a viewer route shows the viewer's theme while mounted and follows a change", () => {
    const Themed = withRouteTheme("viewer", Page);
    let choice: ThemeChoice | undefined;
    const Probe: Component = () => {
      choice = useThemeChoice();
      return <Themed />;
    };
    render(() => (
      <ThemeProvider services={themeServices(new FlipQuery(true), new RecordingStore())}>
        <Probe />
      </ThemeProvider>
    ));
    expect(pageTheme()).toBe("light");
    choice?.setTheme("dark");
    expect(pageTheme()).toBe("dark");
    choice?.setTheme("light");
    expect(pageTheme()).toBe("light");
  });

  it("a dark route is dark whatever the viewer chose", () => {
    const Dark = withRouteTheme("dark", Page);
    let choice: ThemeChoice | undefined;
    const Probe: Component = () => {
      choice = useThemeChoice();
      return <Dark />;
    };
    render(() => (
      <ThemeProvider services={themeServices(new FlipQuery(true), new RecordingStore())}>
        <Probe />
      </ThemeProvider>
    ));
    expect(pageTheme()).toBe("dark");
    choice?.setTheme("light");
    expect(pageTheme()).toBe("dark");
  });

  it("renders the wrapped page", () => {
    const Themed = withRouteTheme("viewer", Page);
    const view = render(() => <Themed />);
    expect(view.getByTestId("route-page")).toBeTruthy();
  });

  it("a viewer route without a provider falls back to dark", () => {
    const Probe: Component = () => {
      useRouteTheme("viewer");
      return <span />;
    };
    render(() => <Probe />);
    expect(pageTheme()).toBe("dark");
  });
});
