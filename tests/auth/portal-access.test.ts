import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { demoUsers } from "../../src/domain/demo-users";
import { signSession } from "../../src/server/auth/session";
const state = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (state.token ? { value: state.token } : undefined),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));
import { requirePortal } from "../../src/server/auth/auth";
const secret = "test-portal-session-secret-at-least-32-characters";
beforeEach(() => {
  state.token = undefined;
  vi.stubEnv("SESSION_SECRET", secret);
});
afterEach(() => vi.unstubAllEnvs());
describe("Chặn sai khu vực trước khi đọc dữ liệu", () => {
  it("chưa đăng nhập chuyển đúng trang login của vai trò", async () => {
    await expect(requirePortal("OPERATOR")).rejects.toThrow(
      "REDIRECT:/operator/login",
    );
    await expect(requirePortal("PARTICIPANT")).rejects.toThrow(
      "REDIRECT:/participant/login",
    );
  });
  it("Participant không vào được portal BTC", async () => {
    state.token = signSession(demoUsers[0].id, secret);
    await expect(requirePortal("OPERATOR")).rejects.toThrow(
      "REDIRECT:/participant",
    );
    await expect(requirePortal("APPROVER")).rejects.toThrow(
      "REDIRECT:/participant",
    );
  });
  it("Operator không vào portal Approver; đúng role đi tiếp", async () => {
    state.token = signSession(demoUsers[1].id, secret);
    await expect(requirePortal("APPROVER")).rejects.toThrow(
      "REDIRECT:/operator",
    );
    await expect(requirePortal("OPERATOR")).resolves.toEqual(demoUsers[1]);
  });
});
