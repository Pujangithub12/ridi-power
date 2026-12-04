import { NextRequest, NextResponse } from "next/server";
import { getNewsDocument, isKnownNewsDocumentKey } from "@/lib/news";
import { fileDownloadResponse, isNotFoundError } from "@/lib/appwrite";

export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key");
  const title = request.nextUrl.searchParams.get("title") || "document";

  if (!key || !isKnownNewsDocumentKey(key)) {
    return NextResponse.json({ error: "Invalid key" }, { status: 400 });
  }

  try {
    const data = await getNewsDocument(key);
    return fileDownloadResponse(data, `${title}.pdf`);
  } catch (error) {
    if (isNotFoundError(error)) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    console.error("Failed to download document", error);
    return NextResponse.json(
      { error: "Failed to download document" },
      { status: 500 }
    );
  }
}
