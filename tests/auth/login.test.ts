import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { demoUsers } from "../../src/domain/demo-users";
const mocks = vi.hoisted(() => ({ authenticate: vi.fn(), set: vi.fn() }));
vi.mock("../../src/server/auth/credentials", () => ({
  authenticate: mocks.authenticate,
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: mocks.set }) }));
import { POST } from "../../src/app/api/auth/login/route";
import { resetRateLimits } from "../../src/server/http/rate-limit";
const req = (body: unknown) =>
  new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { Origin: "http://localhost" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.resetAllMocks();
  resetRateLimits();
  for (const r of ["PARTICIPANT", "OPERATOR", "APPROVER"])
    vi.stubEnv(`DEMO_${r}_PASSWORD_HASH`, "configured-test-hash");
  vi.stubEnv("SESSION_SECRET", "test-secret-at-least-32-characters-long");
});
afterEach(() => vi.unstubAllEnvs());
describe("Đăng nhập bằng tài khoản riêng", () => {
  it("không còn cho chọn userId để đăng nhập", async () => {
    expect((await POST(req({ userId: demoUsers[2].id }))).status).toBe(400);
    expect(mocks.authenticate).not.toHaveBeenCalled();
    expect(mocks.set).not.toHaveBeenCalled();
  });
  it("sai mật khẩu không tạo session", async () => {
    mocks.authenticate.mockResolvedValue(null);
    expect(
      (await POST(req({ username: "operator", password: "incorrect" }))).status,
    ).toBe(401);
    expect(mocks.set).not.toHaveBeenCalled();
  });
  it("không được nâng quyền bằng role hoặc portalRole từ client", async () => {
    mocks.authenticate.mockResolvedValue(demoUsers[0]);
    expect(
      (
        await POST(
          req({
            username: "participant",
            password: "test-password",
            portalRole: "APPROVER",
          }),
        )
      ).status,
    ).toBe(403);
    expect(mocks.set).not.toHaveBeenCalled();
    const r = await POST(
      req({
        username: "participant",
        password: "test-password",
        role: "APPROVER",
      }),
    );
    expect(await r.json()).toEqual({ redirect: "/participant" });
  });
  for (const [index, path] of [
    [0, "/participant"],
    [1, "/operator"],
    [2, "/approver"],
  ] as const) {
    it(`đăng nhập đúng tài khoản chuyển đến ${path}`, async () => {
      mocks.authenticate.mockResolvedValue(demoUsers[index]);
      const r = await POST(
        req({
          username: "test-user",
          password: "test-password",
          portalRole: demoUsers[index].role,
        }),
      );
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ redirect: path });
      expect(mocks.set).toHaveBeenCalledWith(
        "liveops_session",
        expect.any(String),
        expect.objectContaining({ httpOnly: true, sameSite: "lax" }),
      );
    });
  }
  it("chưa tạo credentials không mở lại đăng nhập không mật khẩu", async () => {
    vi.stubEnv("DEMO_APPROVER_PASSWORD_HASH", "");
    expect(
      (await POST(req({ username: "approver", password: "test-password" })))
        .status,
    ).toBe(503);
    expect(mocks.set).not.toHaveBeenCalled();
  });
  it("hỗ trợ x-forwarded-proto: https sau reverse proxy và bật cookie secure", async () => {
    mocks.authenticate.mockResolvedValue(demoUsers[0]);
    const proxied = new Request("http://demo.example.com/api/auth/login", {
      method: "POST",
      headers: {
        Host: "demo.example.com",
        Origin: "https://demo.example.com",
        "x-forwarded-proto": "https, http",
      },
      body: JSON.stringify({
        username: "participant",
        password: "test-password",
      }),
    });
    const r = await POST(proxied);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ redirect: "/participant" });
    expect(mocks.set).toHaveBeenCalledWith(
      "liveops_session",
      expect.any(String),
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        secure: true,
      }),
    );

    const invalidProto = new Request("http://demo.example.com/api/auth/login", {
      method: "POST",
      headers: {
        Host: "demo.example.com",
        Origin: "https://demo.example.com",
        "x-forwarded-proto": "javascript",
      },
      body: JSON.stringify({
        username: "participant",
        password: "test-password",
      }),
    });
    expect((await POST(invalidProto)).status).toBe(403);
  });
});
