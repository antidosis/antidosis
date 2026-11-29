import { describe, expect, it } from "vitest";

import { qrCodeDataUrl, QR_MODULE_DARK, QR_PLATE_LIGHT } from "./qr";

describe("qrCodeDataUrl", () => {
  it("renders a square PNG data URL", async () => {
    const url = await qrCodeDataUrl("https://antidosis.com/pros/admin");
    expect(url.startsWith("data:image/png;base64,")).toBe(true);

    // Decode the PNG header to confirm exact square dimensions — the plate
    // must never render with a padding slab on one edge.
    const bytes = Buffer.from(url.slice("data:image/png;base64,".length), "base64");
    expect(bytes.readUInt32BE(16)).toBe(bytes.readUInt32BE(20)); // width === height
  });

  it("is deterministic for the same payload", async () => {
    const a = await qrCodeDataUrl("https://antidosis.com");
    const b = await qrCodeDataUrl("https://antidosis.com");
    expect(a).toBe(b);
  });

  it("differs for different payloads", async () => {
    const a = await qrCodeDataUrl("https://antidosis.com/a");
    const b = await qrCodeDataUrl("https://antidosis.com/b");
    expect(a).not.toBe(b);
  });

  it("uses the plate colours by default", () => {
    expect(QR_PLATE_LIGHT).toMatch(/^#[0-9a-f]{6}$/i);
    expect(QR_MODULE_DARK).toMatch(/^#[0-9a-f]{6}$/i);
    expect(QR_PLATE_LIGHT).not.toBe(QR_MODULE_DARK);
  });
});
