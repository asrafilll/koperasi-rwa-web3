import { createHash, randomUUID } from "node:crypto";
import { createStorage } from "@repo/storage";
import { getStorageConfig } from "@repo/config";
import { prisma } from "../../utils/prisma";

export const maximumDocumentBytes = 10 * 1024 * 1024;

const supportedTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

export class InvalidDocumentError extends Error {}

export async function uploadAssetDocument(input: {
  assetDbId: string;
  documentType: string;
  file: File;
  uploaderUserId: string;
}) {
  if (!supportedTypes.has(input.file.type)) {
    throw new InvalidDocumentError("unsupported_file_type");
  }
  if (input.file.size < 1 || input.file.size > maximumDocumentBytes) {
    throw new InvalidDocumentError("invalid_file_size");
  }

  const bytes = new Uint8Array(await input.file.arrayBuffer());
  if (!matchesMagicBytes(bytes, input.file.type)) {
    throw new InvalidDocumentError("file_signature_mismatch");
  }

  const contentHash = `0x${createHash("sha256").update(bytes).digest("hex")}`;
  const extension = extensionFor(input.file.type);
  const storageKey = `assets/${input.assetDbId}/${randomUUID()}.${extension}`;
  const storage = createStorage(getStorageConfig());

  await storage.putObject({
    body: bytes,
    contentType: input.file.type,
    key: storageKey,
    metadata: { contentHash: contentHash.slice(2), documentType: input.documentType },
  });

  try {
    return await prisma.assetDocument.create({
      data: {
        assetDbId: input.assetDbId,
        contentHash,
        contentType: input.file.type,
        documentType: input.documentType,
        originalName: input.file.name.slice(0, 255),
        sizeBytes: bytes.byteLength,
        storageKey,
        uploaderUserId: input.uploaderUserId,
      },
    });
  } catch (error) {
    await storage.deleteObject(storageKey).catch(() => undefined);
    throw error;
  }
}

export function matchesMagicBytes(bytes: Uint8Array, type: string) {
  if (type === "application/pdf") return startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]);
  if (type === "image/jpeg") return startsWith(bytes, [0xff, 0xd8, 0xff]);
  if (type === "image/png")
    return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (type === "image/webp")
    return (
      startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
      new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP"
    );
  return false;
}

function startsWith(bytes: Uint8Array, signature: number[]) {
  return signature.every((value, index) => bytes[index] === value);
}

function extensionFor(type: string) {
  return (
    { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[
      type
    ] ?? "bin"
  );
}
