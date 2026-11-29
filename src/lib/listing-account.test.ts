import { describe, expect, it, vi, beforeEach } from "vitest";

import { syncListingAccountType } from "./listing-account";

const mockCount = vi.fn();
const mockFindUnique = vi.fn();
const mockUpdate = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    directorySpecialty: { count: (...args: unknown[]) => mockCount(...args) },
    profile: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      update: (...args: unknown[]) => mockUpdate(...args),
    },
  },
}));

describe("syncListingAccountType", () => {
  beforeEach(() => vi.clearAllMocks());

  it("promotes an individual with specialties + ABN to business", async () => {
    mockCount.mockResolvedValue(2);
    mockFindUnique.mockResolvedValue({ accountType: "individual", abn: "12345678901" });
    await syncListingAccountType("p1");
    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: { accountType: "business" },
    });
  });

  it("reverts to individual when the last specialty is released", async () => {
    mockCount.mockResolvedValue(0);
    mockFindUnique.mockResolvedValue({ accountType: "business", abn: "12345678901" });
    await syncListingAccountType("p1");
    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: { accountType: "individual" },
    });
  });

  it("keeps the current type when specialties exist but no ABN is on file", async () => {
    mockCount.mockResolvedValue(1);
    mockFindUnique.mockResolvedValue({ accountType: "individual", abn: null });
    await syncListingAccountType("p1");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("does not write when the type is already correct", async () => {
    mockCount.mockResolvedValue(3);
    mockFindUnique.mockResolvedValue({ accountType: "business", abn: "12345678901" });
    await syncListingAccountType("p1");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("no-ops for a missing profile", async () => {
    mockCount.mockResolvedValue(1);
    mockFindUnique.mockResolvedValue(null);
    await syncListingAccountType("ghost");
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
