import { stringToHex } from "viem";
import { describe, expect, it } from "vitest";
import { decodeDocumentType } from "./indexer";

describe("indexer projections", () => {
  it("decodes bytes32 document types and preserves malformed values", () => {
    expect(decodeDocumentType(stringToHex("inspection", { size: 32 }))).toBe("inspection");
    expect(decodeDocumentType("not-hex")).toBe("not-hex");
  });
});
