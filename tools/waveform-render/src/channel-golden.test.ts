import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  CAPNOGRAM_GOLDEN_TOLERANCE,
  PLETH_GOLDEN_TOLERANCE,
  channelGoldens,
} from "./channel-golden.js";
import { createMemorySystem } from "./memory-system.test-support.js";

import type { ChannelGolden } from "./channel-golden.js";

const GoldenShape = z.object({
  name: z.string(),
  input: z.unknown(),
  samples: z.array(z.number()),
});

function golden(channel: string): ChannelGolden {
  const found = channelGoldens().find((entry) => entry.channel === channel);
  if (found === undefined) {
    throw new Error(`No golden ${channel}`);
  }
  return found;
}

function written(channel: string): Readonly<Record<string, string>> {
  return Object.fromEntries(golden(channel).planFiles());
}

function textOf(channel: string, path: string): string {
  return golden(channel).planFiles().get(path) ?? "";
}

function problems(channel: string, files: Readonly<Record<string, string>>): readonly string[] {
  return golden(channel).findProblems(createMemorySystem(files));
}

function pathOf(channel: string, name: string): string {
  return `packages/waveforms/src/${channel}/golden/${name}.json`;
}

describe("golden files of the channels", () => {
  it("plans the files of the two channels", () => {
    expect(channelGoldens().map((entry) => entry.channel)).toEqual(["pleth", "capnogram"]);
    expect([...golden("pleth").planFiles().keys()]).toEqual(
      ["normal", "no-pulse", "cpr", "paced-capture"].map((name) => pathOf("pleth", name)),
    );
    expect(golden("capnogram").planFiles().size).toBe(4);
  });

  it("stores the name, the query and the samples in each file", () => {
    const text = textOf("pleth", pathOf("pleth", "normal"));
    const file = GoldenShape.parse(JSON.parse(text));

    expect(file.name).toBe("normal");
    expect(file.samples).toHaveLength(1000);
    expect(file.input).toMatchObject({ t0Ms: 0, count: 1000 });
  });

  it("stores 200 samples of the capnogram and rounds the samples to six decimals", () => {
    const file = GoldenShape.parse(JSON.parse(textOf("capnogram", pathOf("capnogram", "normal"))));

    expect(file.samples).toHaveLength(200);
    expect(
      file.samples.every((value) => Math.abs(value * 1e6 - Math.round(value * 1e6)) < 1e-6),
    ).toBe(true);
  });

  it("uses the tolerances 1e-5 for the pleth and 1e-4 mmHg for the capnogram", () => {
    expect(PLETH_GOLDEN_TOLERANCE).toBe(1e-5);
    expect(CAPNOGRAM_GOLDEN_TOLERANCE).toBe(1e-4);
  });

  it.each(["pleth", "capnogram"])("accepts the files it planned for the %s", (channel) => {
    expect(problems(channel, written(channel))).toEqual([]);
  });

  it("names every missing file", () => {
    const result = problems("pleth", {});

    expect(result).toHaveLength(4);
    expect(result.at(0)).toContain("missing");
    expect(result.at(0)).toContain("pnpm waveforms:golden");
  });

  it("reports a file that is not a golden file", () => {
    const files = {
      ...written("pleth"),
      [pathOf("pleth", "cpr")]: JSON.stringify({ name: "cpr" }),
    };

    expect(problems("pleth", files)).toEqual([expect.stringContaining("not a golden file")]);
  });

  it("reports a file that describes another case than the generator's", () => {
    const text = textOf("pleth", pathOf("pleth", "normal"));
    const file = GoldenShape.parse(JSON.parse(text));
    const other = { ...file, input: { ...(file.input as object), count: 999 } };
    const files = { ...written("pleth"), [pathOf("pleth", "normal")]: JSON.stringify(other) };

    expect(problems("pleth", files)).toEqual([expect.stringContaining("another case")]);
  });

  it("accepts a drift below the tolerance and reports one above it", () => {
    const path = pathOf("pleth", "normal");
    const file = GoldenShape.parse(JSON.parse(textOf("pleth", path)));
    const drift = (amount: number): Record<string, string> => ({
      ...written("pleth"),
      [path]: JSON.stringify({ ...file, samples: file.samples.map((value) => value + amount) }),
    });

    expect(problems("pleth", drift(PLETH_GOLDEN_TOLERANCE / 2))).toEqual([]);
    expect(problems("pleth", drift(PLETH_GOLDEN_TOLERANCE * 4))).toEqual([
      expect.stringContaining("differs from the generator"),
    ]);
  });

  it("reports a file with the wrong number of samples", () => {
    const path = pathOf("capnogram", "cpr");
    const file = GoldenShape.parse(JSON.parse(textOf("capnogram", path)));
    const files = {
      ...written("capnogram"),
      [path]: JSON.stringify({ ...file, samples: file.samples.slice(1) }),
    };

    expect(problems("capnogram", files)).toEqual([
      expect.stringContaining("differs from the generator"),
    ]);
  });

  it("would notice a change of the generator: a shifted pleth is reported", () => {
    const path = pathOf("pleth", "normal");
    const file = GoldenShape.parse(JSON.parse(textOf("pleth", path)));
    const shifted = { ...file, samples: [0, ...file.samples.slice(0, -1)] };

    expect(
      problems("pleth", { ...written("pleth"), [path]: JSON.stringify(shifted) }),
    ).toHaveLength(1);
  });
});
