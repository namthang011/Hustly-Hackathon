import { beforeEach, describe, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  createCase: vi.fn(),
  listCases: vi.fn(),
  caseDetail: vi.fn(),
}));
vi.mock("../../src/server/auth/auth", () => ({ currentUser: mocks.currentUser }));
vi.mock("../../src/server/services/cases", () => ({
  createCase: mocks.createCase,
  listCases: mocks.listCases,
  caseDetail: mocks.caseDetail,
}));
import { GET, POST } from "../../src/app/api/cases/route";
import { GET as detail } from "../../src/app/api/cases/[id]/route";
import { HttpError } from "../../src/server/http/http";
const actor = {
  id: "10000000-0000-4000-8000-000000000001",
  role: "PARTICIPANT",
};
function request(body: unknown) {
  return new Request("http://localhost/api/cases", {
    method: "POST",
    headers: { origin: "http://localhost", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
beforeEach(() => vi.resetAllMocks());
describe("API ca", () => {
  it("không đăng nhập không đọc/gửi ca", async () => {
    mocks.currentUser.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect(
      (await POST(request({ question: "Câu hỏi giả lập", consent: true })))
        .status,
    ).toBe(401);
    expect(mocks.listCases).not.toHaveBeenCalled();
    expect(mocks.createCase).not.toHaveBeenCalled();
  });
  it("Operator không gửi thay thí sinh", async () => {
    mocks.currentUser.mockResolvedValue({ ...actor, role: "OPERATOR" });
    expect(
      (await POST(request({ question: "Câu hỏi giả lập", consent: true })))
        .status,
    ).toBe(403);
    expect(mocks.createCase).not.toHaveBeenCalled();
  });
  it("kiểm đầu vào trước DB", async () => {
    mocks.currentUser.mockResolvedValue(actor);
    expect(
      (await POST(request({ question: "ngắn", consent: true }))).status,
    ).toBe(400);
    expect(mocks.createCase).not.toHaveBeenCalled();
  });
  it("không nhận owner hoặc vai trò từ client", async () => {
    mocks.currentUser.mockResolvedValue(actor);
    mocks.createCase.mockResolvedValue({ id: "case-id" });
    const response = await POST(
      request({
        question: "Câu hỏi giả lập",
        consent: true,
        createdBy: "attacker",
        role: "APPROVER",
      }),
    );
    expect(response.status).toBe(201);
    expect(mocks.createCase).toHaveBeenCalledWith(actor, "Câu hỏi giả lập");
  });
  it("DB lỗi trả lỗi dịch vụ, không trả danh sách rỗng giả", async () => {
    mocks.currentUser.mockResolvedValue(actor);
    mocks.listCases.mockRejectedValue(new Error("db offline"));
    expect((await GET()).status).toBe(503);
  });
  it("UUID sai không chạm DB; không lộ ca không thuộc sở hữu", async () => {
    mocks.currentUser.mockResolvedValue(actor);
    const req = new Request("http://localhost");
    expect(
      (await detail(req, { params: Promise.resolve({ id: "invalid" }) }))
        .status,
    ).toBe(404);
    expect(mocks.caseDetail).not.toHaveBeenCalled();
    mocks.caseDetail.mockRejectedValue(
      new HttpError(404, "Không tìm thấy ca."),
    );
    expect(
      (await detail(req, { params: Promise.resolve({ id: actor.id }) })).status,
    ).toBe(404);
  });
});
