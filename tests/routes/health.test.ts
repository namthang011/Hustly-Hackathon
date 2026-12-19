import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  execute: vi.fn(),
}));

vi.mock("../../src/server/db/client", () => ({
  getDb: mocks.getDb,
}));

import { GET } from "../../src/app/api/health/route";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getDb.mockReturnValue({ execute: mocks.execute });
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("GEMINI_MODEL", "");
  vi.stubEnv("DISCORD_WEBHOOK_URL", "");
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("EMAIL_NOTIFY_TO", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/health", () => {
  it("trả 200 với database=not_configured khi chưa cấu hình DATABASE_URL", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      status: "ok",
      database: "not_configured",
      aiConfigured: false,
      discordConfigured: false,
      emailConfigured: false,
    });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("phản ánh trạng thái cấu hình AI và Discord", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("DISCORD_WEBHOOK_URL", "https://example.invalid/webhook");

    let res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      status: "ok",
      database: "not_configured",
      aiConfigured: false,
      discordConfigured: true,
      emailConfigured: false,
    });

    vi.stubEnv("GEMINI_MODEL", "gemini-2.5-flash");
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("EMAIL_NOTIFY_TO", "demo@example.com");
    res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      status: "ok",
      database: "not_configured",
      aiConfigured: true,
      discordConfigured: true,
      emailConfigured: true,
    });
  });

  it("trả 200 với database=ok khi truy vấn SELECT 1 thành công", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost:5432/hustly");
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-2.5-flash");
    mocks.execute.mockResolvedValueOnce([{ "?column?": 1 }]);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      status: "ok",
      database: "ok",
      aiConfigured: true,
      discordConfigured: false,
      emailConfigured: false,
    });
    expect(mocks.getDb).toHaveBeenCalledTimes(1);
    expect(mocks.execute).toHaveBeenCalledTimes(1);
  });

  it("trả 503 degraded khi DB lỗi và không rò rỉ chuỗi kết nối hay stack trace", async () => {
    const fakeSecret = "super-secret-db-password-123";
    vi.stubEnv(
      "DATABASE_URL",
      `postgresql://hustly:${fakeSecret}@db.internal:5432/hustly`,
    );
    mocks.execute.mockRejectedValueOnce(
      new Error(
        `connect ECONNREFUSED postgresql://hustly:${fakeSecret}@db.internal:5432/hustly`,
      ),
    );

    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const rawBody = await res.text();
    expect(rawBody).not.toContain(fakeSecret);
    expect(rawBody).not.toContain("ECONNREFUSED");
    expect(rawBody).not.toContain("db.internal");
    expect(rawBody).not.toContain("postgresql://");
    expect(JSON.parse(rawBody)).toEqual({
      status: "degraded",
      database: "unavailable",
      aiConfigured: false,
      discordConfigured: false,
      emailConfigured: false,
    });
  });
});
