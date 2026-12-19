import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoUsers } from "../../src/domain/demo-users";
import { readSession } from "../../src/server/auth/session";
import { resetRateLimits } from "../../src/server/http/rate-limit";

const mocks = vi.hoisted(() => ({ set: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: mocks.set }),
}));

import { POST } from "../../src/app/api/auth/demo/route";

const SECRET = "test-demo-quick-login-secret-32-chars!!";

const makeRequest = (body: unknown, origin = "http://localhost", ip = "127.0.0.1") =>
  new Request("http://localhost/api/auth/demo", {
    method: "POST",
    headers: { Origin: origin, "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  vi.resetAllMocks();
  resetRateLimits();
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("ALLOW_DEMO_QUICK_LOGIN", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Vào nhanh 1 chạm tài khoản demo (POST /api/auth/demo)", () => {
  for (const [index, path] of [
    [0, "/participant"],
    [1, "/operator"],
    [2, "/approver"],
  ] as const) {
    it(`cấp cookie HMAC hợp lệ và chuyển thẳng vào ${path}`, async () => {
      const target = demoUsers[index];
      const res = await POST(makeRequest({ role: target.role }));
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.redirect).toBe(path);
      expect(data.user).toEqual(target);

      const token = mocks.set.mock.calls[0][1] as string;
      expect(readSession(token, SECRET)).toEqual(target);
    });
  }

  it("chặn vai trò không hợp lệ (400) và origin lạ (403)", async () => {
    expect((await POST(makeRequest({ role: "SUPERADMIN" }))).status).toBe(400);
    expect(
      (await POST(makeRequest({ role: "OPERATOR" }, "https://evil.example")))
        .status,
    ).toBe(403);
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("tắt được bằng ALLOW_DEMO_QUICK_LOGIN=false (403)", async () => {
    vi.stubEnv("ALLOW_DEMO_QUICK_LOGIN", "false");
    expect((await POST(makeRequest({ role: "APPROVER" }))).status).toBe(403);
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("giới hạn tần suất gọi quá nhanh (429)", async () => {
    for (let i = 0; i < 30; i++) {
      expect(
        (await POST(makeRequest({ role: "PARTICIPANT" }, "http://localhost", "203.0.113.5")))
          .status,
      ).toBe(200);
    }
    const blocked = await POST(
      makeRequest({ role: "PARTICIPANT" }, "http://localhost", "203.0.113.5"),
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
  });
});
