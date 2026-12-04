import "server-only";
import {
  AppwriteException,
  Client,
  ID,
  Query,
  Storage,
  type Models,
} from "node-appwrite";
import { InputFile } from "node-appwrite/file";

let storage: Storage | null = null;

function getStorage(): Storage {
  if (storage) return storage;

  const endpoint = process.env.APPWRITE_ENDPOINT;
  const projectId = process.env.APPWRITE_PROJECT_ID;
  const apiKey = process.env.APPWRITE_API_KEY;

  if (!endpoint || !projectId || !apiKey) {
    throw new Error(
      "Missing Appwrite credentials. Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, and APPWRITE_API_KEY."
    );
  }

  const client = new Client()
    .setEndpoint(endpoint)
    .setProject(projectId)
    .setKey(apiKey);
  storage = new Storage(client);
  return storage;
}

function getBucketId(): string {
  const bucketId = process.env.APPWRITE_BUCKET_ID;
  if (!bucketId) {
    throw new Error("Missing APPWRITE_BUCKET_ID environment variable.");
  }
  return bucketId;
}

export function isAppwriteConfigured(): boolean {
  return Boolean(
    process.env.APPWRITE_ENDPOINT &&
      process.env.APPWRITE_PROJECT_ID &&
      process.env.APPWRITE_API_KEY &&
      process.env.APPWRITE_BUCKET_ID
  );
}

export function isNotFoundError(error: unknown): boolean {
  return error instanceof AppwriteException && error.code === 404;
}

/**
 * File IDs are `{prefix}{ID.unique()}` (Appwrite caps IDs at 36 chars, so
 * prefixes must stay under ~16 chars). The prefix is how we tell file kinds
 * apart, since everything lives in one bucket.
 */
export function newFileId(prefix: string): string {
  return `${prefix}${ID.unique()}`;
}

/** Lists every file whose ID starts with `prefix`, newest first. */
export async function listFilesWithPrefix(
  prefix: string
): Promise<Models.File[]> {
  const bucketId = getBucketId();
  const files: Models.File[] = [];
  let cursor: string | undefined;

  // Page through the whole bucket. ID-prefix filtering happens here rather than
  // in the query because Appwrite only allows filtering files on a few fields.
  for (;;) {
    const queries = [Query.limit(100)];
    if (cursor) queries.push(Query.cursorAfter(cursor));

    const page = await getStorage().listFiles({
      bucketId,
      queries,
      total: false,
    });
    files.push(...page.files);
    if (page.files.length < 100) break;
    cursor = page.files[page.files.length - 1].$id;
  }

  return files
    .filter((file) => file.$id.startsWith(prefix))
    .sort((a, b) => b.$createdAt.localeCompare(a.$createdAt));
}

export async function uploadFile(
  fileId: string,
  fileName: string,
  body: Buffer
): Promise<Models.File> {
  return getStorage().createFile({
    bucketId: getBucketId(),
    fileId,
    file: InputFile.fromBuffer(body, fileName),
  });
}

export async function getFileInfo(fileId: string): Promise<Models.File> {
  return getStorage().getFile({ bucketId: getBucketId(), fileId });
}

export async function downloadFile(fileId: string): Promise<ArrayBuffer> {
  // Typed as ArrayBuffer, but the SDK parses any response served as
  // application/json — so our .json files come back as plain objects/arrays.
  const result: unknown = await getStorage().getFileDownload({
    bucketId: getBucketId(),
    fileId,
  });

  if (result instanceof ArrayBuffer) return result;
  if (ArrayBuffer.isView(result)) {
    return new Uint8Array(result.buffer, result.byteOffset, result.byteLength)
      .slice().buffer;
  }
  // Re-serialise the already-parsed JSON so callers always get bytes.
  return new TextEncoder().encode(JSON.stringify(result)).buffer;
}

export async function renameFile(fileId: string, name: string): Promise<void> {
  await getStorage().updateFile({ bucketId: getBucketId(), fileId, name });
}

export async function deleteFile(fileId: string): Promise<void> {
  await getStorage().deleteFile({ bucketId: getBucketId(), fileId });
}

/**
 * Sends a stored file to the browser as a download. Files are streamed through
 * our server (using the API key) so the bucket itself can stay private.
 */
export function fileDownloadResponse(
  data: ArrayBuffer,
  fileName: string,
  contentType = "application/pdf"
): Response {
  const asciiName = fileName.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "");
  return new Response(data, {
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(data.byteLength),
      // filename* carries the real (possibly Nepali) title; filename is the fallback.
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(
        fileName
      )}`,
      "Cache-Control": "private, max-age=0, no-store",
    },
  });
}
