import { describe, expect, it } from "vitest";
import { matchesMagicBytes } from "./documents";

describe("document signature validation", () => {
  it("accepts matching PDF and PNG signatures", () => {
    expect(
      matchesMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), "application/pdf"),
    ).toBe(true);
    expect(
      matchesMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), "image/png"),
    ).toBe(true);
  });

  it("rejects a declared type that does not match the bytes", () => {
    expect(matchesMagicBytes(new TextEncoder().encode("not a pdf"), "application/pdf")).toBe(false);
  });
});
