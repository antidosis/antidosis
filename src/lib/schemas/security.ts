import { z } from "zod";

// Pragmatic IP literal check: IPv4 dotted quads (octets validated) or IPv6
// hex/colon forms. Hostnames are deliberately rejected — blocks are per-IP.
const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/;
const IPV6 = /^[0-9a-fA-F:]{3,45}$/;

function isIpLiteral(value: string): boolean {
  if (IPV4.test(value)) {
    return value.split(".").every((octet) => Number(octet) <= 255);
  }
  return IPV6.test(value) && value.includes(":");
}

export const createIpBlockSchema = z.object({
  ip: z
    .string()
    .trim()
    .max(45)
    .refine(isIpLiteral, { message: "Enter a valid IPv4 or IPv6 address" }),
  reason: z.string().max(500).optional(),
  accountId: z.string().max(64).optional(),
  // Days until the block expires; null/omitted = lifetime.
  expiresInDays: z.number().int().min(1).max(3650).nullish(),
});

export type CreateIpBlockInput = z.infer<typeof createIpBlockSchema>;
