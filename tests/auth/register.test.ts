import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerAccountSchema } from "../../src/domain/account";
import { readSession, signSession } from "../../src/server/auth/session";
import { resetRateLimits } from "../../src/server/http/rate-limit";
import { HttpError } from "../../src/server/http/http";

const mocks = vi.hoisted(() => ({
  registerTestAccount: vi.fn(),
  set: vi.fn(),
}));

vi.mock("../../src/server/auth/credentials", () => ({
  registerTestAccount: mocks.registerTestAccount,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: mocks.set }),
}));

import { POST } from "../../src/app/api/auth/register/route";

const makeRequest = (body: unknown, ip = "127.0.0.1") =>
  new Request("http://localhost/api/auth/register", {
    method: "POST",
    headers: {
      Origin: "http://localhost",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  vi.resetAllMocks();
  resetRateLimits();
  vi.stubEnv("SESSION_SECRET", "test-secret-at-least-32-characters-long");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Tự tạo tài khoản test mới", () => {
  it("chặn username mặc định, mật khẩu ngắn và thiếu xác nhận test", () => {
    expect(
      registerAccountSchema.safeParse({
        username: "approver",
        name: "Người thử",
        role: "APPROVER",
        password: "password123",
        confirmTestOnly: true,
      }).success,
    ).toBe(false);

    expect(
      registerAccountSchema.safeParse({
        username: "tester01",
        name: "Người thử",
        role: "OPERATOR",
        password: "short",
        confirmTestOnly: true,
      }).success,
    ).toBe(false);

    expect(
      registerAccountSchema.safeParse({
        username: "tester01",
        name: "Người thử",
        role: "PARTICIPANT",
        password: "password123",
        confirmTestOnly: false,
      }).success,
    ).toBe(false);

    const valid = registerAccountSchema.parse({
      username: "  Tester.01 ",
      name: "  Thí sinh test 01  ",
      role: "PARTICIPANT",
      password: "password123",
      confirmTestOnly: true,
    });
    expect(valid.username).toBe("tester.01");
    expect(valid.name).toBe("Thí sinh test 01");
  });

  it("tạo tài khoản thành công, đặt session cookie và trả về redirect đúng portal", async () => {
    const customId = "30000000-0000-4000-8000-000000000099";
    mocks.registerTestAccount.mockResolvedValue({
      id: customId,
      username: "tester01",
      name: "Operator test 01",
      role: "OPERATOR",
    });

    const response = await POST(
      makeRequest({
        username: "tester01",
        name: "Operator test 01",
        role: "OPERATOR",
        password: "password123",
        confirmTestOnly: true,
      }),
    );

    expect(response.status).toBe(201);
    const data = await response.json();
    expect(data.redirect).toBe("/operator");
    expect(data.user.username).toBe("tester01");
    expect(mocks.set).toHaveBeenCalledWith(
      "liveops_session",
      expect.any(String),
      expect.objectContaining({ httpOnly: true, sameSite: "lax" }),
    );

    const signedToken = mocks.set.mock.calls[0][1] as string;
    const restored = readSession(
      signedToken,
      "test-secret-at-least-32-characters-long",
    );
    expect(restored).toEqual({
      id: customId,
      role: "OPERATOR",
      name: "Operator test 01",
    });
  });

  it("trả 409 khi trùng username và 403 khi chức năng đăng ký bị tắt", async () => {
    mocks.registerTestAccount.mockRejectedValue(
      new HttpError(409, "Tên đăng nhập đã được sử dụng. Hãy chọn tên khác."),
    );
    expect((await POST(makeRequest({ username: "dup01" }))).status).toBe(409);

    mocks.registerTestAccount.mockRejectedValue(
      new HttpError(403, "Chức năng tự tạo tài khoản test đang tạm tắt."),
    );
    expect((await POST(makeRequest({ username: "off01" }))).status).toBe(403);
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("giới hạn tần suất đăng ký (429) để tránh spam tạo tài khoản", async () => {
    mocks.registerTestAccount.mockResolvedValue({
      id: "30000000-0000-4000-8000-000000000098",
      username: "tester",
      name: "Tester",
      role: "PARTICIPANT",
    });
    for (let i = 0; i < 10; i++) {
      expect((await POST(makeRequest({ i }, "198.51.100.7"))).status).toBe(201);
    }
    const blocked = await POST(makeRequest({ i: 10 }, "198.51.100.7"));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
  });

  it("readSession chỉ chấp nhận custom account có UUID + role hợp lệ đã ký HMAC", () => {
    const secret = "test-secret-at-least-32-characters-long";
    const validId = "40000000-0000-4000-8000-000000000001";
    const validToken = signSession(validId, secret, 100000, {
      role: "APPROVER",
      name: "Approver tự tạo",
    });
    expect(readSession(validToken, secret, 100500)).toEqual({
      id: validId,
      role: "APPROVER",
      name: "Approver tự tạo",
    });

    const invalidIdToken = signSession("not-a-uuid", secret, 100000, {
      role: "APPROVER",
      name: "Fake",
    });
    expect(readSession(invalidIdToken, secret, 100500)).toBeNull();
  });
});
