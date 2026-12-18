import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";
import { LandingPicturesError } from "./landing-pictures-error.js";

import type { CliPorts } from "./cli.js";
import type { PictureInfo } from "./picture-check.js";

const A: PictureInfo = { fileName: "a.webp", bytes: 10, width: 4, height: 3, alpha: false };
const B: PictureInfo = { fileName: "a.webp", bytes: 11, width: 4, height: 5, alpha: false };

/** The ports of the command line over fixed folders, with the text written so far. */
interface CollectingPorts extends CliPorts {
  readonly text: () => string;
}

/** Ports over fixed folders; the output is collected. */
function ports(sets: ReadonlyMap<string, readonly PictureInfo[]>): CollectingPorts {
  let output = "";
  return {
    readSet: (directory): Promise<readonly PictureInfo[]> => {
      const set = sets.get(directory);
      if (set === undefined) {
        return Promise.reject(new LandingPicturesError(`no folder ${directory}`));
      }
      return Promise.resolve(set);
    },
    write: (text): void => {
      output += text;
    },
    text: () => output,
  };
}

describe("runCli", () => {
  it("list prints one line per picture and exits 0", async () => {
    const io = ports(new Map([["one", [A]]]));
    expect(await runCli(["list", "one"], io)).toBe(0);
    expect(io.text()).toBe("a.webp  4 x 3  10 bytes\n");
  });

  it("compare exits 0 for two runs with the same names and dimensions", async () => {
    const io = ports(
      new Map([
        ["one", [A]],
        ["two", [{ ...A, bytes: 99 }]],
      ]),
    );
    expect(await runCli(["compare", "one", "two"], io)).toBe(0);
    expect(io.text()).toContain("same file names and dimensions");
  });

  it("compare exits 1 and prints the differences", async () => {
    const io = ports(
      new Map([
        ["one", [A]],
        ["two", [B]],
      ]),
    );
    expect(await runCli(["compare", "one", "two"], io)).toBe(1);
    expect(io.text()).toContain("a.webp is 4 x 3 in the first set and 4 x 5 in the second");
  });

  it("an unreadable folder is reported and exits 1", async () => {
    const io = ports(new Map());
    expect(await runCli(["list", "missing"], io)).toBe(1);
    expect(io.text()).toBe("no folder missing\n");
  });

  it.each([[[]], [["list"]], [["compare", "one"]], [["list", "a", "b"]], [["other", "a"]]])(
    "the arguments %j print the usage and exit 1",
    async (args) => {
      const io = ports(new Map());
      expect(await runCli(args, io)).toBe(1);
      expect(io.text()).toContain("Usage:");
    },
  );

  it("an error that is not a file or tool error is not hidden", async () => {
    const io: CliPorts = {
      readSet: () => Promise.reject(new TypeError("bug")),
      write: () => undefined,
    };
    await expect(runCli(["list", "x"], io)).rejects.toThrow("bug");
  });
});
