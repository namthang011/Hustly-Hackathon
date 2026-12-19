import { sql } from "drizzle-orm";
import { getDb } from "../../../server/db/client";
import { isEmailConfigured } from "../../../server/services/email";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  const aiConfigured = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL,
  );
  const discordConfigured = Boolean(process.env.DISCORD_WEBHOOK_URL);
  const emailConfigured = isEmailConfigured();

  if (!process.env.DATABASE_URL) {
    return Response.json(
      {
        status: "ok",
        database: "not_configured",
        aiConfigured,
        discordConfigured,
        emailConfigured,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await getDb().execute(sql`select 1`);
    return Response.json(
      {
        status: "ok",
        database: "ok",
        aiConfigured,
        discordConfigured,
        emailConfigured,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch {
    return Response.json(
      {
        status: "degraded",
        database: "unavailable",
        aiConfigured,
        discordConfigured,
        emailConfigured,
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
