"use client";

import { DragEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  Loader2,
  Pencil,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";

type DocumentCategory = "annual" | "quarterly";

type FinancialDocument = {
  key: string;
  name: string;
  size: number;
  uploadedAt: string;
};

const MAX_FILE_SIZE = 4 * 1024 * 1024; // must match the API route's limit

function formatSize(bytes: number): string {
  if (!bytes) return "";
  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toFixed(1)} ${units[unitIndex]}`;
}

/** "FY_2081-82 annual-report.pdf" → "FY 2081-82 annual report" */
function titleFromFileName(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/(?<=[a-zA-Z])-(?=[a-zA-Z])/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150);
}

function validateFile(file: File): string | null {
  const isPdf =
    file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (!isPdf) return "Only PDF files can be uploaded.";
  if (file.size > MAX_FILE_SIZE) {
    return `This file is ${formatSize(file.size)}. The maximum is 4 MB — please compress the PDF and try again.`;
  }
  return null;
}

/** fetch() can't report upload progress, so uploads use XHR. */
function uploadWithProgress(
  formData: FormData,
  onProgress: (percent: number) => void,
  method: "POST" | "PATCH" = "POST"
): Promise<{ key?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, "/api/documents");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      let data: { error?: string; key?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // non-JSON response (e.g. platform error page)
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.error || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Network error — check your connection."));
    xhr.send(formData);
  });
}

export default function FinancialDocuments({
  category,
  initialDocuments = [],
  initialError,
  isAdmin = false,
}: {
  category: DocumentCategory;
  initialDocuments?: FinancialDocument[];
  initialError?: string | null;
  isAdmin?: boolean;
}) {
  const [documents, setDocuments] = useState<FinancialDocument[]>(
    initialDocuments
  );
  const [listError, setListError] = useState<string | null>(
    initialError ?? null
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [highlightKey, setHighlightKey] = useState<string | null>(null);

  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const [editing, setEditing] = useState<FinancialDocument | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState(0);
  const [editError, setEditError] = useState<string | null>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !saving) setEditing(null);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editing, saving]);

  function openEdit(doc: FinancialDocument) {
    setEditing(doc);
    setEditTitle(doc.name);
    setEditFile(null);
    setEditError(null);
    setSaveProgress(0);
    setConfirmDeleteKey(null);
  }

  function selectEditFile(selected: File | null | undefined) {
    setEditError(null);
    if (!selected) return;
    const error = validateFile(selected);
    if (error) {
      setEditError(error);
      return;
    }
    setEditFile(selected);
  }

  async function handleSaveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editing || !editTitle.trim()) return;

    setSaving(true);
    setEditError(null);
    setSaveProgress(0);

    const formData = new FormData();
    formData.append("key", editing.key);
    formData.append("title", editTitle.trim());
    if (editFile) formData.append("file", editFile);

    try {
      const { key } = await uploadWithProgress(formData, setSaveProgress, "PATCH");
      const savedTitle = editTitle.trim();
      setEditing(null);
      await refreshDocuments();
      setHighlightKey(key ?? null);
      setUploadError(null);
      setNotice(`“${savedTitle}” was updated.`);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  async function refreshDocuments() {
    try {
      const res = await fetch(`/api/documents?category=${category}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load documents");
      setDocuments(data.documents);
      setListError(null);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Failed to load documents"
      );
    }
  }

  function selectFile(selected: File | null | undefined) {
    setNotice(null);
    setUploadError(null);
    if (!selected) return;

    const error = validateFile(selected);
    if (error) {
      setUploadError(error);
      return;
    }
    setFile(selected);
    setTitle(titleFromFileName(selected.name));
  }

  function clearSelection() {
    setFile(null);
    setTitle("");
    setUploadError(null);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleDrag(event: DragEvent<HTMLDivElement>, active: boolean) {
    event.preventDefault();
    event.stopPropagation();
    if (!uploading) setDragActive(active);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    handleDrag(event, false);
    if (uploading) return;
    selectFile(event.dataTransfer.files?.[0]);
  }

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    if (!file || !title.trim()) return;

    setUploading(true);
    setUploadError(null);
    setNotice(null);
    setProgress(0);

    const formData = new FormData();
    formData.append("category", category);
    formData.append("title", title.trim());
    formData.append("file", file);

    try {
      const { key } = await uploadWithProgress(formData, setProgress);
      const uploadedTitle = title.trim();
      clearSelection();
      await refreshDocuments();
      setHighlightKey(key ?? null);
      setNotice(`“${uploadedTitle}” is now published.`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(doc: FinancialDocument) {
    setDeletingKey(doc.key);
    setNotice(null);
    setUploadError(null);
    try {
      const res = await fetch(
        `/api/documents?key=${encodeURIComponent(doc.key)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Delete failed");
      setDocuments((prev) => prev.filter((d) => d.key !== doc.key));
      setNotice(`“${doc.name}” was removed.`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingKey(null);
      setConfirmDeleteKey(null);
    }
  }

  return (
    <div className="space-y-6">
      {isAdmin && (
        <section className="rounded-2xl border border-cyan-100 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-100 bg-linear-to-r from-sky-900 to-sky-800">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-white font-mono">
              <FileUp className="w-4 h-4 text-cyan-400" strokeWidth={2} />
              Publish a new document
            </div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-300/80 font-mono">
              Admin only
            </span>
          </div>

          <form onSubmit={handleUpload} className="p-5 sm:p-6 space-y-5">
            {/* Step 1 — choose the file */}
            {!file ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragEnter={(event) => handleDrag(event, true)}
                onDragOver={(event) => handleDrag(event, true)}
                onDragLeave={(event) => handleDrag(event, false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-cyan-500/40 ${
                  dragActive
                    ? "border-cyan-500 bg-cyan-50"
                    : "border-slate-200 bg-slate-50 hover:border-cyan-400 hover:bg-cyan-50/50"
                }`}
              >
                <div className="w-12 h-12 rounded-full bg-white shadow-sm flex items-center justify-center text-cyan-600">
                  <Upload className="w-5 h-5" strokeWidth={2} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-700">
                    {dragActive ? "Drop the PDF here" : "Drag & drop a PDF here"}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    or <span className="text-cyan-600 font-semibold">browse your computer</span> · PDF only, up to 4 MB
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="w-10 h-10 rounded-lg bg-red-50 text-red-500 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" strokeWidth={1.5} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-800 truncate">
                    {file.name}
                  </p>
                  <p className="text-xs text-slate-400">{formatSize(file.size)}</p>
                </div>
                {!uploading && (
                  <button
                    type="button"
                    onClick={clearSelection}
                    aria-label="Remove selected file"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(event) => selectFile(event.target.files?.[0])}
            />

            {/* Step 2 — confirm the title and publish */}
            {file && (
              <>
                <div>
                  <label
                    htmlFor={`doc-title-${category}`}
                    className="block text-xs font-semibold text-slate-500 mb-1.5"
                  >
                    Title shown on the website
                  </label>
                  <input
                    id={`doc-title-${category}`}
                    type="text"
                    required
                    maxLength={150}
                    disabled={uploading}
                    placeholder={
                      category === "annual"
                        ? "e.g. Annual Report FY 2081/82"
                        : "e.g. Q1 Report FY 2082/83"
                    }
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    className="w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40 disabled:bg-slate-50"
                  />
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Filled in from the file name — edit it if needed.
                  </p>
                </div>

                {uploading && (
                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-500 mb-1.5">
                      <span>{progress < 100 ? "Uploading..." : "Saving..."}</span>
                      <span>{progress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-cyan-500 transition-[width] duration-200"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
                  <button
                    type="button"
                    onClick={clearSelection}
                    disabled={uploading}
                    className="px-5 py-2.5 rounded-lg border border-slate-200 text-slate-600 text-xs font-bold uppercase tracking-widest hover:bg-slate-50 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploading || !title.trim()}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-cyan-600 text-white text-xs font-bold uppercase tracking-widest hover:bg-cyan-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {uploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" strokeWidth={2} />
                    )}
                    {uploading ? "Publishing..." : "Publish document"}
                  </button>
                </div>
              </>
            )}

            {uploadError && (
              <p className="flex items-start gap-2 text-xs text-red-500">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" /> {uploadError}
              </p>
            )}
            {notice && (
              <p className="flex items-start gap-2 text-xs text-emerald-600">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" /> {notice}
              </p>
            )}
          </form>
        </section>
      )}

      <div className="border border-slate-200/70 rounded-2xl bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Published documents</h2>
          <span className="text-[11px] font-bold text-slate-500 bg-slate-100 rounded-full px-2.5 py-1">
            {documents.length} {documents.length === 1 ? "document" : "documents"}
          </span>
        </div>
        {documents.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 font-mono uppercase tracking-widest">
            {listError ?? "No documents available yet"}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {documents.map((doc) => (
              <li
                key={doc.key}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 transition-colors ${
                  doc.key === highlightKey
                    ? "bg-cyan-50/70"
                    : "hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-sky-900 flex items-center justify-center text-cyan-400 shrink-0">
                    <FileText className="w-5 h-5" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {doc.name}
                      {doc.key === highlightKey && (
                        <span className="ml-2 align-middle text-[10px] font-bold uppercase tracking-widest text-cyan-700 bg-cyan-100 rounded px-1.5 py-0.5">
                          New
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-400">
                      {doc.uploadedAt
                        ? new Date(doc.uploadedAt).toLocaleDateString()
                        : ""}
                      {doc.size ? ` · ${formatSize(doc.size)}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                  {isAdmin &&
                    (confirmDeleteKey === doc.key ? (
                      <>
                        <span className="text-xs text-slate-500 mr-1">
                          Delete?
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDelete(doc)}
                          disabled={deletingKey === doc.key}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors disabled:opacity-50"
                        >
                          {deletingKey === doc.key ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                          )}
                          Yes, delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          disabled={deletingKey === doc.key}
                          className="px-3 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition-colors"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                      <button
                        type="button"
                        onClick={() => openEdit(doc)}
                        aria-label={`Edit ${doc.name}`}
                        title="Edit"
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-cyan-700 hover:bg-cyan-50 transition-colors"
                      >
                        <Pencil className="w-4 h-4" strokeWidth={2} />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => setConfirmDeleteKey(doc.key)}
                        aria-label={`Delete ${doc.name}`}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={2} />
                      </button>
                      </>
                    ))}
                  <a
                    href={`/api/documents/download?key=${encodeURIComponent(
                      doc.key
                    )}`}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-900 text-white text-xs font-bold hover:bg-cyan-600 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={2} />
                    Download
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {isAdmin && editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
          onClick={() => !saving && setEditing(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 sm:p-8 relative"
          >
            <button
              type="button"
              onClick={() => setEditing(null)}
              disabled={saving}
              aria-label="Close"
              className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>

            <div
              id="edit-dialog-title"
              className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-500 font-mono mb-6"
            >
              <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
              Edit document
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-5">
              <div>
                <label
                  htmlFor="edit-doc-title"
                  className="block text-xs font-semibold text-slate-500 mb-1.5"
                >
                  Title shown on the website
                </label>
                <input
                  id="edit-doc-title"
                  type="text"
                  required
                  maxLength={150}
                  disabled={saving}
                  value={editTitle}
                  onChange={(event) => setEditTitle(event.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40 disabled:bg-slate-50"
                />
              </div>

              <div>
                <p className="block text-xs font-semibold text-slate-500 mb-1.5">
                  PDF file
                </p>
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="w-9 h-9 rounded-lg bg-red-50 text-red-500 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {editFile ? editFile.name : `${editing.name}.pdf`}
                    </p>
                    <p className="text-xs text-slate-400">
                      {editFile
                        ? `New file · ${formatSize(editFile.size)}`
                        : `Current file · ${formatSize(editing.size)}`}
                    </p>
                  </div>
                  {editFile ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditFile(null);
                        if (editFileInputRef.current) editFileInputRef.current.value = "";
                      }}
                      disabled={saving}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 disabled:opacity-50"
                    >
                      Undo
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => editFileInputRef.current?.click()}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-700 hover:text-cyan-800 px-2 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />
                      Replace
                    </button>
                  )}
                </div>
                <input
                  ref={editFileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(event) => selectEditFile(event.target.files?.[0])}
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Leave the file as it is to only change the title.
                </p>
              </div>

              {saving && editFile && (
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-500 mb-1.5">
                    <span>{saveProgress < 100 ? "Uploading..." : "Saving..."}</span>
                    <span>{saveProgress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-cyan-500 transition-[width] duration-200"
                      style={{ width: `${saveProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  disabled={saving}
                  className="px-5 py-2.5 rounded-lg border border-slate-200 text-slate-600 text-xs font-bold uppercase tracking-widest hover:bg-slate-50 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    saving ||
                    !editTitle.trim() ||
                    (!editFile && editTitle.trim() === editing.name)
                  }
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-cyan-600 text-white text-xs font-bold uppercase tracking-widest hover:bg-cyan-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" strokeWidth={2} />
                  )}
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>

              {editError && (
                <p className="flex items-start gap-2 text-xs text-red-500">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" /> {editError}
                </p>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
