import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { keccak256, stringToHex } from "viem";

const cipherName = "aes-256-gcm";
const ivLength = 12;

export type EncryptedMemberNumber = {
  ciphertext: string;
  iv: string;
  authTag: string;
};

export function normalizeMemberNumber(memberNumber: string) {
  return memberNumber.trim().toUpperCase();
}

export function hashMemberNumber(memberNumber: string, salt: string) {
  const normalized = normalizeMemberNumber(memberNumber);
  return keccak256(stringToHex(`${salt}\0${normalized}`));
}

export function encryptMemberNumber(memberNumber: string, key: Uint8Array): EncryptedMemberNumber {
  assertEncryptionKey(key);
  const iv = randomBytes(ivLength);
  const cipher = createCipheriv(cipherName, key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(normalizeMemberNumber(memberNumber), "utf8"),
    cipher.final(),
  ]);

  return {
    authTag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
  };
}

export function decryptMemberNumber(input: EncryptedMemberNumber, key: Uint8Array) {
  assertEncryptionKey(key);
  const decipher = createDecipheriv(cipherName, key, Buffer.from(input.iv, "base64"));
  decipher.setAuthTag(Buffer.from(input.authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(input.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

function assertEncryptionKey(key: Uint8Array) {
  if (key.byteLength !== 32) {
    throw new Error("Member encryption requires a 32-byte key.");
  }
}
