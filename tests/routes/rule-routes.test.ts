import { beforeEach, describe, it, expect, vi } from "vitest";
import { demoUsers } from "../../src/domain/demo-users";
const mocks = vi.hoisted(() => ({ currentUser: vi.fn(), preview: vi.fn(), save: vi.fn() }));
vi.mock("../../src/server/auth/auth", () => ({ currentUser: mocks.currentUser }));
vi.mock("../../src/server/services/rule-files", () => ({ previewRuleFile: mocks.preview }));
vi.mock("../../src/server/services/rules", async importOriginal => ({ ...await importOriginal<typeof import("../../src/server/services/rules")>(), importRules: mocks.save }));
import { POST as preview } from "../../src/app/api/rules/preview/route";
import { POST as save } from "../../src/app/api/rules/route";
import { ruleImportSchema } from "../../src/domain/rules";
const req = (body: unknown = {}, origin = "http://localhost") => new Request("http://localhost/api/rules", { method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
beforeEach(() => vi.resetAllMocks());
describe("API nạp thể lệ", () => {
  it("chặn anon, thí sinh và Approver trước khi đọc file/lưu DB", async () => {
    for (const [actor, status] of [[null, 401], [demoUsers[0], 403], [demoUsers[2], 403]] as const) {
      mocks.currentUser.mockResolvedValue(actor);
      expect((await preview(req())).status).toBe(status);
      expect((await save(req())).status).toBe(status);
    }
    expect(mocks.preview).not.toHaveBeenCalled(); expect(mocks.save).not.toHaveBeenCalled();
  });
  it("chặn khác Origin và thiếu file", async () => {
    mocks.currentUser.mockResolvedValue(demoUsers[1]);
    expect((await preview(req({}, "https://evil.example"))).status).toBe(403);
    expect((await preview(new Request("http://localhost/api/rules/preview", { method: "POST", headers: { origin: "http://localhost" }, body: new FormData() }))).status).toBe(400);
  });
  it("preview không lưu; save yêu cầu schema và trả lỗi rõ", async () => {
    mocks.currentUser.mockResolvedValue(demoUsers[1]);
    mocks.preview.mockResolvedValue({ clauses: [{ code: "RULE-1", text: "TEST" }] });
    const form = new FormData(); form.set("file", new File(["TEST"], "test.txt"));
    expect((await preview(new Request("http://localhost/api/rules/preview", { method: "POST", headers: { origin: "http://localhost" }, body: form }))).status).toBe(200);
    expect(mocks.save).not.toHaveBeenCalled();
    mocks.save.mockImplementation((_a, raw) => ruleImportSchema.parse(raw));
    expect((await save(req({ confirm: false }))).status).toBe(400);
  });
});
