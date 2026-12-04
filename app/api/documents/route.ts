import { NextRequest, NextResponse } from "next/server";
import {
  DocumentCategory,
  deleteFinancialDocument,
  keyBelongsToKnownCategory,
  listFinancialDocuments,
  updateFinancialDocument,
  uploadFinancialDocument,
} from "@/lib/documents";
import { getSession } from "@/lib/auth";
import { isNotFoundError } from "@/lib/appwrite";

const CATEGORIES: ReadonlySet<string> = new Set(["annual", "quarterly"]);
const MAX_FILE_SIZE = 4 * 1024 * 1024; // Vercel serverless functions cap request bodies around 4.5MB.

function isCategory(value: unknown): value is DocumentCategory {
  return typeof value === "string" && CATEGORIES.has(value);
}

export async function GET(request: NextRequest) {
  const category = request.nextUrl.searchParams.get("category");
  if (!isCategory(category)) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }

  try {
    const documents = await listFinancialDocuments(category);
    return NextResponse.json({ documents });
  } catch (error) {
    console.error("Failed to list financial documents", error);
    return NextResponse.json(
      { error: "Failed to load documents" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const category = formData.get("category");
  const title = formData.get("title");
  const file = formData.get("file");

  if (!isCategory(category)) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }

  const trimmedTitle = typeof title === "string" ? title.trim() : "";
  if (!trimmedTitle) {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }
  if (trimmedTitle.length > 150) {
    return NextResponse.json(
      { error: "Title must be 150 characters or fewer" },
      { status: 400 }
    );
  }

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  if (file.type !== "application/pdf") {
    return NextResponse.json(
      { error: "Only PDF files are allowed" },
      { status: 400 }
    );
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json(
      { error: "File is too large (max 4MB)" },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const key = await uploadFinancialDocument(category, trimmedTitle, buffer);
    return NextResponse.json({ success: true, key });
  } catch (error) {
    console.error("Failed to upload financial document", error);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const key = request.nextUrl.searchParams.get("key");
  if (!key || !keyBelongsToKnownCategory(key)) {
    return NextResponse.json({ error: "Invalid key" }, { status: 400 });
  }

  try {
    await deleteFinancialDocument(key);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (isNotFoundError(error)) {
      return NextResponse.json({ success: true });
    }
    console.error("Failed to delete financial document", error);
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const key = formData.get("key");
  const title = formData.get("title");
  const file = formData.get("file");

  if (typeof key !== "string" || !keyBelongsToKnownCategory(key)) {
    return NextResponse.json({ error: "Invalid key" }, { status: 400 });
  }

  const trimmedTitle = typeof title === "string" ? title.trim() : "";
  if (!trimmedTitle) {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }
  if (trimmedTitle.length > 150) {
    return NextResponse.json(
      { error: "Title must be 150 characters or fewer" },
      { status: 400 }
    );
  }

  let buffer: Buffer | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.type !== "application/pdf") {
      return NextResponse.json(
        { error: "Only PDF files are allowed" },
        { status: 400 }
      );
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File is too large (max 4MB)" },
        { status: 400 }
      );
    }
    buffer = Buffer.from(await file.arrayBuffer());
  }

  try {
    const newKey = await updateFinancialDocument(key, trimmedTitle, buffer);
    return NextResponse.json({ success: true, key: newKey });
  } catch (error) {
    if (isNotFoundError(error)) {
      return NextResponse.json(
        { error: "This document no longer exists" },
        { status: 404 }
      );
    }
    console.error("Failed to update financial document", error);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
