import { describe, expect, it } from "vitest";
import { decryptMemberNumber, encryptMemberNumber, hashMemberNumber } from "./crypto";

describe("member data protection", () => {
  const key = Buffer.alloc(32, 7);
  const salt = "a-unique-member-hash-salt-with-32-characters";

  it("encrypts member numbers with randomized authenticated encryption", () => {
    const first = encryptMemberNumber(" member-us-0042 ", key);
    const second = encryptMemberNumber("MEMBER-US-0042", key);

    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(decryptMemberNumber(first, key)).toBe("MEMBER-US-0042");
  });

  it("creates a deterministic salted onchain hash", () => {
    expect(hashMemberNumber("member-us-0042", salt)).toBe(
      hashMemberNumber(" MEMBER-US-0042 ", salt),
    );
    expect(hashMemberNumber("member-us-0043", salt)).not.toBe(
      hashMemberNumber("member-us-0042", salt),
    );
  });

  it("rejects ciphertext whose authentication tag was changed", () => {
    const encrypted = encryptMemberNumber("MEMBER-US-0042", key);
    expect(() =>
      decryptMemberNumber({ ...encrypted, authTag: Buffer.alloc(16).toString("base64") }, key),
    ).toThrow();
  });
});
