import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client";
import { discordChannels } from "../db/schema";
import type { Actor } from "../../domain/authority";
import { HttpError } from "../http/http";

export type SafeDiscordChannel = {
  id: string;
  name: string;
  category: string;
  description: string;
  inviteUrl: string;
  hasWebhook: boolean;
  autoAnnounce: boolean;
  active: boolean;
  lastStatus: string | null;
  lastSentAt: string | null;
};

function isAllowedDiscordInvite(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "discord.gg" ||
        url.hostname === "discord.com" ||
        url.hostname === "www.discord.com" ||
        url.hostname === "discordapp.com")
    );
  } catch {
    return false;
  }
}

function isAllowedDiscordWebhook(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "discord.com" || url.hostname === "discordapp.com") &&
      url.pathname.startsWith("/api/webhooks/")
    );
  } catch {
    return false;
  }
}

export const discordChannelInputSchema = z.object({
  name: z.string().trim().min(2, "Tên kênh tối thiểu 2 ký tự.").max(80),
  category: z.string().trim().min(2).max(60).default("Thông báo"),
  description: z.string().trim().min(5, "Mô tả kênh tối thiểu 5 ký tự.").max(300),
  inviteUrl: z
    .string()
    .trim()
    .refine(
      isAllowedDiscordInvite,
      "Link mời phải thuộc https://discord.gg/... hoặc https://discord.com/...",
    ),
  webhookUrl: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || isAllowedDiscordWebhook(v),
      "Webhook Discord phải bắt đầu bằng https://discord.com/api/webhooks/...",
    ),
  autoAnnounce: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const broadcastInputSchema = z.object({
  message: z
    .string()
    .trim()
    .min(5, "Nội dung thông báo cần ít nhất 5 ký tự.")
    .max(1500),
});

function assertBtcRole(actor: Actor) {
  if (actor.role !== "OPERATOR" && actor.role !== "APPROVER") {
    throw new HttpError(403, "Chỉ BTC mới có quyền quản lý kênh Discord.");
  }
}

export function toSafeDiscordChannel(
  row: typeof discordChannels.$inferSelect,
  fallbackInviteUrl?: string | null,
): SafeDiscordChannel {
  const isPlaceholder =
    row.inviteUrl === "https://discord.com/channels/@me" ||
    row.inviteUrl === "https://discord.gg/hustly-liveops";
  const resolvedInviteUrl =
    isPlaceholder && fallbackInviteUrl && isAllowedDiscordInvite(fallbackInviteUrl)
      ? fallbackInviteUrl
      : row.inviteUrl;

  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description,
    inviteUrl: resolvedInviteUrl,
    hasWebhook: Boolean(row.webhookUrl || process.env.DISCORD_WEBHOOK_URL),
    autoAnnounce: row.autoAnnounce,
    active: row.active,
    lastStatus: row.lastStatus ?? null,
    lastSentAt: row.lastSentAt ? row.lastSentAt.toISOString() : null,
  };
}

export async function listDiscordChannels(options?: {
  includeInactive?: boolean;
}): Promise<SafeDiscordChannel[]> {
  try {
    const db = getDb();
    const rows = options?.includeInactive
      ? await db
          .select()
          .from(discordChannels)
          .orderBy(desc(discordChannels.createdAt))
      : await db
          .select()
          .from(discordChannels)
          .where(eq(discordChannels.active, true))
          .orderBy(desc(discordChannels.createdAt));

    const realInviteRow = rows.find(
      (r) =>
        r.inviteUrl.startsWith("https://discord.gg/") &&
        r.inviteUrl !== "https://discord.gg/hustly-liveops",
    );
    const fallbackInvite =
      process.env.DISCORD_INVITE_URL?.trim() || realInviteRow?.inviteUrl || null;

    // Sort Bot-created / real discord.gg channels first so participants see live channels immediately
    const sorted = [...rows].sort((a, b) => {
      const aBot = a.lastStatus === "BOT_CREATED" ? 1 : 0;
      const bBot = b.lastStatus === "BOT_CREATED" ? 1 : 0;
      if (aBot !== bBot) return bBot - aBot;
      const aAuto = a.autoAnnounce ? 1 : 0;
      const bAuto = b.autoAnnounce ? 1 : 0;
      return bAuto - aAuto;
    });

    return sorted.map((row) => toSafeDiscordChannel(row, fallbackInvite));
  } catch {
    return [];
  }
}

