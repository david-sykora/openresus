import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface FunctionConstructorSpy {
  readonly calls: () => number;
}

const functionConstructor = Function;

/** Counts the calls of the `Function` constructor while delegating to it. */
function spyOnFunctionConstructor(): FunctionConstructorSpy {
  let count = 0;
  vi.stubGlobal(
    "Function",
    new Proxy(functionConstructor, {
      construct(target: FunctionConstructor, args: readonly string[]): object {
        count += 1;
        return new target(...args);
      },
    }),
  );
  return { calls: (): number => count };
}

beforeEach(async () => {
  vi.resetModules();
  // Zod is loaded once per test file and shared; every test starts from its default setting.
  const { z } = await import("zod");
  z.config({ jitless: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("zod-config", () => {
  it("sets Zod's global config to jitless when the module is evaluated", async () => {
    const { z } = await import("zod");
    expect(z.core.globalConfig.jitless).toBe(false);
    await import("./zod-config.js");
    expect(z.core.globalConfig.jitless).toBe(true);
  });

  it("creates and parses object schemas after the module without the Function constructor", async () => {
    await import("./zod-config.js");
    const { z } = await import("zod");
    const spy = spyOnFunctionConstructor();
    const schema = z.object({ name: z.string(), nested: z.object({ n: z.number() }) });
    const parsed = schema.parse({ name: "a", nested: { n: 1 } });
    expect(parsed).toEqual({ name: "a", nested: { n: 1 } });
    expect(schema.safeParse({ name: 1 }).success).toBe(false);
    expect(spy.calls()).toBe(0);
  });

  it("control: with jitless off an object schema probes the Function constructor", async () => {
    const { z } = await import("zod");
    const spy = spyOnFunctionConstructor();
    z.object({ name: z.string() });
    expect(spy.calls()).toBeGreaterThan(0);
  });

  it("the entry imports this module before every other module", async () => {
    const { default: mainSource } = await import("./main.tsx?raw");
    const imports = mainSource
      .split("\n")
      .filter((line) => line.startsWith("import "))
      .map((line) => line.slice("import ".length));
    expect(imports[0]).toBe('"./zod-config.js";');
  });
});
