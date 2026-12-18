import { z } from "zod";

/**
 * Switches Zod to its interpreter in the browser. Without this, Zod probes
 * `new Function("")` when it creates the first object schema, and the server's
 * Content Security Policy (no `unsafe-eval`) reports that probe as a
 * `securitypolicyviolation`. Zod falls back to the interpreter anyway, so
 * parsing results do not change.
 *
 * Zod decides when a schema is created, so `main.tsx` imports this module
 * first, before any module that creates schemas.
 */
z.config({ jitless: true });
