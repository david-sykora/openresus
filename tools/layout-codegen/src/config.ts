import { z } from "zod";

import { LayoutCodegenError } from "./errors.js";

/** File name of the per-device configuration, inside the device folder. */
export const CONFIG_FILE_NAME = "layout.config.json";

function isInsideFolder(path: string): boolean {
  return (
    !path.startsWith("/") &&
    !path.includes("\\") &&
    path.split("/").every((segment) => segment !== ".." && segment !== "")
  );
}

const FolderRelativePathSchema = z
  .string()
  .refine(isInsideFolder, "must be a relative path inside the device folder, without '..'");

const ElementIdSchema = z.string().min(1);

const StageSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
});

/** Schema of `devices/<id>/layout.config.json`. */
export const LayoutConfigSchema = z
  .strictObject({
    /** SVG to read, relative to the device folder. */
    svg: FolderRelativePathSchema,
    /** Generated TypeScript file to write, relative to the device folder. */
    output: FolderRelativePathSchema,
    /** Rectangle the SVG view box is mapped onto, in stage px; the height follows from the aspect ratio. */
    stage: StageSchema,
    /**
     * Width of the 16:9 box (the viewport) at which the layout must keep the positions it had when the stage was a
     * 1920 x 1080 box that the art was centred in (ADR 0026). Absent for a stage that is not centred.
     */
    centredInWidth: z.number().positive().optional(),
    /** ID of the `<image>` element that holds the device picture. */
    imageElementId: ElementIdSchema,
    /** IDs of the hotspot elements to measure. */
    elements: z.array(ElementIdSchema).min(1),
  })
  .superRefine((config, context) => {
    const seen = new Set<string>();
    config.elements.forEach((id, index) => {
      if (seen.has(id)) {
        context.addIssue({
          code: "custom",
          path: ["elements", index],
          message: `duplicate ID "${id}"`,
        });
      }
      seen.add(id);
    });
    if (seen.has(config.imageElementId)) {
      context.addIssue({
        code: "custom",
        path: ["imageElementId"],
        message: `"${config.imageElementId}" is the image element and must not also be declared in elements`,
      });
    }
  });

/** A validated device layout configuration. */
export type LayoutConfig = z.infer<typeof LayoutConfigSchema>;

function describeIssue(issue: z.core.$ZodIssue): string {
  const where = issue.path.length === 0 ? "" : `${issue.path.map(String).join(".")}: `;
  return `${where}${issue.message}`;
}

/**
 * Parses and validates the text of a configuration file.
 *
 * @param text - File content.
 * @param source - Repository-relative path, used in error messages.
 * @throws LayoutCodegenError when the text is not JSON or does not match the schema.
 */
export function parseLayoutConfig(text: string, source: string): LayoutConfig {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error: unknown) {
    // Invalid JSON is a configuration error: it is reported with the file name (exit code 2).
    const reason = error instanceof Error ? error.message : "unknown error";
    throw new LayoutCodegenError(`${source}: invalid JSON: ${reason}`);
  }
  const result = LayoutConfigSchema.safeParse(json);
  if (!result.success) {
    throw new LayoutCodegenError(
      `${source}: invalid configuration: ${result.error.issues.map(describeIssue).join("; ")}`,
    );
  }
  return result.data;
}
