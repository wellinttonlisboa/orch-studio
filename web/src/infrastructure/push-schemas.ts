import { z } from "zod";

export const vapidPublicSchema = z
  .object({
    publicKey: z.string(),
    subject: z.string(),
  })
  .passthrough();

export const pushPreferencesSchema = z
  .object({
    enabled: z.boolean(),
    subscribed: z.boolean(),
    notifyYou: z.boolean(),
    notifyBad: z.boolean(),
    notifyOk: z.boolean(),
  })
  .passthrough();

export const okPushSchema = z.object({ ok: z.literal(true) }).passthrough();
