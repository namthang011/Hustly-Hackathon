import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { sendDiscord, officialUrl } from "../../src/server/services/discord";
import {
  canRetryDelivery,
  MAX_DELIVERY_ATTEMPTS,
  publishSchema,
} from "../../src/domain/publication";
const fetchMock = vi.fn();
const input = {
  caseId: "case",
  revisionNo: 2,
  content: "@everyone Nội dung đã duyệt",
};
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("APP_URL", "https://demo.example");
  vi.stubEnv(
    "DISCORD_WEBHOOK_URL",
    "https://discord.com/api/webhooks/123/test-token",
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
describe("Discord adapter", () => {
  it("chỉ gửi nội dung công bố và link revision, tắt mention và chờ xác nhận", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    expect(await sendDiscord(input)).toEqual({ status: "SENT", error: null });
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("wait=true");
    const body = JSON.parse(options.body);
    expect(body.allowed_mentions).toEqual({ parse: [] });
    expect(body.content).toContain(
      "https://demo.example/official/case?revision=2",
    );
    expect(body.embeds[0].description).toBe(input.content);
    expect(options.redirect).toBe("error");
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });
  it("webhook thiếu hoặc sai không gọi mạng", async () => {
    for (const value of [
      "",
      "http://discord.com/api/webhooks/123/token",
      "https://evil.example/api/webhooks/123/token",
      "https://discord.com.evil.example/api/webhooks/123/token",
    ]) {
      vi.stubEnv("DISCORD_WEBHOOK_URL", value);
      expect((await sendDiscord(input)).status).toBe("FAILED");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("không lộ webhook/token hoặc response body vào lỗi", async () => {
    fetchMock.mockResolvedValue(
      new Response("private-token-response", { status: 400 }),
    );
    expect(await sendDiscord(input)).toEqual({
      status: "FAILED",
      error: "DISCORD_HTTP_400",
    });
    fetchMock.mockRejectedValue(
      new Error("https://discord.com/api/webhooks/private-token"),
    );
    expect(await sendDiscord(input)).toEqual({
      status: "FAILED",
      error: "DISCORD_NETWORK_ERROR",
    });
  });
  it("429 và timeout được báo rõ, không tự gửi lặp", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 429 }));
    expect((await sendDiscord(input)).error).toBe("DISCORD_RATE_LIMITED");
    fetchMock.mockRejectedValueOnce(
      new DOMException("timeout", "TimeoutError"),
    );
    expect((await sendDiscord(input)).error).toBe("DISCORD_TIMEOUT");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("APP_URL phải là origin an toàn và không chứa credentials", async () => {
    vi.stubEnv("APP_URL", "");
    expect((await sendDiscord(input)).error).toBe("APP_URL_NOT_CONFIGURED");
    vi.stubEnv("APP_URL", "https://user:password@example.com");
    expect(() => officialUrl("case", 1)).toThrow("APP_URL_INVALID");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("giới hạn payload và số lần gửi; phải xác nhận công khai", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    await sendDiscord({ ...input, content: "a".repeat(9000) });
    expect(
      JSON.parse(fetchMock.mock.calls[0][1].body).embeds[0].description.length,
    ).toBe(800);
    expect(canRetryDelivery("FAILED", MAX_DELIVERY_ATTEMPTS)).toBe(false);
    expect(canRetryDelivery("SENT", 1)).toBe(false);
    expect(canRetryDelivery("PENDING", 0)).toBe(true);
    expect(publishSchema.safeParse({ confirmPublic: false }).success).toBe(
      false,
    );
  });
});
