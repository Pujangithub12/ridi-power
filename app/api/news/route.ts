import { NextRequest, NextResponse } from "next/server";
import {
  addNewsItem,
  deleteNewsItem,
  listNewsItems,
  updateNewsItem,
} from "@/lib/news";
import { getSession } from "@/lib/auth";

const MAX_FILE_SIZE = 4 * 1024 * 1024; // Vercel serverless functions cap request bodies around 4.5MB.
const MAX_DESCRIPTION_LENGTH = 2000;

type ParsedForm =
  | {
      ok: true;
      title: string;
      description: string;
      file: { buffer: Buffer } | null;
    }
  | { ok: false; response: NextResponse };

function badRequest(error: string): { ok: false; response: NextResponse } {
  return { ok: false, response: NextResponse.json({ error }, { status: 400 }) };
}

/** Validates the title/description/file fields shared by create and edit. */
async function parseNewsForm(formData: FormData): Promise<ParsedForm> {
  const title = formData.get("title");
  const description = formData.get("description");
  const file = formData.get("file");

  const trimmedTitle = typeof title === "string" ? title.trim() : "";
  if (!trimmedTitle) return badRequest("Title is required");
  if (trimmedTitle.length > 150) {
    return badRequest("Title must be 150 characters or fewer");
  }

  const trimmedDescription =
    typeof description === "string" ? description.trim() : "";
  if (!trimmedDescription) return badRequest("Description is required");
  if (trimmedDescription.length > MAX_DESCRIPTION_LENGTH) {
    return badRequest(
      `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer`
    );
  }

  let filePayload: { buffer: Buffer } | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.type !== "application/pdf") {
      return badRequest("Only PDF files are allowed");
    }
    if (file.size > MAX_FILE_SIZE) {
      return badRequest("File is too large (max 4MB)");
    }
    filePayload = { buffer: Buffer.from(await file.arrayBuffer()) };
  }

  return {
    ok: true,
    title: trimmedTitle,
    description: trimmedDescription,
    file: filePayload,
  };
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export async function GET() {
  try {
    const items = await listNewsItems();
    return NextResponse.json({ items });
  } catch (error) {
    console.error("Failed to list news items", error);
    return NextResponse.json({ error: "Failed to load news" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await getSession())) return unauthorized();

  const parsed = await parseNewsForm(await request.formData());
  if (!parsed.ok) return parsed.response;

  try {
    const item = await addNewsItem({
      title: parsed.title,
      description: parsed.description,
      file: parsed.file,
    });
    return NextResponse.json({ success: true, item });
  } catch (error) {
    console.error("Failed to publish news item", error);
    return NextResponse.json({ error: "Publish failed" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!(await getSession())) return unauthorized();

  const formData = await request.formData();
  const id = formData.get("id");
  if (typeof id !== "string" || !id) {
    return NextResponse.json({ error: "Invalid item" }, { status: 400 });
  }

  const parsed = await parseNewsForm(formData);
  if (!parsed.ok) return parsed.response;

  try {
    const item = await updateNewsItem(id, {
      title: parsed.title,
      description: parsed.description,
      file: parsed.file,
      removeFile: formData.get("removeFile") === "true",
    });
    if (!item) {
      return NextResponse.json(
        { error: "This item no longer exists" },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, item });
  } catch (error) {
    console.error("Failed to update news item", error);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!(await getSession())) return unauthorized();

  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Invalid item" }, { status: 400 });
  }

  try {
    await deleteNewsItem(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete news item", error);
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