export async function createDiscordChannel(actor: Actor, rawInput: unknown) {
  assertBtcRole(actor);
  const input = discordChannelInputSchema.parse(rawInput);
  const db = getDb();
  const [created] = await db
    .insert(discordChannels)
    .values({
      name: input.name.startsWith("#") ? input.name : `#${input.name}`,
      category: input.category,
      description: input.description,
      inviteUrl: input.inviteUrl,
      webhookUrl: input.webhookUrl,
      autoAnnounce: input.autoAnnounce,
      active: input.active,
      lastStatus: input.webhookUrl ? "CONFIGURED" : "INVITE_ONLY",
    })
    .returning();
  return toSafeDiscordChannel(created);
}

export async function updateDiscordChannel(
  actor: Actor,
  id: string,
  rawInput: {
    active?: boolean;
    autoAnnounce?: boolean;
    inviteUrl?: string;
    description?: string;
  },
) {
  assertBtcRole(actor);
  const patch: Partial<typeof discordChannels.$inferInsert> = {};
  if (typeof rawInput.active === "boolean") patch.active = rawInput.active;
  if (typeof rawInput.autoAnnounce === "boolean") {
    patch.autoAnnounce = rawInput.autoAnnounce;
  }
  if (typeof rawInput.description === "string" && rawInput.description.trim().length >= 5) {
    patch.description = rawInput.description.trim();
  }
  if (typeof rawInput.inviteUrl === "string") {
    if (!isAllowedDiscordInvite(rawInput.inviteUrl.trim())) {
      throw new HttpError(
        400,
        "Link mời phải thuộc https://discord.gg/... hoặc https://discord.com/...",
      );
    }
    patch.inviteUrl = rawInput.inviteUrl.trim();
  }
  const db = getDb();
  const [updated] = await db
    .update(discordChannels)
    .set(patch)
    .where(eq(discordChannels.id, id))
    .returning();
  if (!updated) throw new HttpError(404, "Không tìm thấy kênh Discord.");
  return toSafeDiscordChannel(updated);
}

export async function deleteDiscordChannel(actor: Actor, id: string) {
  assertBtcRole(actor);
  const db = getDb();
  const [deleted] = await db
    .delete(discordChannels)
    .where(eq(discordChannels.id, id))
    .returning();
  if (!deleted) throw new HttpError(404, "Không tìm thấy kênh Discord.");
  return { deleted: true };
}

export async function broadcastToDiscordChannel(
  actor: Actor & { name?: string },
  id: string,
  rawInput: unknown,
  fetchFn: typeof fetch = fetch,
) {
  assertBtcRole(actor);
  const input = broadcastInputSchema.parse(rawInput);
  const db = getDb();
  const [channel] = await db
    .select()
    .from(discordChannels)
    .where(eq(discordChannels.id, id))
    .limit(1);
  if (!channel) throw new HttpError(404, "Không tìm thấy kênh Discord.");

  const targetWebhook = channel.webhookUrl || process.env.DISCORD_WEBHOOK_URL;
  const now = new Date();
  if (!targetWebhook) {
    await db
      .update(discordChannels)
      .set({ lastStatus: "WEBHOOK_NOT_CONFIGURED", lastSentAt: now })
      .where(eq(discordChannels.id, id));
    return {
      sent: false,
      status: "WEBHOOK_NOT_CONFIGURED",
      error: "Kênh chưa cấu hình Webhook URL (hiện chỉ dùng link mời).",
    };
  }

  try {
    const res = await fetchFn(targetWebhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: `**[Hustly LiveOps · ${channel.name}]**\n${input.message}\n— Gửi bởi ${actor.name ?? actor.role}`,
      }),
      signal: AbortSignal.timeout(5000),
    });
    const status = res.ok ? "SENT" : `HTTP_${res.status}`;
    await db
      .update(discordChannels)
      .set({ lastStatus: status, lastSentAt: now })
      .where(eq(discordChannels.id, id));
    return {
      sent: res.ok,
      status,
      error: res.ok ? null : `Discord phản hồi mã lỗi ${res.status}`,
    };
  } catch {
    await db
      .update(discordChannels)
      .set({ lastStatus: "NETWORK_ERROR", lastSentAt: now })
      .where(eq(discordChannels.id, id));
    return {
      sent: false,
      status: "NETWORK_ERROR",
      error: "Không kết nối được tới Discord Webhook.",
    };
  }
}
