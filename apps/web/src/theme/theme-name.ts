import { z } from "zod";

/** The two colour themes of the landing page and the session setup page (ADR 0020). */
export const ThemeNameSchema = z.enum(["light", "dark"]);

/** `"light"` or `"dark"`. */
export type ThemeName = z.infer<typeof ThemeNameSchema>;
