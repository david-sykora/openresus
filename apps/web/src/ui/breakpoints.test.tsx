import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { createTestServices } from "../device-host/services.test-support.js";
import tokensCss from "../styles/tokens.css?raw";
import { BREAKPOINTS_PX, minWidthQuery } from "./breakpoints.js";
import { createMediaQuery } from "./media-query.js";

import type { AppServices, MediaQuery, MediaQueryChange } from "../services/app-services.js";
import type { Component } from "solid-js";

/** A media query whose match can be flipped from the test. */
class FlipQuery implements MediaQuery {
  public matches: boolean;
  private listener: ((event: MediaQueryChange) => void) | undefined;

  public constructor(matches: boolean) {
    this.matches = matches;
  }

  public addEventListener(_type: "change", listener: (event: MediaQueryChange) => void): void {
    this.listener = listener;
  }

  public removeEventListener(_type: "change", listener: (event: MediaQueryChange) => void): void {
    if (this.listener === listener) {
      this.listener = undefined;
    }
  }

  public flip(matches: boolean): void {
    this.matches = matches;
    this.listener?.({ matches });
  }
}

function customMediaQuery(css: string, name: string): string {
  const prefix = `@custom-media ${name} `;
  for (const line of css.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith(prefix)) {
      return trimmed.slice(prefix.length).replace(/;$/, "");
    }
  }
  throw new Error(`${name} is missing from tokens.css`);
}

function servicesFor(query: FlipQuery): AppServices {
  const base = createTestServices().services;
  return { ...base, matchMedia: () => query };
}

describe("breakpoints", () => {
  const css = tokensCss;

  afterEach(() => {
    cleanup();
  });

  it("uses the same pixel widths as the custom media", () => {
    expect(customMediaQuery(css, "--split")).toBe(minWidthQuery(BREAKPOINTS_PX.split));
    expect(customMediaQuery(css, "--wide")).toBe(minWidthQuery(BREAKPOINTS_PX.wide));
    expect(customMediaQuery(css, "--large")).toBe(minWidthQuery(BREAKPOINTS_PX.large));
  });

  it("follows matchMedia from the app services", () => {
    const query = new FlipQuery(false);
    const Probe: Component = () => {
      const matches = createMediaQuery(servicesFor(query), minWidthQuery(BREAKPOINTS_PX.split));
      return <p>{matches() ? "wide" : "compact"}</p>;
    };
    render(() => <Probe />);
    expect(screen.getByText("compact")).toBeTruthy();
    query.flip(true);
    expect(screen.getByText("wide")).toBeTruthy();
  });
});
