import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { format, resolveConfig } from "prettier";
import { describe, expect, it } from "vitest";

import { buildLayout } from "./build-layout.js";
import { runCli } from "./cli.js";
import { parseLayoutConfig } from "./config.js";
import { createSystemAccess } from "./system.js";

import type { BuiltLayout } from "./build-layout.js";

const repositoryRoot = execFileSync("git", ["rev-parse", "--show-toplevel"])
  .toString("utf8")
  .trim();

const DEVICE_DIR = "devices/monitor-l15";

async function runInRepository(command: string): Promise<readonly string[]> {
  const options =
    (await resolveConfig(`${repositoryRoot}/package.json`, { editorconfig: true })) ?? {};
  const output: string[] = [];
  const code = await runCli({
    args: [command],
    system: createSystemAccess(repositoryRoot),
    format: (source: string): Promise<string> =>
      format(source, { ...options, parser: "typescript" }),
    writeOut: (line: string): void => {
      output.push(line);
    },
  });
  return [String(code), ...output];
}

function readRepositoryFile(path: string): string {
  return readFileSync(join(repositoryRoot, path), "utf8");
}

function monitorLayout(): BuiltLayout {
  const config = parseLayoutConfig(
    readRepositoryFile(`${DEVICE_DIR}/layout.config.json`),
    `${DEVICE_DIR}/layout.config.json`,
  );
  const result = buildLayout(config, readRepositoryFile(`${DEVICE_DIR}/assets/layout.svg`));
  if (result.kind !== "layout") {
    throw new Error(`MonitorL15 layout has problems: ${result.problems.join("; ")}`);
  }
  return result.layout;
}

/** Every `layout ID` named in a backticked table cell of the controls specification. */
function specifiedLayoutIds(): readonly string[] {
  const text = readRepositoryFile("docs/devices/monitor-l15/01-controls.md");
  const ids = new Set<string>();
  for (const [, id] of text.matchAll(/`([a-z0-9_]+)`/g)) {
    if (id?.includes("_") === true) {
      ids.add(id);
    }
  }
  return [...ids].sort();
}

/** Tests that start processes or scan the whole repository can be slow on a loaded machine with coverage (vitest default: 5 s). */
const PROCESS_TIMEOUT_MS = 60_000;

describe("MonitorL15 layout", { timeout: PROCESS_TIMEOUT_MS }, () => {
  it("passes layout:check on this repository, so the generated file is fresh", async () => {
    const [code, ...output] = await runInRepository("check");
    expect({ code, output: output.join("\n") }).toMatchObject({ code: "0" });
    expect(output.at(-1)).toMatch(/^layout-codegen: clean \(\d+ device\(s\)\)$/);
  });

  it("declares every layout ID of the controls specification plus display_area", () => {
    const config = parseLayoutConfig(
      readRepositoryFile(`${DEVICE_DIR}/layout.config.json`),
      `${DEVICE_DIR}/layout.config.json`,
    );
    expect([...config.elements].sort()).toEqual(
      [...new Set([...specifiedLayoutIds(), "display_area"])].sort(),
    );
    expect(config.stage).toEqual({ x: 0, y: 0, width: 1744.17 });
    expect(config.centredInWidth).toBe(1920);
    expect(config.imageElementId).toBe("image1");
  });

  it("maps the view box onto the full stage height at the origin", () => {
    // 604 x 374 units at 1080 / 374 px per unit: 1744.17 x 1080 px, the art rectangle (ADR 0026).
    expect(monitorLayout().stage).toEqual({ x: 0, y: 0, width: 1744.17, height: 1080 });
  });

  it("puts every box inside the stage", () => {
    const layout = monitorLayout();
    const { stage } = layout;
    expect(layout.elements.length).toBeGreaterThan(0);
    for (const element of layout.elements) {
      expect(element.x, element.id).toBeGreaterThanOrEqual(stage.x);
      expect(element.y, element.id).toBeGreaterThanOrEqual(stage.y);
      expect(element.x + element.width, element.id).toBeLessThanOrEqual(stage.x + stage.width);
      expect(element.y + element.height, element.id).toBeLessThanOrEqual(stage.y + stage.height);
    }
  });

  it("writes LED indicators as ellipses and the display area as a rect", () => {
    const shapes = new Map(monitorLayout().elements.map((element) => [element.id, element.shape]));
    expect(shapes.get("display_area")).toBe("rect");
    expect(shapes.get("power_button_led")).toBe("ellipse");
    expect(shapes.get("service_led_indicator")).toBe("ellipse");
  });

  it("writes the image box larger than the stage", () => {
    const { image, stage } = monitorLayout();
    expect(image.width).toBeGreaterThan(stage.width);
    expect(image.height).toBeGreaterThan(stage.height);
    expect(image.x).toBeLessThan(stage.x);
  });

  it("gives the display area an aspect ratio close to 4:3", () => {
    const display = monitorLayout().elements.find((element) => element.id === "display_area");
    expect(display).toBeDefined();
    const ratio = (display?.width ?? 0) / (display?.height ?? 1);
    // measured: 817.81 / 605.86 = 1.350 (4:3 = 1.333)
    expect(ratio).toBeGreaterThan(1.3);
    expect(ratio).toBeLessThan(1.4);
  });
});
