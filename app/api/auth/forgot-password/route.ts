import { NextResponse } from "next/server";
import {
  maskEmail,
  PasswordResetError,
  requestPasswordResetOtp,
  RESET_EMAIL,
} from "@/lib/password-reset";

export async function POST() {
  try {
    const result = await requestPasswordResetOtp();
    if (result === "cooldown") {
      return NextResponse.json(
        { error: "A code was sent less than a minute ago. Please wait and try again." },
        { status: 429 }
      );
    }
    return NextResponse.json({ success: true, sentTo: maskEmail(RESET_EMAIL) });
  } catch (error) {
    console.error("Failed to send password reset code", error);
    return NextResponse.json(
      {
        error:
          error instanceof PasswordResetError
            ? error.publicMessage
            : "Could not send the reset code. Please try again later.",
      },
      { status: 500 }
    );
  }
}
