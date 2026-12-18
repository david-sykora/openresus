import { format } from "prettier";
import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";

import type { SourceFormatter } from "./generate.js";
import type { SystemAccess } from "./system.js";

const formatWithPrettier: SourceFormatter = (source) =>
  format(source, { parser: "typescript", printWidth: 100, trailingComma: "all" });

const CONFIG = {
  svg: "assets/layout.svg",
  output: "src/layout.generated.ts",
  stage: { x: 0, y: 0, width: 200 },
  imageElementId: "img",
  elements: ["button_outline", "status_led"],
};

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
  <image id="img" x="0" y="0" width="100" height="50"/>
  <g transform="translate(10,10)">
    <rect id="button_outline" x="1" y="2" width="4" height="6"/>
    <ellipse id="status_led" cx="20" cy="10" rx="2" ry="2"/>
  </g>
</svg>`;

interface RunResult {
  readonly code: number;
  readonly output: readonly string[];
  readonly files: ReadonlyMap<string, string>;
}

async function run(
  initial: Readonly<Record<string, string>>,
  ...args: readonly string[]
): Promise<RunResult> {
  const files = new Map(Object.entries(initial));
  const system: SystemAccess = {
    listDirectories: (directory: string): readonly string[] =>
      [
        ...new Set(
          [...files.keys()]
            .filter((path) => path.startsWith(`${directory}/`))
            .map((path) => path.slice(directory.length + 1).split("/")[0] ?? ""),
        ),
      ].sort(),
    readTextFile: (path: string): string | undefined => files.get(path),
    writeTextFile: (path: string, text: string): void => {
      files.set(path, text);
    },
  };
  const output: string[] = [];
  const code = await runCli({
    args,
    system,
    format: formatWithPrettier,
    writeOut: (line: string): void => {
      output.push(line);
    },
  });
  return { code, output, files };
}

function device(
  name: string,
  svg: string = SVG,
  config: unknown = CONFIG,
): Readonly<Record<string, string>> {
  return {
    [`devices/${name}/layout.config.json`]: JSON.stringify(config),
    [`devices/${name}/assets/layout.svg`]: svg,
  };
}

const OUTPUT = "devices/dev-a/src/layout.generated.ts";

describe("layout-codegen gen", () => {
  it("writes the generated file of a device", async () => {
    const result = await run(device("dev-a"), "gen");
    expect(result.code).toBe(0);
    expect(result.output).toEqual([`layout-codegen: wrote ${OUTPUT} (2 element(s))`]);
    const source = result.files.get(OUTPUT) ?? "";
    expect(source).toContain('export type LayoutElementId = "button_outline" | "status_led";');
    expect(source).toContain("} satisfies DeviceLayout<LayoutElementId>;");
  });

  it("writes the file where the configuration says, relative to the device folder", async () => {
    const result = await run(
      device("dev-a", SVG, { ...CONFIG, output: "generated/layout.ts" }),
      "gen",
    );
    expect(result.code).toBe(0);
    expect([...result.files.keys()]).toContain("devices/dev-a/generated/layout.ts");
  });

  it("processes every device with a configuration and skips the others", async () => {
    const result = await run(
      {
        ...device("dev-b"),
        ...device("dev-a"),
        "devices/no-layout/package.json": "{}",
      },
      "gen",
    );
    expect(result.code).toBe(0);
    expect(result.output.map((line) => line.split(" ")[2])).toEqual([
      "devices/dev-a/src/layout.generated.ts",
      "devices/dev-b/src/layout.generated.ts",
    ]);
    expect([...result.files.keys()].some((path) => path.startsWith("devices/no-layout/src"))).toBe(
      false,
    );
  });

  it("writes nothing and exits 1 when a declared element is missing, naming the ID", async () => {
    const result = await run(
      device("dev-a", SVG, { ...CONFIG, elements: ["button_outline", "gone_outline"] }),
      "gen",
    );
    expect(result.code).toBe(1);
    expect(result.output).toEqual([
      "layout-codegen: devices/dev-a: gone_outline: not found in the SVG",
      "layout-codegen: 1 problem(s)",
    ]);
    expect(result.files.has(OUTPUT)).toBe(false);
  });

  it("does not write any device when another device has problems", async () => {
    const result = await run(
      {
        ...device("dev-a"),
        ...device("dev-b", SVG.replace('id="status_led"', 'id="other"')),
      },
      "gen",
    );
    expect(result.code).toBe(1);
    expect(result.files.has(OUTPUT)).toBe(false);
  });

  it("exits 2 for an invalid configuration", async () => {
    const result = await run(device("dev-a", SVG, { ...CONFIG, elements: [] }), "gen");
    expect(result.code).toBe(2);
    expect(result.output[0]).toMatch(
      /^layout-codegen: devices\/dev-a\/layout\.config\.json: invalid configuration: elements/,
    );
  });

  it("exits 2 for a configuration that is not JSON", async () => {
    const result = await run({ "devices/dev-a/layout.config.json": "{" }, "gen");
    expect(result.code).toBe(2);
    expect(result.output[0]).toContain("invalid JSON");
  });

  it("exits 2 when the configured SVG does not exist", async () => {
    const result = await run({ "devices/dev-a/layout.config.json": JSON.stringify(CONFIG) }, "gen");
    expect(result.code).toBe(2);
    expect(result.output[0]).toBe(
      "layout-codegen: devices/dev-a/layout.config.json: svg file not found: devices/dev-a/assets/layout.svg",
    );
  });

  it("exits 2 when a configuration error and an element problem occur together", async () => {
    const result = await run(
      {
        ...device("dev-a", SVG.replace('id="status_led"', 'id="other"')),
        "devices/dev-b/layout.config.json": "{",
      },
      "gen",
    );
    expect(result.code).toBe(2);
    expect(result.output.at(-1)).toBe("layout-codegen: 2 problem(s)");
  });
});

describe("layout-codegen check", () => {
  it("passes after gen", async () => {
    const generated = await run(device("dev-a"), "gen");
    const result = await run(Object.fromEntries(generated.files), "check");
    expect(result.code).toBe(0);
    expect(result.output).toEqual(["layout-codegen: clean (1 device(s))"]);
  });

  it("passes for a repository without layout devices", async () => {
    const result = await run({ "devices/x/package.json": "{}" }, "check");
    expect(result.code).toBe(0);
    expect(result.output).toEqual(["layout-codegen: clean (0 device(s))"]);
  });

  it("fails when the generated file is missing", async () => {
    const result = await run(device("dev-a"), "check");
    expect(result.code).toBe(1);
    expect(result.output).toEqual([
      `layout-codegen: ${OUTPUT}: missing; run \`pnpm layout:gen\``,
      "layout-codegen: 1 problem(s)",
    ]);
  });

  it("fails after a manual edit of the generated file", async () => {
    const generated = await run(device("dev-a"), "gen");
    const edited = (generated.files.get(OUTPUT) ?? "").replace("x: 22,", "x: 23,");
    expect(edited).not.toBe(generated.files.get(OUTPUT));
    const result = await run({ ...Object.fromEntries(generated.files), [OUTPUT]: edited }, "check");
    expect(result.code).toBe(1);
    expect(result.output[0]).toBe(`layout-codegen: ${OUTPUT}: stale; run \`pnpm layout:gen\``);
  });

  it("fails when the SVG changed after the file was generated", async () => {
    const generated = await run(device("dev-a"), "gen");
    const moved = SVG.replace('x="1" y="2"', 'x="3" y="2"');
    const result = await run(
      { ...Object.fromEntries(generated.files), "devices/dev-a/assets/layout.svg": moved },
      "check",
    );
    expect(result.code).toBe(1);
    expect(result.output[0]).toContain("stale");
  });

  it("fails when a declared element is missing from the SVG, even if the file is fresh", async () => {
    const generated = await run(device("dev-a"), "gen");
    const result = await run(
      {
        ...Object.fromEntries(generated.files),
        "devices/dev-a/assets/layout.svg": SVG.replace('id="status_led"', 'id="other"'),
      },
      "check",
    );
    expect(result.code).toBe(1);
    expect(result.output[0]).toBe(
      "layout-codegen: devices/dev-a: status_led: not found in the SVG",
    );
  });

  it("exits 2 for an invalid configuration", async () => {
    const result = await run({ "devices/dev-a/layout.config.json": "[]" }, "check");
    expect(result.code).toBe(2);
  });

  it("does not write anything", async () => {
    const result = await run(device("dev-a"), "check");
    expect(result.files.has(OUTPUT)).toBe(false);
  });
});

describe("layout-codegen usage", () => {
  it("exits 2 with the usage for a missing or unknown command or extra arguments", async () => {
    for (const args of [[], ["build"], ["gen", "extra"], ["check", "gen"]]) {
      const result = await run({}, ...args);
      expect(result.code, args.join(" ")).toBe(2);
      expect(result.output).toEqual(["layout-codegen: Usage: layout-codegen gen|check"]);
    }
  });

  it("rethrows failures that are not configuration errors", async () => {
    const failure = new Error("disk failure");
    await expect(
      runCli({
        args: ["check"],
        system: {
          listDirectories: (): readonly string[] => ["dev-a"],
          readTextFile: (): string => {
            throw failure;
          },
          writeTextFile: (): void => undefined,
        },
        format: formatWithPrettier,
        writeOut: (): void => undefined,
      }),
    ).rejects.toBe(failure);
  });
});
