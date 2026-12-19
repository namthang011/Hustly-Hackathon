import { afterEach, describe, it, expect, vi } from "vitest";
import { hashPassword, verifyPassword } from "../../src/server/auth/password";
import { authenticate } from "../../src/server/auth/credentials";
import { demoUsers } from "../../src/domain/demo-users";
afterEach(() => vi.unstubAllEnvs());
describe("Mật khẩu tài khoản test", () => {
  it("mỗi hash có salt riêng; kiểm mật khẩu và từ chối hash lỗi", async () => {
    const a = hashPassword("unit-test-password");
    const b = hashPassword("unit-test-password");
    expect(a).not.toBe(b);
    expect(a).not.toContain("unit-test-password");
    expect(await verifyPassword("unit-test-password", a)).toBe(true);
    expect(await verifyPassword("wrong", a)).toBe(false);
    expect(await verifyPassword("test", "malformed")).toBe(false);
  });
  it("xác định role từ account server, không từ tên role nhập tùy ý", async () => {
    vi.stubEnv(
      "DEMO_OPERATOR_PASSWORD_HASH",
      hashPassword("operator-unit-test-password"),
    );
    expect(
      await authenticate("  OPERATOR  ", "operator-unit-test-password"),
    ).toEqual(demoUsers[1]);
    expect(
      await authenticate("approver", "operator-unit-test-password"),
    ).toBeNull();
    expect(await authenticate("operator", "wrong")).toBeNull();
    expect(
      await authenticate("unknown", "operator-unit-test-password"),
    ).toBeNull();
  });
});
