import { officialPath } from "../../domain/publication";
export type DiscordResult = { status: "SENT" | "FAILED"; error: string | null };
export function officialUrl(caseId: string, revisionNo: number) {
  const raw = process.env.APP_URL;
  if (!raw) throw new Error("APP_URL_NOT_CONFIGURED");
  const url = new URL(raw);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.pathname !== "/" && url.pathname !== "") ||
    (url.protocol !== "https:" &&
      !(
        process.env.NODE_ENV !== "production" &&
        local &&
        url.protocol === "http:"
      ))
  )
    throw new Error("APP_URL_INVALID");
  return new URL(officialPath(caseId, revisionNo), url).toString();
}
export async function sendDiscord(input: {
  caseId: string;
  revisionNo: number;
  content: string;
}): Promise<DiscordResult> {
  try {
    const raw = process.env.DISCORD_WEBHOOK_URL;
    if (!raw) return { status: "FAILED", error: "DISCORD_NOT_CONFIGURED" };
    const webhook = new URL(raw);
    if (
      webhook.protocol !== "https:" ||
      webhook.hostname !== "discord.com" ||
      webhook.port ||
      webhook.username ||
      webhook.password ||
      !/^\/api(?:\/v\d+)?\/webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(
        webhook.pathname,
      )
    )
      return { status: "FAILED", error: "DISCORD_WEBHOOK_INVALID" };
    const link = officialUrl(input.caseId, input.revisionNo);
    webhook.searchParams.set("wait", "true");
    const response = await fetch(webhook, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: `Quyết định mới · Revision ${input.revisionNo}\n${link}`,
        embeds: [
          {
            title: "Hustly LiveOps · Môi trường demo",
            description: input.content.slice(0, 800),
            url: link,
          },
        ],
        allowed_mentions: { parse: [] },
      }),
    });
    if (!response.ok)
      return {
        status: "FAILED",
        error:
          response.status === 429
            ? "DISCORD_RATE_LIMITED"
            : `DISCORD_HTTP_${response.status}`,
      };
    return { status: "SENT", error: null };
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    return {
      status: "FAILED",
      error:
        name === "TimeoutError" || name === "AbortError"
          ? "DISCORD_TIMEOUT"
          : e instanceof Error &&
              ["APP_URL_NOT_CONFIGURED", "APP_URL_INVALID"].includes(e.message)
            ? e.message
            : "DISCORD_NETWORK_ERROR",
    };
  }
}
