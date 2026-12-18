import { z } from "zod";

/** Longest device label, in characters (after trimming). */
export const MAX_DEVICE_LABEL_LENGTH = 40;

/**
 * Name an instructor gives a device instance: 1 to {@link MAX_DEVICE_LABEL_LENGTH}
 * characters after the surrounding white space is trimmed. A client shows its
 * own default ("<model name> <first 4 hex digits of the instance id>") for a
 * device without a label.
 */
export const DeviceLabelSchema = z.string().trim().min(1).max(MAX_DEVICE_LABEL_LENGTH);

/** A device label. */
export type DeviceLabel = z.infer<typeof DeviceLabelSchema>;
