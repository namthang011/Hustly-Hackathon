import { beforeEach, describe, it, expect, vi } from "vitest";
import { demoUsers } from "../../src/domain/demo-users";
const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  verifyClaim: vi.fn(),
  createProposal: vi.fn(),
  decideProposal: vi.fn(),
}));
vi.mock("../../src/server/auth/auth", () => ({ currentUser: mocks.currentUser }));
vi.mock("../../src/server/services/workflow", () => ({
  verifyClaim: mocks.verifyClaim,
  createProposal: mocks.createProposal,
  decideProposal: mocks.decideProposal,
}));
import { POST as verify } from "../../src/app/api/cases/[id]/verify/route";
import { POST as propose } from "../../src/app/api/cases/[id]/proposals/route";
import { POST as decide } from "../../src/app/api/proposals/[id]/decision/route";
import { decisionSchema } from "../../src/domain/workflow";
const params = { params: Promise.resolve({ id: demoUsers[0].id }) };
function req(body: unknown = {}, origin = "http://localhost") {
  return new Request("http://localhost/api/test", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
beforeEach(() => vi.resetAllMocks());
describe("API workflow phân quyền", () => {
  it("chưa đăng nhập nhận 401", async () => {
    mocks.currentUser.mockResolvedValue(null);
    for (const handler of [verify, propose, decide])
      expect((await handler(req(), params)).status).toBe(401);
  });
  it("Participant không thao tác; Operator không duyệt; Approver không xác minh/đề xuất", async () => {
    mocks.currentUser.mockResolvedValue(demoUsers[0]);
    for (const handler of [verify, propose, decide])
      expect((await handler(req(), params)).status).toBe(403);
    mocks.currentUser.mockResolvedValue(demoUsers[1]);
    expect((await decide(req({ role: "APPROVER" }), params)).status).toBe(403);
    mocks.currentUser.mockResolvedValue(demoUsers[2]);
    for (const handler of [verify, propose])
      expect((await handler(req(), params)).status).toBe(403);
    expect(mocks.decideProposal).not.toHaveBeenCalled();
  });
  it("khác Origin bị chặn trước xử lý", async () => {
    expect((await decide(req({}, "https://evil.example"), params)).status).toBe(
      403,
    );
    expect(mocks.currentUser).not.toHaveBeenCalled();
  });
  it("truyền actor từ session, không dùng role từ client", async () => {
    mocks.currentUser.mockResolvedValue(demoUsers[1]);
    mocks.verifyClaim.mockResolvedValue({ id: "verified" });
    expect((await verify(req({ role: "APPROVER" }), params)).status).toBe(201);
    expect(mocks.verifyClaim).toHaveBeenCalledWith(
      demoUsers[1],
      demoUsers[0].id,
      { role: "APPROVER" },
    );
  });
  it("thiếu lý do trả 400 và lỗi dịch vụ trả 503", async () => {
    mocks.currentUser.mockResolvedValue(demoUsers[2]);
    mocks.decideProposal.mockImplementation(async (_a, _id, body) =>
      decisionSchema.parse(body),
    );
    expect(
      (await decide(req({ decision: "REJECT", reason: " " }), params)).status,
    ).toBe(400);
    mocks.decideProposal.mockRejectedValue(new Error("db offline"));
    expect(
      (
        await decide(
          req({ decision: "APPROVE", reason: "Căn cứ hợp lệ" }),
          params,
        )
      ).status,
    ).toBe(503);
  });
});
