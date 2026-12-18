import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import { typedObject } from "./typed-object.js";

const PayloadSchema = z.strictObject({ value: z.int(), flag: z.boolean().optional() });
const ExampleSchema = typedObject("example", PayloadSchema);

describe("typedObject", () => {
  it("adds the literal type to the payload fields", () => {
    expect(ExampleSchema.parse({ type: "example", value: 3 })).toEqual({
      type: "example",
      value: 3,
    });
  });

  it("rejects a wrong or missing type, bad fields and unknown keys", () => {
    expect(ExampleSchema.safeParse({ type: "other", value: 3 }).success).toBe(false);
    expect(ExampleSchema.safeParse({ value: 3 }).success).toBe(false);
    expect(ExampleSchema.safeParse({ type: "example", value: "3" }).success).toBe(false);
    expect(ExampleSchema.safeParse({ type: "example", value: 3, extra: 1 }).success).toBe(false);
  });

  it("leaves the payload schema unchanged", () => {
    expect(PayloadSchema.safeParse({ value: 3 }).success).toBe(true);
    expect(PayloadSchema.safeParse({ type: "example", value: 3 }).success).toBe(false);
  });

  it("members work in a discriminated union", () => {
    const union = z.discriminatedUnion("type", [
      ExampleSchema,
      typedObject("second", z.strictObject({ name: z.string() })),
    ]);

    expect(union.parse({ type: "second", name: "n" })).toEqual({ type: "second", name: "n" });
    expect(union.safeParse({ type: "third" }).success).toBe(false);
  });

  it("infers the literal type", () => {
    expectTypeOf<z.infer<typeof ExampleSchema>["type"]>().toEqualTypeOf<"example">();
    expectTypeOf<z.infer<typeof ExampleSchema>["value"]>().toEqualTypeOf<number>();
  });
});
