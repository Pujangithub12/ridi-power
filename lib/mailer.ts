import "server-only";

/**
 * Sends email through Resend (https://resend.com) using its HTTP API.
 *
 * Without a verified domain, Resend only delivers mail sent from
 * `onboarding@resend.dev` to the address that owns the Resend account — so
 * sign up to Resend with the password-reset inbox, or verify your domain and
 * set RESEND_FROM_EMAIL to an address on it.
 */
export async function sendEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("Missing RESEND_API_KEY environment variable.");
  }
  const from =
    process.env.RESEND_FROM_EMAIL || "Ridi Hydropower <onboarding@resend.dev>";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, ...params }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    let detail = body;
    try {
      const parsed = JSON.parse(body) as { message?: string };
      if (parsed.message) detail = parsed.message;
    } catch {
      // not JSON — keep the raw text
    }
    throw new Error(`Resend rejected the request (${res.status}): ${detail}`);
  }
}
