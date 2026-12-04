import { NextRequest, NextResponse } from "next/server";
import { MIN_PASSWORD_LENGTH, resetPasswordWithOtp } from "@/lib/password-reset";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { code, newPassword } = (body ?? {}) as {
    code?: unknown;
    newPassword?: unknown;
  };

  if (typeof code !== "string" || !/^\d{6}$/.test(code.trim())) {
    return NextResponse.json(
      { error: "Enter the 6-digit code from the email" },
      { status: 400 }
    );
  }
  if (
    typeof newPassword !== "string" ||
    newPassword.length < MIN_PASSWORD_LENGTH ||
    newPassword.length > 128
  ) {
    return NextResponse.json(
      { error: `Password must be ${MIN_PASSWORD_LENGTH}–128 characters` },
      { status: 400 }
    );
  }

  try {
    const result = await resetPasswordWithOtp(code.trim(), newPassword);
    if (result === "invalid") {
      return NextResponse.json({ error: "Incorrect code" }, { status: 400 });
    }
    if (result === "expired") {
      return NextResponse.json(
        { error: "This code has expired or was used too many times. Request a new one." },
        { status: 400 }
      );
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to reset password", error);
    return NextResponse.json(
      { error: "Could not reset the password. Please try again." },
      { status: 500 }
    );
  }
}
