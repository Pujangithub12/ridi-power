import {
  deleteFile,
  downloadFile,
  getFileInfo,
  listFilesWithPrefix,
  isNotFoundError,
  newFileId,
  renameFile,
  uploadFile,
} from "./appwrite";

export type DocumentCategory = "annual" | "quarterly";

export type FinancialDocument = {
  key: string;
  name: string;
  size: number;
  uploadedAt: string;
};

/**
 * Each document is one Appwrite file with ID `{category}-{unique}` and name
 * `{title}.pdf`, so a single listing gives everything the page needs.
 */
function prefixFor(category: DocumentCategory): string {
  return `${category}-`;
}

const KEY_PATTERN = /^(annual|quarterly)-[A-Za-z0-9]+$/;

export function keyBelongsToKnownCategory(key: string): boolean {
  return KEY_PATTERN.test(key);
}

function titleFromFileName(name: string): string {
  return name.replace(/\.pdf$/i, "") || name;
}

export async function listFinancialDocuments(
  category: DocumentCategory
): Promise<FinancialDocument[]> {
  const files = await listFilesWithPrefix(prefixFor(category));
  return files.map((file) => ({
    key: file.$id,
    name: titleFromFileName(file.name),
    size: file.sizeOriginal,
    uploadedAt: file.$createdAt,
  }));
}

export async function uploadFinancialDocument(
  category: DocumentCategory,
  title: string,
  body: Buffer
): Promise<string> {
  const fileId = newFileId(prefixFor(category));
  await uploadFile(fileId, `${title}.pdf`, body);
  return fileId;
}

export async function getFinancialDocument(
  key: string
): Promise<{ fileName: string; data: ArrayBuffer }> {
  const [info, data] = await Promise.all([
    getFileInfo(key),
    downloadFile(key),
  ]);
  return { fileName: info.name, data };
}

export async function deleteFinancialDocument(key: string): Promise<void> {
  await deleteFile(key);
}

function categoryOfKey(key: string): DocumentCategory {
  return key.startsWith("quarterly-") ? "quarterly" : "annual";
}

/**
 * Renames a document and/or swaps its PDF. Appwrite can't replace a file's
 * contents in place, so a new PDF is uploaded under a new key first and the
 * old file is deleted only after that succeeds. Returns the (possibly new) key.
 */
export async function updateFinancialDocument(
  key: string,
  title: string,
  newBody?: Buffer | null
): Promise<string> {
  if (!newBody) {
    await renameFile(key, `${title}.pdf`);
    return key;
  }

  const newKey = await uploadFinancialDocument(categoryOfKey(key), title, newBody);
  await deleteFile(key).catch((error) => {
    if (!isNotFoundError(error)) throw error;
  });
  return newKey;
}
