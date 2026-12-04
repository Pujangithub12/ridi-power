"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Lock,
  Megaphone,
  Pencil,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";

type NewsItem = {
  id: string;
  title: string;
  description: string;
  documentKey: string | null;
  createdAt: string;
};

const MAX_FILE_SIZE = 4 * 1024 * 1024; // must match the API route's limit

export default function NewsAndNotice({
  initialItems = [],
  initialError,
  isAdmin = false,
}: {
  initialItems?: NewsItem[];
  initialError?: string | null;
  isAdmin?: boolean;
}) {
  const [items, setItems] = useState<NewsItem[]>(initialItems);
  const [listError, setListError] = useState<string | null>(
    initialError ?? null
  );
  const [refreshing, setRefreshing] = useState(false);

  const [showForm, setShowForm] = useState(false);
  // null = publishing a new item; otherwise the item being edited.
  const [editingItem, setEditingItem] = useState<NewsItem | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [removeFile, setRemoveFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!showForm) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) setShowForm(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showForm, submitting]);

  function openForm(item: NewsItem | null) {
    setEditingItem(item);
    setTitle(item?.title ?? "");
    setDescription(item?.description ?? "");
    setFile(null);
    setRemoveFile(false);
    setFormError(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  function selectFile(selected: File | null | undefined) {
    setFormError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.type !== "application/pdf" && !/\.pdf$/i.test(selected.name)) {
      setFormError("Only PDF files can be attached.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (selected.size > MAX_FILE_SIZE) {
      setFormError("That PDF is larger than 4 MB. Please compress it and try again.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setFile(selected);
    setRemoveFile(false);
  }

  async function refreshItems() {
    setRefreshing(true);
    setListError(null);
    try {
      const res = await fetch("/api/news");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load news");
      setItems(data.items);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Failed to load news");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    setSubmitting(true);
    setFormError(null);

    const formData = new FormData();
    if (editingItem) formData.append("id", editingItem.id);
    formData.append("title", title);
    formData.append("description", description);
    if (file) formData.append("file", file);
    if (editingItem && removeFile) formData.append("removeFile", "true");

    try {
      const res = await fetch("/api/news", {
        method: editingItem ? "PATCH" : "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || (editingItem ? "Update failed" : "Publish failed"));
      }
      setShowForm(false);
      setActionError(null);
      setNotice(
        editingItem
          ? `“${title.trim()}” was updated.`
          : `“${title.trim()}” is now published.`
      );
      await refreshItems();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(item: NewsItem) {
    setDeletingId(item.id);
    setNotice(null);
    setActionError(null);
    try {
      const res = await fetch(`/api/news?id=${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Delete failed");
      setItems((prev) => prev.filter((entry) => entry.id !== item.id));
      setNotice(`“${item.title}” was removed.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  }

  const hasCurrentAttachment = Boolean(editingItem?.documentKey) && !removeFile;

  return (
    <div className="space-y-6">
      {isAdmin && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <button
            type="button"
            onClick={() => openForm(null)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-600 text-white text-xs font-bold uppercase tracking-widest hover:bg-cyan-700 transition-colors self-start"
          >
            <Upload className="w-3.5 h-3.5" strokeWidth={2} />
            Publish update
          </button>
          {notice && (
            <p className="flex items-center gap-2 text-xs text-emerald-600">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> {notice}
            </p>
          )}
          {actionError && (
            <p className="flex items-center gap-2 text-xs text-red-500">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {actionError}
            </p>
          )}
        </div>
      )}

      <div className="border border-slate-200/70 rounded-2xl bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Latest updates</h2>
          <span className="text-[11px] font-bold text-slate-500 bg-slate-100 rounded-full px-2.5 py-1">
            {items.length} {items.length === 1 ? "update" : "updates"}
          </span>
        </div>
        {refreshing && items.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 font-mono uppercase tracking-widest">
            Refreshing...
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 font-mono uppercase tracking-widest">
            {listError ?? "No news or notices published yet"}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 p-6 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-sky-900 flex items-center justify-center text-cyan-400 shrink-0">
                    <Megaphone className="w-5 h-5" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-400 mb-2">
                      {item.createdAt
                        ? new Date(item.createdAt).toLocaleDateString()
                        : ""}
                    </p>
                    <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
                  {isAdmin &&
                    (confirmDeleteId === item.id ? (
                      <>
                        <span className="text-xs text-slate-500 mr-1">Delete?</span>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          disabled={deletingId === item.id}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors disabled:opacity-50"
                        >
                          {deletingId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                          )}
                          Yes, delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={deletingId === item.id}
                          className="px-3 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition-colors"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openForm(item)}
                          aria-label={`Edit ${item.title}`}
                          title="Edit"
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-cyan-700 hover:bg-cyan-50 transition-colors"
                        >
                          <Pencil className="w-4 h-4" strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Delete ${item.title}`}
                          title="Delete"
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={2} />
                        </button>
                      </>
                    ))}
                  {item.documentKey && confirmDeleteId !== item.id && (
                    <a
                      href={`/api/news/download?key=${encodeURIComponent(
                        item.documentKey
                      )}&title=${encodeURIComponent(item.title)}`}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-900 text-white text-xs font-bold hover:bg-cyan-600 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" strokeWidth={2} />
                      Download
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {isAdmin && showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
          onClick={() => !submitting && setShowForm(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="news-form-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 sm:p-8 relative max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setShowForm(false)}
              disabled={submitting}
              aria-label="Close"
              className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>

            <div
              id="news-form-dialog-title"
              className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-500 font-mono mb-6"
            >
              {editingItem ? (
                <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
              ) : (
                <Lock className="w-3.5 h-3.5" strokeWidth={2} />
              )}
              {editingItem ? "Edit update" : "Publish update"}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="news-title"
                  className="block text-xs font-semibold text-slate-500 mb-1.5"
                >
                  Title
                </label>
                <input
                  id="news-title"
                  type="text"
                  required
                  maxLength={150}
                  disabled={submitting}
                  placeholder="e.g. Notice of Annual General Meeting"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label
                  htmlFor="news-description"
                  className="block text-xs font-semibold text-slate-500 mb-1.5"
                >
                  Description
                </label>
                <textarea
                  id="news-description"
                  required
                  rows={4}
                  maxLength={2000}
                  disabled={submitting}
                  placeholder="Details of the news or notice"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40 resize-none disabled:bg-slate-50"
                />
              </div>

              <div>
                <p className="block text-xs font-semibold text-slate-500 mb-1.5">
                  Document (optional)
                </p>

                {hasCurrentAttachment && !file && (
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 mb-2">
                    <div className="w-9 h-9 rounded-lg bg-red-50 text-red-500 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <p className="text-sm text-slate-700 flex-1 min-w-0 truncate">
                      Current PDF attached
                    </p>
                    <button
                      type="button"
                      onClick={() => setRemoveFile(true)}
                      disabled={submitting}
                      className="text-xs font-semibold text-red-600 hover:text-red-700 px-2 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                )}
                {editingItem?.documentKey && removeFile && !file && (
                  <p className="text-xs text-slate-500 mb-2">
                    The current PDF will be removed.{" "}
                    <button
                      type="button"
                      onClick={() => setRemoveFile(false)}
                      className="font-semibold text-cyan-700 hover:text-cyan-800"
                    >
                      Undo
                    </button>
                  </p>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={submitting}
                  onChange={(event) => selectFile(event.target.files?.[0])}
                  className="w-full px-4 py-2 rounded-lg border border-slate-200 bg-white text-sm file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-sky-900 file:text-white file:text-xs file:font-bold"
                />
                {editingItem?.documentKey && (
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Choosing a new PDF replaces the current one.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || !title.trim() || !description.trim()}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-600 text-white text-xs font-bold uppercase tracking-widest hover:bg-cyan-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : editingItem ? (
                  <Save className="w-3.5 h-3.5" strokeWidth={2} />
                ) : (
                  <Upload className="w-3.5 h-3.5" strokeWidth={2} />
                )}
                {submitting
                  ? editingItem
                    ? "Saving..."
                    : "Publishing..."
                  : editingItem
                    ? "Save changes"
                    : "Publish"}
              </button>

              {formError && (
                <p className="flex items-start gap-2 text-xs text-red-500">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" /> {formError}
                </p>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
