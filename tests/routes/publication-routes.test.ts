import { beforeEach, describe, it, expect, vi } from "vitest";
import { demoUsers } from "../../src/domain/demo-users";
const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  publishProposal: vi.fn(),
  deliverRevision: vi.fn(),
  startCorrection: vi.fn(),
}));
vi.mock("../../src/server/auth/auth", () => ({ currentUser: mocks.currentUser }));
vi.mock("../../src/server/services/publish", () => ({
  publishProposal: mocks.publishProposal,
  deliverRevision: mocks.deliverRevision,
  startCorrection: mocks.startCorrection,
}));
import { POST as publish } from "../../src/app/api/proposals/[id]/publish/route";
import { POST as retry } from "../../src/app/api/deliveries/[id]/retry/route";
import { POST as correction } from "../../src/app/api/cases/[id]/correction/route";
import { publishSchema } from "../../src/domain/publication";
const params = { params: Promise.resolve({ id: demoUsers[0].id }) };
const req = (body: unknown = {}) =>
  new Request("http://localhost/api/test", {
    method: "POST",
    headers: { Origin: "http://localhost" },
    body: JSON.stringify(body),
  });
beforeEach(() => vi.resetAllMocks());
describe("API phát hành và gửi lại", () => {
  it("chưa đăng nhập nhận 401", async () => {
    mocks.currentUser.mockResolvedValue(null);
    for (const action of [publish, retry, correction])
      expect((await action(req(), params)).status).toBe(401);
  });
  it("Participant và Operator không phát hành hoặc gửi Discord", async () => {
    for (const user of [demoUsers[0], demoUsers[1]]) {
      mocks.currentUser.mockResolvedValue(user);
      for (const action of [publish, retry])
        expect((await action(req({ role: "APPROVER" }), params)).status).toBe(
          403,
        );
    }
    expect(mocks.publishProposal).not.toHaveBeenCalled();
    expect(mocks.deliverRevision).not.toHaveBeenCalled();
  });
  it("Approver cần xác nhận công khai; dùng danh tính từ session", async () => {
    mocks.currentUser.mockResolvedValue(demoUsers[2]);
    mocks.publishProposal.mockImplementation(async (_a, _id, body) =>
      publishSchema.parse(body),
    );
    expect((await publish(req({}), params)).status).toBe(400);
    expect((await publish(req({ confirmPublic: true }), params)).status).toBe(
      201,
    );
    expect(mocks.publishProposal).toHaveBeenLastCalledWith(
      demoUsers[2],
      demoUsers[0].id,
      { confirmPublic: true },
    );
  });
  it("Operator mở đính chính; Approver không sửa workflow thay Operator", async () => {
    mocks.currentUser.mockResolvedValue(demoUsers[2]);
    expect((await correction(req(), params)).status).toBe(403);
    mocks.currentUser.mockResolvedValue(demoUsers[1]);
    mocks.startCorrection.mockResolvedValue({ id: demoUsers[0].id });
    expect((await correction(req(), params)).status).toBe(201);
  });
});
