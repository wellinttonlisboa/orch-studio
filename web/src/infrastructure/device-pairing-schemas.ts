import { z } from "zod";

export const pairingQrSchema = z.object({
  v: z.number(),
  pairingId: z.string(),
  host: z.string(),
  port: z.number(),
});

export const pairingStartSchema = z
  .object({
    pairingId: z.string(),
    code: z.string(),
    expiresAt: z.string(),
    qr: pairingQrSchema,
  })
  .passthrough();

export const pairedDeviceSchema = z
  .object({
    id: z.string(),
    label: z.string(),
    createdAt: z.string(),
    expiresAt: z.string(),
    lastSeenAt: z.string(),
    revoked: z.boolean(),
    pushEnabled: z.boolean(),
  })
  .passthrough();

export const pairingClaimSchema = z.object({ device: pairedDeviceSchema }).passthrough();

export const devicesListSchema = z
  .object({
    devices: z.array(pairedDeviceSchema),
    currentDeviceId: z.string().nullable().optional(),
  })
  .passthrough();

export const devicesRevokeSchema = z.object({ ok: z.literal(true) }).passthrough();
