import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoUsers } from "../../src/domain/demo-users";

const mocks = vi.hoisted(() => ({
  authenticate: vi.fn(),
  setCookie: vi.fn(),
  currentUser: vi.fn(),
  createCase: vi.fn(),
  listCases: vi.fn(),
}));

vi.mock("../../src/server/auth/credentials", () => ({
  authenticate: mocks.authenticate,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: mocks.setCookie }),
}));
vi.mock("../../src/server/auth/auth", () => ({
  currentUser: mocks.currentUser,
}));
vi.mock("../../src/server/services/cases", () => ({
  createCase: mocks.createCase,
  listCases: mocks.listCases,
}));

import {
  checkRateLimit,
  clientAddress,
  resetRateLimits,
} from "../../src/server/http/rate-limit";
import { POST as loginPost } from "../../src/app/api/auth/login/route";
import { POST as casesPost } from "../../src/app/api/cases/route";

beforeEach(() => {
  vi.resetAllMocks();
  resetRateLimits();
  for (const r of ["PARTICIPANT", "OPERATOR", "APPROVER"])
    vi.stubEnv(`DEMO_${r}_PASSWORD_HASH`, "configured-test-hash");
  vi.stubEnv("SESSION_SECRET", "test-secret-at-least-32-characters-long");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Bộ giới hạn tần suất (rate-limit)", () => {
  it("trích xuất đúng địa chỉ IP từ x-forwarded-for, x-real-ip hoặc unknown", () => {
    expect(
      clientAddress(
        new Request("http://localhost", {
          headers: { "x-forwarded-for": " 203.0.113.10 , 10.0.0.1 " },
        }),
      ),
    ).toBe("203.0.113.10");

    expect(
      clientAddress(
        new Request("http://localhost", {
          headers: { "x-real-ip": " 198.51.100.42 " },
        }),
      ),
    ).toBe("198.51.100.42");

    expect(
      clientAddress(
        new Request("http://localhost", {
          headers: { "x-forwarded-for": "   ", "x-real-ip": "" },
        }),
      ),
    ).toBe("unknown");

    expect(clientAddress(new Request("http://localhost"))).toBe("unknown");
  });

  it("chặn khi vượt ngưỡng trong cửa sổ cố định và mở lại sau khi hết hạn", () => {
    const windowMs = 60_000;
    const first = checkRateLimit("ip-a", { limit: 2, windowMs, now: 1_000 });
    expect(first).toEqual({
      allowed: true,
      remaining: 1,
      retryAfterSeconds: 0,
    });

    const second = checkRateLimit("ip-a", { limit: 2, windowMs, now: 2_000 });
    expect(second).toEqual({
      allowed: true,
      remaining: 0,
      retryAfterSeconds: 0,
    });

    const blocked = checkRateLimit("ip-a", { limit: 2, windowMs, now: 11_500 });
    expect(blocked).toEqual({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 50,
    });

    // Independent key is unaffected
    const otherKey = checkRateLimit("ip-b", { limit: 2, windowMs, now: 11_500 });
    expect(otherKey.allowed).toBe(true);
    expect(otherKey.remaining).toBe(1);

    // After window resets (resetAt = 61_000)
    const afterReset = checkRateLimit("ip-a", {
      limit: 2,
      windowMs,
      now: 61_000,
    });
    expect(afterReset).toEqual({
      allowed: true,
      remaining: 1,
      retryAfterSeconds: 0,
    });
  });

  it("dọn dẹp mục hết hạn khi map vượt quá 500 khóa và resetRateLimits xóa sạch trạng thái", () => {
    for (let i = 0; i < 510; i++) {
      checkRateLimit(`expired-${i}`, { limit: 1, windowMs: 1_000, now: 0 });
    }
    // Triggers pruneExpired at now = 2_000
    const fresh = checkRateLimit("fresh-key", {
      limit: 1,
      windowMs: 10_000,
      now: 2_000,
    });
    expect(fresh.allowed).toBe(true);
    // Previously expired key can be used again cleanly
    expect(
      checkRateLimit("expired-0", { limit: 1, windowMs: 10_000, now: 2_000 })
        .allowed,
    ).toBe(true);

    // Blocked before reset, allowed after resetRateLimits()
    expect(
      checkRateLimit("fresh-key", { limit: 1, windowMs: 10_000, now: 3_000 })
        .allowed,
    ).toBe(false);
    resetRateLimits();
    expect(
      checkRateLimit("fresh-key", { limit: 1, windowMs: 10_000, now: 3_000 })
        .allowed,
    ).toBe(true);
  });

  it("POST /api/auth/login trả về 429 kèm Retry-After sau 20 lần thử từ cùng một IP", async () => {
    mocks.authenticate.mockResolvedValue(null);
    const makeReq = (ip: string, origin = "http://localhost") =>
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { Origin: origin, "x-forwarded-for": ip },
        body: JSON.stringify({ username: "operator", password: "wrong" }),
      });

    // Wrong origin is rejected with 403 before rate limit is consumed
    expect((await loginPost(makeReq("203.0.113.1", "http://evil.test"))).status).toBe(
      403,
    );

    for (let i = 0; i < 20; i++) {
      expect((await loginPost(makeReq("203.0.113.1"))).status).toBe(401);
    }

    const throttled = await loginPost(makeReq("203.0.113.1"));
    expect(throttled.status).toBe(429);
    expect(Number(throttled.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(await throttled.json()).toEqual({
      error: "Quá nhiều lần thử đăng nhập. Vui lòng thử lại sau ít phút.",
    });

    // Different IP is still allowed
    expect((await loginPost(makeReq("203.0.113.2"))).status).toBe(401);
  });

  it("POST /api/cases trả về 429 kèm Retry-After sau 15 yêu cầu từ cùng thí sinh và IP", async () => {
    const participant = demoUsers[0];
    mocks.currentUser.mockResolvedValue(participant);
    mocks.createCase.mockResolvedValue({ id: "case-1" });

    const makeReq = (ip: string) =>
      new Request("http://localhost/api/cases", {
        method: "POST",
        headers: {
          Origin: "http://localhost",
          "Content-Type": "application/json",
          "x-forwarded-for": ip,
        },
        body: JSON.stringify({
          question: "Hạn nộp bài là khi nào?",
          consent: true,
        }),
      });

    // Unauthenticated & wrong-role requests do not consume participant quota
    mocks.currentUser.mockResolvedValueOnce(null);
    expect((await casesPost(makeReq("198.51.100.1"))).status).toBe(401);
    mocks.currentUser.mockResolvedValueOnce(demoUsers[1]);
    expect((await casesPost(makeReq("198.51.100.1"))).status).toBe(403);

    for (let i = 0; i < 15; i++) {
      expect((await casesPost(makeReq("198.51.100.1"))).status).toBe(201);
    }

    const throttled = await casesPost(makeReq("198.51.100.1"));
    expect(throttled.status).toBe(429);
    expect(Number(throttled.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(await throttled.json()).toEqual({
      error: "Bạn đang gửi quá nhiều câu hỏi liên tiếp. Vui lòng chờ ít phút.",
    });

    // Different IP for same actor still succeeds
    expect((await casesPost(makeReq("198.51.100.2"))).status).toBe(201);
  });
});
