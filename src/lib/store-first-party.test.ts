import { afterEach, describe, expect, it, vi } from "vitest";

import {
  FIRST_PARTY_ENTITY,
  FIRST_PARTY_SELLER_NAME,
  getMeshPaymentInstructions,
  MESH_ORDER_STATUS_LABEL,
} from "./store-first-party";

const ENV_KEYS = [
  "MESH_STORE_PAYID",
  "MESH_STORE_BANK_BSB",
  "MESH_STORE_BANK_ACCOUNT",
  "MESH_STORE_BANK_NAME",
] as const;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getMeshPaymentInstructions", () => {
  it("returns env-configured payment details with the order reference", () => {
    vi.stubEnv("MESH_STORE_PAYID", "pay@antidosis.com");
    vi.stubEnv("MESH_STORE_BANK_BSB", "062-000");
    vi.stubEnv("MESH_STORE_BANK_ACCOUNT", "12345678");
    vi.stubEnv("MESH_STORE_BANK_NAME", "Antidosis");
    const instructions = getMeshPaymentInstructions("ORD-123");
    expect(instructions).toEqual({
      payId: "pay@antidosis.com",
      bsb: "062-000",
      accountNumber: "12345678",
      accountName: "Antidosis",
      reference: "ORD-123",
      sentManually: false,
    });
  });

  it("flags manual handling when no account details are configured", () => {
    for (const key of ENV_KEYS) vi.stubEnv(key, "");
    const instructions = getMeshPaymentInstructions("ORD-9");
    expect(instructions.sentManually).toBe(true);
    expect(instructions.payId).toBeNull();
    expect(instructions.reference).toBe("ORD-9");
  });

  it("treats PayID alone as configured (bank details optional)", () => {
    for (const key of ENV_KEYS) vi.stubEnv(key, "");
    vi.stubEnv("MESH_STORE_PAYID", "pay@antidosis.com");
    expect(getMeshPaymentInstructions("ORD-1").sentManually).toBe(false);
  });

  it("requires both BSB and account number for bank transfer to count", () => {
    for (const key of ENV_KEYS) vi.stubEnv(key, "");
    vi.stubEnv("MESH_STORE_BANK_BSB", "062-000");
    expect(getMeshPaymentInstructions("ORD-1").sentManually).toBe(true);
  });
});

describe("first-party constants", () => {
  it("names the seller and the legal entity", () => {
    expect(FIRST_PARTY_SELLER_NAME).toBe("Antidosis");
    expect(FIRST_PARTY_ENTITY).toContain("ABN");
  });

  it("labels every order status the store flow can produce", () => {
    for (const status of ["placed", "paid", "preparing", "shipped", "delivered", "cancelled"]) {
      expect(MESH_ORDER_STATUS_LABEL[status]).toBeTruthy();
    }
  });
});
