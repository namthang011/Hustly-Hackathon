import { describe, expect, it, vi } from "vitest";
import {
  isDiscordBotConfigured,
  provisionContestDiscordChannelsWithBot,
} from "../../src/server/services/discord-bot";

describe("Discord Bot API tự động tạo kênh + Invite + Webhook", () => {
  it("trả về BOT_NOT_CONFIGURED an toàn khi thiếu DISCORD_BOT_TOKEN hoặc DISCORD_GUILD_ID", async () => {
    expect(isDiscordBotConfigured({})).toBe(false);
    const res = await provisionContestDiscordChannelsWithBot(
      {
        contestName: "AI Challenge 2026",
        channels: [{ name: "#thong-bao", description: "Thông báo chính thức" }],
      },
      {},
    );
    expect(res.botConfigured).toBe(false);
    expect(res.channels[0].createdByBot).toBe(false);
    expect(res.channels[0].status).toBe("BOT_NOT_CONFIGURED");
  });

  it("gọi đúng Discord API v10 tạo Category -> Channel -> Invite -> Webhook -> Thông báo mở màn", async () => {
    const calls: string[] = [];
    const mockFetch = vi.fn(async (url: string | URL) => {
      const s = String(url);
      calls.push(s);
      if (s.endsWith("/guilds/999000111/channels") && calls.length === 1) {
        return new Response(JSON.stringify({ id: "cat-1" }), { status: 201 });
      }
      if (s.endsWith("/guilds/999000111/channels")) {
        return new Response(JSON.stringify({ id: "ch-101" }), { status: 201 });
      }
      if (s.endsWith("/channels/ch-101/invites")) {
        return new Response(JSON.stringify({ code: "HustlyDemo2026" }), {
          status: 200,
        });
      }
      if (s.endsWith("/channels/ch-101/webhooks")) {
        return new Response(
          JSON.stringify({ id: "wh-1", token: "tok-demo" }),
          { status: 200 },
        );
      }
      if (s.includes("/api/webhooks/wh-1/tok-demo")) {
        return new Response(null, { status: 204 });
      }
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;

    const result = await provisionContestDiscordChannelsWithBot(
      {
        contestName: "AI Challenge 2026",
        channels: [
          {
            name: "#Thông Báo Chính Thức",
            description: "Kênh thông báo từ BTC",
          },
        ],
        announcementText: "Chào mừng đến với AI Challenge 2026!",
      },
      {
        DISCORD_BOT_TOKEN: "demo-bot-token-for-unit-test",
        DISCORD_GUILD_ID: "999000111",
      },
      mockFetch,
    );

    expect(result.botConfigured).toBe(true);
    expect(result.categoryId).toBe("cat-1");
    expect(result.channels).toHaveLength(1);
    expect(result.channels[0].createdByBot).toBe(true);
    expect(result.channels[0].name).toBe("#thong-bao-chinh-thuc");
    expect(result.channels[0].inviteUrl).toBe("https://discord.gg/HustlyDemo2026");
    expect(result.channels[0].webhookUrl).toBe(
      "https://discord.com/api/webhooks/wh-1/tok-demo",
    );
    expect(calls.some((u) => u.includes("/api/webhooks/wh-1/tok-demo"))).toBe(true);
  });
});
