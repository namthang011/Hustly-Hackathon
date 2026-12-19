import { describe, expect, it } from "vitest";
import {
  createDiscordChannel,
  discordChannelInputSchema,
  toSafeDiscordChannel,
} from "../../src/server/services/discord-channels";

describe("Quản lý kênh Discord cho Thí sinh và BTC", () => {
  it("không bao giờ làm lộ raw webhookUrl ra ngoài SafeDiscordChannel", () => {
    const safe = toSafeDiscordChannel({
      id: "40000000-0000-4000-8000-000000000001",
      name: "#thong-bao-chinh-thuc",
      category: "Thông báo BTC",
      description: "Kênh thông báo chính thức cho thí sinh.",
      inviteUrl: "https://discord.gg/hustly-demo",
      webhookUrl: "https://discord.com/api/webhooks/123456/secret-token-sample",
      autoAnnounce: true,
      active: true,
      lastStatus: "SENT",
      lastSentAt: new Date("2026-12-19T06:00:00Z"),
      createdAt: new Date("2026-12-19T05:00:00Z"),
    });

    expect(safe.hasWebhook).toBe(true);
    expect("webhookUrl" in safe).toBe(false);
    expect(JSON.stringify(safe)).not.toContain("secret-token-sample");
  });

  it("chỉ chấp nhận inviteUrl và webhookUrl hợp lệ của Discord", () => {
    const ok = discordChannelInputSchema.safeParse({
      name: "thong-bao",
      category: "Thông báo",
      description: "Kênh thông báo cuộc thi chính thức",
      inviteUrl: "https://discord.gg/hustly",
      webhookUrl: "",
    });
    expect(ok.success).toBe(true);

    const badInvite = discordChannelInputSchema.safeParse({
      name: "bad",
      category: "Thông báo",
      description: "Kênh sai domain",
      inviteUrl: "https://evil.example/phish",
    });
    expect(badInvite.success).toBe(false);

    const badWebhook = discordChannelInputSchema.safeParse({
      name: "bad-hook",
      category: "Thông báo",
      description: "Webhook sai domain",
      inviteUrl: "https://discord.gg/hustly",
      webhookUrl: "https://evil.example/api/webhooks/1/2",
    });
    expect(badWebhook.success).toBe(false);
  });

  it("chặn Thí sinh tạo kênh Discord (403)", async () => {
    await expect(
      createDiscordChannel(
        { id: "10000000-0000-4000-8000-000000000001", role: "PARTICIPANT" },
        {
          name: "#hack",
          category: "Test",
          description: "Thử tạo kênh trái phép",
          inviteUrl: "https://discord.gg/test",
        },
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
});
