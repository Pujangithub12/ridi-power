import { randomUUID } from "crypto";
import {
  deleteFile,
  downloadFile,
  listFilesWithPrefix,
  newFileId,
  uploadFile,
} from "./appwrite";

/**
 * News items live in a JSON index file. Appwrite files can't be overwritten,
 * so every save uploads a new `news-index-…` file and then removes the older
 * ones; readers always take the newest. Uploading before deleting means a
 * failed save never loses existing news.
 */
const INDEX_PREFIX = "news-index-";
const DOCUMENT_PREFIX = "news-doc-";

export type NewsItem = {
  id: string;
  title: string;
  description: string;
  documentKey: string | null;
  createdAt: string;
};

async function readIndex(): Promise<{ items: NewsItem[]; fileIds: string[] }> {
  const indexFiles = await listFilesWithPrefix(INDEX_PREFIX);
  const fileIds = indexFiles.map((file) => file.$id);
  if (indexFiles.length === 0) return { items: [], fileIds };

  const data = await downloadFile(indexFiles[0].$id);
  const parsed = JSON.parse(Buffer.from(data).toString("utf8"));
  return { items: Array.isArray(parsed) ? parsed : [], fileIds };
}

async function writeIndex(items: NewsItem[], oldFileIds: string[]): Promise<void> {
  await uploadFile(
    newFileId(INDEX_PREFIX),
    "news-index.json",
    Buffer.from(JSON.stringify(items, null, 2))
  );

  await Promise.all(
    oldFileIds.map((fileId) =>
      deleteFile(fileId).catch((error) =>
        console.error(`Failed to delete old news index ${fileId}`, error)
      )
    )
  );
}

export async function listNewsItems(): Promise<NewsItem[]> {
  const { items } = await readIndex();
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function addNewsItem(params: {
  title: string;
  description: string;
  file?: { buffer: Buffer } | null;
}): Promise<NewsItem> {
  const id = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  let documentKey: string | null = null;

  if (params.file) {
    documentKey = newFileId(DOCUMENT_PREFIX);
    await uploadFile(documentKey, `${params.title}.pdf`, params.file.buffer);
  }

  const item: NewsItem = {
    id,
    title: params.title,
    description: params.description,
    documentKey,
    createdAt: new Date().toISOString(),
  };

  const { items, fileIds } = await readIndex();
  items.push(item);
  await writeIndex(items, fileIds);

  return item;
}

async function deleteDocumentQuietly(documentKey: string) {
  await deleteFile(documentKey).catch((error) =>
    console.error(`Failed to delete news document ${documentKey}`, error)
  );
}

/**
 * Edits a news item. `file` replaces the attachment; `removeFile` drops it.
 * Returns null if the item doesn't exist. Old attachments are deleted only
 * after the updated index is saved, so a failure never leaves a dead link.
 */
export async function updateNewsItem(
  id: string,
  params: {
    title: string;
    description: string;
    file?: { buffer: Buffer } | null;
    removeFile?: boolean;
  }
): Promise<NewsItem | null> {
  const { items, fileIds } = await readIndex();
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) return null;

  const existing = items[index];
  let documentKey = existing.documentKey;
  let staleDocument: string | null = null;

  if (params.file) {
    documentKey = newFileId(DOCUMENT_PREFIX);
    await uploadFile(documentKey, `${params.title}.pdf`, params.file.buffer);
    staleDocument = existing.documentKey;
  } else if (params.removeFile) {
    documentKey = null;
    staleDocument = existing.documentKey;
  }

  const updated: NewsItem = {
    ...existing,
    title: params.title,
    description: params.description,
    documentKey,
  };
  items[index] = updated;
  await writeIndex(items, fileIds);

  if (staleDocument) await deleteDocumentQuietly(staleDocument);
  return updated;
}

/** Removes a news item and its attachment. Returns false if it didn't exist. */
export async function deleteNewsItem(id: string): Promise<boolean> {
  const { items, fileIds } = await readIndex();
  const item = items.find((entry) => entry.id === id);
  if (!item) return false;

  await writeIndex(
    items.filter((entry) => entry.id !== id),
    fileIds
  );
  if (item.documentKey) await deleteDocumentQuietly(item.documentKey);
  return true;
}

export function isKnownNewsDocumentKey(key: string): boolean {
  return /^news-doc-[A-Za-z0-9]+$/.test(key);
}

export async function getNewsDocument(documentKey: string): Promise<ArrayBuffer> {
  return downloadFile(documentKey);
}
