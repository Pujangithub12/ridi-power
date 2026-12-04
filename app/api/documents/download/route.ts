import { NextRequest, NextResponse } from "next/server";
import { getFinancialDocument, keyBelongsToKnownCategory } from "@/lib/documents";
import { fileDownloadResponse, isNotFoundError } from "@/lib/appwrite";

export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key");
  if (!key || !keyBelongsToKnownCategory(key)) {
    return NextResponse.json({ error: "Invalid key" }, { status: 400 });
  }

  try {
    const { fileName, data } = await getFinancialDocument(key);
    return fileDownloadResponse(data, fileName);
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
