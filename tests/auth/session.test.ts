import { createHmac } from "node:crypto";
import { afterEach, describe, it, expect, vi } from "vitest";
import {
  signSession,
  readSession,
  SESSION_TTL,
  sessionSecret,
} from "../../src/server/auth/session";
import { demoUsers } from "../../src/domain/demo-users";
import { sameOrigin } from "../../src/server/http/http";
import { questionSchema } from "../../src/domain/question";
afterEach(() => vi.unstubAllEnvs());
const secret = "test-only-session-secret-32-characters";
describe("Session và đầu vào", () => {
  it("chỉ lấy danh tính từ tài khoản server", () => {
    const token = signSession(demoUsers[0].id, secret, 100000);
    expect(readSession(token, secret, 101000)).toEqual(demoUsers[0]);
    expect(readSession(signSession("unknown", secret), secret)).toBeNull();
  });
  it("từ chối token giả, khác secret và hết hạn", () => {
    const token = signSession(demoUsers[0].id, secret, 100000);
    expect(readSession(token + "broken", secret, 100001)).toBeNull();
    expect(readSession(token, "another-secret", 100001)).toBeNull();
    expect(readSession(token, secret, 100000 + SESSION_TTL * 1000)).toBeNull();
    expect(readSession("bad.token.extra", secret)).toBeNull();
  });
  it("vô hiệu session chọn vai không mật khẩu trước đây", () => {
    const payload = Buffer.from(
      JSON.stringify({
        sub: demoUsers[2].id,
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    ).toString("base64url");
    const token =
      payload +
      "." +
      createHmac("sha256", secret).update(payload).digest("base64url");
    expect(readSession(token, secret)).toBeNull();
  });
  it("production không dùng secret tạm", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_SECRET", "");
    expect(() => sessionSecret()).toThrow("SESSION_NOT_CONFIGURED");
  });
  it("local không cần cấu hình dịch vụ", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SESSION_SECRET", "");
    expect(sessionSecret()).toBe(sessionSecret());
    expect(sessionSecret().length).toBeGreaterThanOrEqual(32);
  });
  it("chặn mutation từ origin khác hoặc thiếu origin", () => {
    expect(() =>
      sameOrigin(
        new Request("http://localhost/api/cases", {
          headers: { origin: "https://evil.example" },
        }),
      ),
    ).toThrow();
    expect(() =>
      sameOrigin(new Request("http://localhost/api/cases")),
    ).toThrow();
    expect(() =>
      sameOrigin(
        new Request("http://localhost/api/cases", {
          headers: { origin: "http://localhost" },
        }),
      ),
    ).not.toThrow();
  });
  it("dùng Host thực khi Next chuẩn hóa request URL nội bộ", () => {
    expect(() =>
      sameOrigin(
        new Request("http://localhost:3100/api/cases", {
          headers: { host: "127.0.0.1:3100", origin: "http://127.0.0.1:3100" },
        }),
      ),
    ).not.toThrow();
  });
  it("đòi xác nhận dữ liệu và giới hạn câu hỏi", () => {
    expect(
      questionSchema.safeParse({ question: "   ", consent: true }).success,
    ).toBe(false);
    expect(
      questionSchema.safeParse({ question: "a".repeat(4001), consent: true })
        .success,
    ).toBe(false);
    expect(
      questionSchema.safeParse({
        question: "Câu hỏi giả lập hợp lệ",
        consent: false,
      }).success,
    ).toBe(false);
    expect(
      questionSchema.parse({
        question: "  Câu hỏi giả lập hợp lệ  ",
        consent: true,
      }).question,
    ).toBe("Câu hỏi giả lập hợp lệ");
  });
});
