import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import {
  deleteFile,
  downloadFile,
  isAppwriteConfigured,
  isNotFoundError,
  listFilesWithPrefix,
  newFileId,
  uploadFile,
} from "./appwrite";
import { sendEmail } from "./mailer";

/** The only inbox that ever receives reset codes. */
export const RESET_EMAIL =
  process.env.PASSWORD_RESET_EMAIL || "pujankhanal698@gmail.com";

const OTP_PREFIX = "otp-";
const PASSWORD_PREFIX = "admin-pw-";
const OTP_TTL_MS = 10 * 60 * 1000; // code is valid for 10 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // at most one email per minute
const MAX_OTP_ATTEMPTS = 5;
export const MIN_PASSWORD_LENGTH = 12;

type OtpRecord = {
  challengeId: string;
  codeHash: string;
  issuedAt: number;
  expiresAt: number;
  attempts: number;
};

function getSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be set to at least 32 characters.");
  }
  return secret;
}

function hashCode(challengeId: string, code: string): string {
  return createHmac("sha256", getSecret())
    .update(`${challengeId}:${code}`)
    .digest("hex");
}

async function readJson<T>(fileId: string): Promise<T> {
  const data = await downloadFile(fileId);
  return JSON.parse(Buffer.from(data).toString("utf8")) as T;
}

async function saveJson(prefix: string, name: string, value: unknown): Promise<string> {
  const fileId = newFileId(prefix);
  await uploadFile(fileId, name, Buffer.from(JSON.stringify(value)));
  return fileId;
}

async function deleteAll(fileIds: string[]) {
  await Promise.all(
    fileIds.map((id) =>
      deleteFile(id).catch((error) => {
        if (!isNotFoundError(error)) console.error(`Failed to delete ${id}`, error);
      })
    )
  );
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 2)}${"•".repeat(Math.max(user.length - 2, 3))}@${domain}`;
}

// ---------------------------------------------------------------------------
// OTP
// ---------------------------------------------------------------------------

export type RequestOtpResult = "sent" | "cooldown";

/**
 * A failure whose `publicMessage` is safe to show the admin in the browser —
 * it names the step that failed (config, storage, email) without secrets.
 */
export class PasswordResetError extends Error {
  constructor(public publicMessage: string, cause?: unknown) {
    super(publicMessage, { cause });
    this.name = "PasswordResetError";
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function assertConfigured() {
  const required = [
    "AUTH_SECRET",
    "RESEND_API_KEY",
    "APPWRITE_ENDPOINT",
    "APPWRITE_PROJECT_ID",
    "APPWRITE_API_KEY",
    "APPWRITE_BUCKET_ID",
  ];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new PasswordResetError(
      `Password reset isn't set up on the server. Missing environment variable(s): ${missing.join(", ")}.`
    );
  }
  if ((process.env.AUTH_SECRET ?? "").length < 32) {
    throw new PasswordResetError("AUTH_SECRET must be at least 32 characters.");
  }
}

/** Emails a fresh 6-digit code to RESET_EMAIL, replacing any earlier code. */
export async function requestPasswordResetOtp(): Promise<RequestOtpResult> {
  assertConfigured();

  let existing: Awaited<ReturnType<typeof listFilesWithPrefix>>;
  try {
    existing = await listFilesWithPrefix(OTP_PREFIX);
  } catch (error) {
    throw new PasswordResetError(
      `Could not reach Appwrite storage: ${describe(error)}`,
      error
    );
  }

  if (existing.length > 0) {
    const latest = await readJson<OtpRecord>(existing[0].$id).catch(() => null);
    if (latest && Date.now() - latest.issuedAt < OTP_RESEND_COOLDOWN_MS) {
      return "cooldown";
    }
  }

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const challengeId = newFileId("");
  const now = Date.now();
  const record: OtpRecord = {
    challengeId,
    codeHash: hashCode(challengeId, code),
    issuedAt: now,
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
  };

  await deleteAll(existing.map((f) => f.$id));

  let otpFileId: string;
  try {
    otpFileId = await saveJson(OTP_PREFIX, "otp.json", record);
  } catch (error) {
    throw new PasswordResetError(
      `Could not save the reset code in Appwrite: ${describe(error)}`,
      error
    );
  }

  try {
    await sendEmail({
      to: RESET_EMAIL,
      subject: `Ridi Hydropower admin password reset code: ${code}`,
      text: `Your password reset code is ${code}.\n\nIt expires in 10 minutes. If you didn't request this, you can ignore this email — your password has not been changed.`,
      html: `<p>Your Ridi Hydropower admin password reset code is:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p>
<p>It expires in 10 minutes. If you didn't request this, you can ignore this email — your password has not been changed.</p>`,
    });
  } catch (error) {
    // Don't leave an unusable code behind — it would block retries via the cooldown.
    await deleteAll([otpFileId]);
    throw new PasswordResetError(
      `The email could not be sent: ${describe(error)}`,
      error
    );
  }

  return "sent";
}

export type VerifyOtpResult = "ok" | "invalid" | "expired";

/**
 * Checks a code. Each attempt deletes the stored record before comparing, so
 * concurrent guesses can't share one attempt (only one delete succeeds); a
 * wrong guess re-saves the record with the attempt counter bumped.
 */
async function consumeOtp(code: string): Promise<VerifyOtpResult> {
  const files = await listFilesWithPrefix(OTP_PREFIX);
  if (files.length === 0) return "expired";

  const fileId = files[0].$id;
  const record = await readJson<OtpRecord>(fileId);
  try {
    await deleteFile(fileId);
  } catch (error) {
    if (isNotFoundError(error)) return "invalid"; // lost a race with another attempt
    throw error;
  }
  await deleteAll(files.slice(1).map((f) => f.$id));

  if (Date.now() > record.expiresAt) return "expired";

  const expected = Buffer.from(record.codeHash, "hex");
  const actual = Buffer.from(hashCode(record.challengeId, code), "hex");
  if (expected.length === actual.length && timingSafeEqual(expected, actual)) {
    return "ok";
  }

  const attempts = record.attempts + 1;
  if (attempts >= MAX_OTP_ATTEMPTS) return "expired";
  await saveJson(OTP_PREFIX, "otp.json", { ...record, attempts });
  return "invalid";
}

// ---------------------------------------------------------------------------
// Stored admin password (overrides ADMIN_PASSWORD_HASH once a reset happens)
// ---------------------------------------------------------------------------

/** bcrypt hash saved by the last reset, or null if none (use the env var). */
export async function getStoredPasswordHash(): Promise<string | null> {
  if (!isAppwriteConfigured()) return null;
  const files = await listFilesWithPrefix(PASSWORD_PREFIX);
  if (files.length === 0) return null;
  const { hash } = await readJson<{ hash: string }>(files[0].$id);
  return typeof hash === "string" ? hash : null;
}

export async function resetPasswordWithOtp(
  code: string,
  newPassword: string
): Promise<VerifyOtpResult> {
  const result = await consumeOtp(code);
  if (result !== "ok") return result;

  const previous = await listFilesWithPrefix(PASSWORD_PREFIX);
  const hash = await bcrypt.hash(newPassword, 12);
  // Save the new hash before removing old ones so a failure never leaves no password.
  await saveJson(PASSWORD_PREFIX, "admin-password.json", {
    hash,
    updatedAt: new Date().toISOString(),
  });
  await deleteAll(previous.map((f) => f.$id));
  return "ok";
}
