import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isEmailConfigured,
  parseEmailRecipients,
  sendEmailNotification,
} from "../../src/server/services/email";
import {
  dispatchNotificationChannel,
  plannedNotificationChannels,
} from "../../src/server/services/notification-coordinator";

beforeEach(() => {
  vi.stubEnv("APP_URL", "https://hustly-liveops-demo.vercel.app");
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("EMAIL_FROM", "");
  vi.stubEnv("EMAIL_NOTIFY_TO", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Agent điều phối thông báo Email (Resend API)", () => {
  it("tách và lọc tối đa 10 email nhận hợp lệ, bỏ trùng lặp", () => {
    expect(
      parseEmailRecipients("a@example.com, invalid, B@example.com , a@example.com"),
    ).toEqual(["a@example.com", "B@example.com"]);
    expect(isEmailConfigured()).toBe(false);
    expect(plannedNotificationChannels()).toEqual(["DISCORD"]);

    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("EMAIL_NOTIFY_TO", "team@example.com");
    expect(isEmailConfigured()).toBe(true);
    expect(plannedNotificationChannels()).toEqual(["DISCORD", "EMAIL"]);
  });

  it("trả mã lỗi rõ ràng khi chưa cấu hình hoặc thiếu người nhận", async () => {
    expect(
      await sendEmailNotification({
        caseId: "case-1",
        revisionNo: 1,
        content: "Nội dung duyệt",
      }),
    ).toEqual({ status: "FAILED", error: "EMAIL_NOT_CONFIGURED" });

    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("EMAIL_NOTIFY_TO", "not-an-email");
    expect(
      await sendEmailNotification({
        caseId: "case-1",
        revisionNo: 1,
        content: "Nội dung duyệt",
      }),
    ).toEqual({ status: "FAILED", error: "EMAIL_RECIPIENTS_INVALID" });
  });

  it("gửi email qua Resend API kèm link nguồn chuẩn và escape HTML", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("EMAIL_NOTIFY_TO", "team@example.com");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ id: "em_1" }), { status: 200 }));

    const result = await dispatchNotificationChannel("EMAIL", {
      caseId: "case-1",
      revisionNo: 2,
      outcome: "GRANT",
      content: "Chấp thuận <script>alert(1)</script>",
    });

    expect(result).toEqual({ status: "SENT", error: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    const body = JSON.parse(String(init?.body));
    expect(body.to).toEqual(["team@example.com"]);
    expect(body.subject).toContain("Revision 2");
    expect(body.text).toContain(
      "https://hustly-liveops-demo.vercel.app/official/case-1?revision=2",
    );
    expect(body.html).not.toContain("<script>");
    expect(body.html).toContain("&lt;script&gt;");
  });

  it("xử lý lỗi 429, 5xx và kênh không hỗ trợ mà không làm sập luồng phát hành", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("EMAIL_NOTIFY_TO", "team@example.com");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("rate limit", { status: 429 }),
    );
    expect(
      await sendEmailNotification({ caseId: "c", revisionNo: 1, content: "ok" }),
    ).toEqual({ status: "FAILED", error: "EMAIL_RATE_LIMITED" });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("server error", { status: 502 }),
    );
    expect(
      await sendEmailNotification({ caseId: "c", revisionNo: 1, content: "ok" }),
    ).toEqual({ status: "FAILED", error: "EMAIL_HTTP_502" });

    expect(
      await dispatchNotificationChannel("SMS", {
        caseId: "c",
        revisionNo: 1,
        content: "ok",
      }),
    ).toEqual({ status: "FAILED", error: "CHANNEL_UNSUPPORTED" });
  });
});
