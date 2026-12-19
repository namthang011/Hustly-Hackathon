import { officialUrl } from "./discord";

export type EmailResult = { status: "SENT" | "FAILED"; error: string | null };

export type TransactionalEmailStatus = "SENT" | "NOT_CONFIGURED" | "FAILED";

export type TransactionalEmailResult = {
  to: string;
  status: TransactionalEmailStatus;
  error: string | null;
};

const DEFAULT_FROM = "Hustly LiveOps Demo <onboarding@resend.dev>";
const SIMPLE_EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function parseEmailRecipients(raw: string | undefined): string[] {
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(",")
        .map((item) => item.trim())
        .filter((item) => SIMPLE_EMAIL_RE.test(item)),
    ),
  ].slice(0, 10);
}

export function isEmailConfigured(
  env: Partial<NodeJS.ProcessEnv> = process.env,
) {
  return Boolean(
    env.RESEND_API_KEY?.trim() &&
      parseEmailRecipients(env.EMAIL_NOTIFY_TO).length > 0,
  );
}

export async function sendResendEmail(input: {
  toRaw: string | undefined;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailResult> {
  try {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) return { status: "FAILED", error: "EMAIL_NOT_CONFIGURED" };

    const recipients = parseEmailRecipients(input.toRaw);
    if (!recipients.length) {
      return { status: "FAILED", error: "EMAIL_RECIPIENTS_INVALID" };
    }

    const from = process.env.EMAIL_FROM?.trim() || DEFAULT_FROM;
    if (!from.includes("@") || /[\r\n]/.test(from)) {
      return { status: "FAILED", error: "EMAIL_FROM_INVALID" };
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: recipients,
        subject: input.subject,
        text: input.text,
        html: input.html,
      }),
    });

    if (!response.ok) {
      return {
        status: "FAILED",
        error:
          response.status === 429
            ? "EMAIL_RATE_LIMITED"
            : `EMAIL_HTTP_${response.status}`,
      };
    }
    return { status: "SENT", error: null };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    return {
      status: "FAILED",
      error:
        name === "TimeoutError" || name === "AbortError"
          ? "EMAIL_TIMEOUT"
          : error instanceof Error &&
              ["APP_URL_NOT_CONFIGURED", "APP_URL_INVALID"].includes(
                error.message,
              )
            ? error.message
            : "EMAIL_NETWORK_ERROR",
    };
  }
}

export async function sendEmailNotification(input: {
  caseId: string;
  revisionNo: number;
  content: string;
  outcome?: string;
}): Promise<EmailResult> {
  let link: string;
  try {
    if (!process.env.RESEND_API_KEY?.trim()) {
      return { status: "FAILED", error: "EMAIL_NOT_CONFIGURED" };
    }
    if (!parseEmailRecipients(process.env.EMAIL_NOTIFY_TO).length) {
      return { status: "FAILED", error: "EMAIL_RECIPIENTS_INVALID" };
    }
    link = officialUrl(input.caseId, input.revisionNo);
  } catch (error) {
    return {
      status: "FAILED",
      error:
        error instanceof Error &&
        ["APP_URL_NOT_CONFIGURED", "APP_URL_INVALID"].includes(error.message)
          ? error.message
          : "EMAIL_NETWORK_ERROR",
    };
  }

  const outcomeLabel =
    input.outcome === "DENY"
      ? "Không chấp thuận yêu cầu (DENY)"
      : "Chấp thuận yêu cầu (GRANT)";
  const summary = input.content.slice(0, 1200);
  const subject = `[Hustly LiveOps · Demo] Quyết định chính thức — Revision ${input.revisionNo}`;

  const text = [
    `Hustly LiveOps — Thông báo quyết định đã công bố (Revision ${input.revisionNo})`,
    input.outcome ? `Kết quả: ${outcomeLabel}` : null,
    "",
    summary,
    "",
    `Xem bản công bố chính thức (nguồn chuẩn): ${link}`,
    "",
    "Lưu ý: Email chỉ mang tính dẫn link. Bản trên trang công bố chính thức là nguồn chuẩn bất biến.",
  ]
    .filter((line) => line !== null)
    .join("\n");

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;color:#111827;line-height:1.5">
      <p style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;margin:0 0 8px">
        Hustly LiveOps · Môi trường demo
      </p>
      <h2 style="margin:0 0 12px">Quyết định chính thức — Revision ${input.revisionNo}</h2>
      ${input.outcome ? `<p style="margin:0 0 12px"><strong>Kết quả:</strong> ${escapeHtml(outcomeLabel)}</p>` : ""}
      <blockquote style="margin:0 0 16px;padding:12px 16px;background:#f3f4f6;border-left:4px solid #2563eb;white-space:pre-wrap">${escapeHtml(summary)}</blockquote>
      <p style="margin:0 0 16px">
        <a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 16px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600">
          Mở bản công bố chính thức →
        </a>
      </p>
      <p style="font-size:12px;color:#6b7280;margin:0">
        Email chỉ dẫn link tới nguồn chuẩn bất biến tại <a href="${escapeHtml(link)}">${escapeHtml(link)}</a>.
      </p>
    </div>
  `.trim();

  return sendResendEmail({
    toRaw: process.env.EMAIL_NOTIFY_TO,
    subject,
    text,
    html,
  });
}

export async function sendTransactionalEmail(
  input: {
    to: string;
    subject: string;
    html: string;
    text: string;
  },
  env: Partial<NodeJS.ProcessEnv> = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<TransactionalEmailResult> {
  const recipient = input.to.trim();
  if (!SIMPLE_EMAIL_RE.test(recipient)) {
    return {
      to: recipient,
      status: "FAILED",
      error: "EMAIL_RECIPIENT_INVALID",
    };
  }

  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      to: recipient,
      status: "NOT_CONFIGURED",
      error: "EMAIL_NOT_CONFIGURED",
    };
  }

  const from = env.EMAIL_FROM?.trim() || DEFAULT_FROM;
  if (!from.includes("@") || /[\r\n]/.test(from)) {
    return {
      to: recipient,
      status: "FAILED",
      error: "EMAIL_FROM_INVALID",
    };
  }

  try {
    const response = await fetchFn("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [recipient],
        subject: input.subject,
        text: input.text,
        html: input.html,
      }),
    });

    if (!response.ok) {
      return {
        to: recipient,
        status: "FAILED",
        error:
          response.status === 429
            ? "EMAIL_RATE_LIMITED"
            : `EMAIL_HTTP_${response.status}`,
      };
    }

    return {
      to: recipient,
      status: "SENT",
      error: null,
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    return {
      to: recipient,
      status: "FAILED",
      error:
        name === "TimeoutError" || name === "AbortError"
          ? "EMAIL_TIMEOUT"
          : "EMAIL_NETWORK_ERROR",
    };
  }
}
