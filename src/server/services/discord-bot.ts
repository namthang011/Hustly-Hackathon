export type DiscordBotProvisionedChannel = {
  channelId: string | null;
  name: string;
  inviteUrl: string | null;
  webhookUrl: string | null;
  createdByBot: boolean;
  status: string;
  error: string | null;
};

export type DiscordBotProvisionResult = {
  botConfigured: boolean;
  categoryId: string | null;
  channels: DiscordBotProvisionedChannel[];
};

const DISCORD_API_BASE = "https://discord.com/api/v10";

export function isDiscordBotConfigured(
  env: Partial<NodeJS.ProcessEnv> = process.env,
): boolean {
  return Boolean(env.DISCORD_BOT_TOKEN?.trim() && env.DISCORD_GUILD_ID?.trim());
}

function sanitizeDiscordChannelName(raw: string): string {
  return (
    raw
      .replace(/^#+/, "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, "d")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 90) || "thong-bao-cuoc-thi"
  );
}

async function discordBotRequest<T>(
  path: string,
  botToken: string,
  body: Record<string, unknown>,
  fetchFn: typeof fetch,
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const res = await fetchFn(`${DISCORD_API_BASE}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bot ${botToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  let data: T | null = null;
  try {
    data = (await res.json()) as T;
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}

export async function provisionContestDiscordChannelsWithBot(
  input: {
    contestName: string;
    channels: { name: string; description: string }[];
    announcementText?: string;
  },
  env: Partial<NodeJS.ProcessEnv> = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<DiscordBotProvisionResult> {
  const botToken = env.DISCORD_BOT_TOKEN?.trim();
  const guildId = env.DISCORD_GUILD_ID?.trim();
  if (!botToken || !guildId) {
    return {
      botConfigured: false,
      categoryId: null,
      channels: input.channels.map((ch) => ({
        channelId: null,
        name: ch.name,
        inviteUrl: null,
        webhookUrl: null,
        createdByBot: false,
        status: "BOT_NOT_CONFIGURED",
        error: null,
      })),
    };
  }

  let categoryId: string | null = null;
  try {
    const catRes = await discordBotRequest<{ id?: string }>(
      `/guilds/${encodeURIComponent(guildId)}/channels`,
      botToken,
      {
        name: `HUSTLY · ${input.contestName}`.slice(0, 95),
        type: 4, // GUILD_CATEGORY
      },
      fetchFn,
    );
    if (catRes.ok && catRes.data?.id) {
      categoryId = catRes.data.id;
    }
  } catch {
    categoryId = null;
  }

  const provisioned: DiscordBotProvisionedChannel[] = [];
  for (let i = 0; i < input.channels.length; i++) {
    const ch = input.channels[i];
    const cleanName = sanitizeDiscordChannelName(ch.name);
    try {
      const chRes = await discordBotRequest<{ id?: string }>(
        `/guilds/${encodeURIComponent(guildId)}/channels`,
        botToken,
        {
          name: cleanName,
          type: 0, // GUILD_TEXT
          topic: ch.description.slice(0, 900),
          ...(categoryId ? { parent_id: categoryId } : {}),
        },
        fetchFn,
      );
      if (!chRes.ok || !chRes.data?.id) {
        provisioned.push({
          channelId: null,
          name: `#${cleanName}`,
          inviteUrl: null,
          webhookUrl: null,
          createdByBot: false,
          status: `BOT_HTTP_${chRes.status}`,
          error: `Discord Bot không tạo được kênh (HTTP ${chRes.status})`,
        });
        continue;
      }

      const channelId = chRes.data.id;
      let inviteUrl: string | null = null;
      let webhookUrl: string | null = null;

      try {
        const invRes = await discordBotRequest<{ code?: string }>(
          `/channels/${encodeURIComponent(channelId)}/invites`,
          botToken,
          { max_age: 0, max_uses: 0, unique: true },
          fetchFn,
        );
        if (invRes.ok && invRes.data?.code) {
          inviteUrl = `https://discord.gg/${invRes.data.code}`;
        }
      } catch {
        inviteUrl = null;
      }

      try {
        const hookRes = await discordBotRequest<{ id?: string; token?: string }>(
          `/channels/${encodeURIComponent(channelId)}/webhooks`,
          botToken,
          { name: "Hustly LiveOps Agent" },
          fetchFn,
        );
        if (hookRes.ok && hookRes.data?.id && hookRes.data?.token) {
          webhookUrl = `https://discord.com/api/webhooks/${hookRes.data.id}/${hookRes.data.token}`;
        }
      } catch {
        webhookUrl = null;
      }

      if (i === 0 && input.announcementText) {
        try {
          if (webhookUrl) {
            await fetchFn(webhookUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ content: input.announcementText }),
              signal: AbortSignal.timeout(5000),
            });
          } else {
            await discordBotRequest(
              `/channels/${encodeURIComponent(channelId)}/messages`,
              botToken,
              { content: input.announcementText },
              fetchFn,
            );
          }
        } catch {
          // Channel already created; announcement best-effort.
        }
      }

      provisioned.push({
        channelId,
        name: `#${cleanName}`,
        inviteUrl,
        webhookUrl,
        createdByBot: true,
        status: "BOT_CREATED",
        error: null,
      });
    } catch {
      provisioned.push({
        channelId: null,
        name: `#${cleanName}`,
        inviteUrl: null,
        webhookUrl: null,
        createdByBot: false,
        status: "BOT_NETWORK_ERROR",
        error: "Không kết nối được tới Discord Bot API.",
      });
    }
  }

  return {
    botConfigured: true,
    categoryId,
    channels: provisioned,
  };
}
