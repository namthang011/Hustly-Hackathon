import { beforeEach, describe, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("../../src/server/db/client", () => ({ getDb: mocks.getDb }));
import { importRules, listRules } from "../../src/server/services/rules";
import { demoUsers } from "../../src/domain/demo-users";
const input = { confirm: true, version: "test-v1", effectiveFrom: "2026-12-01T00:00:00Z", effectiveTo: null, clauses: [{ code: "test", text: "Giả lập" }] };
beforeEach(() => vi.resetAllMocks());
describe("Thể lệ chỉ Operator, thêm mới nguyên tử", () => {
  it("chặn vai khác trước khi truy cập DB", async () => {
    for (const actor of [demoUsers[0], demoUsers[2]]) {
      await expect(importRules(actor, input)).rejects.toMatchObject({ status: 403 });
      await expect(listRules(actor)).rejects.toMatchObject({ status: 403 });
    }
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("khóa trước kiểm tra và lưu nguyên tử, không update/delete điều cũ", async () => {
    const events: string[] = [];
    const values = vi.fn((_rows: unknown) => ({ returning: async () => [{ id: "id", code: "TEST" }] }));
    const tx = {
      execute: async () => { events.push("lock"); },
      select: () => ({ from: async () => { events.push("read"); return []; } }),
      insert: () => { events.push("insert"); return { values }; },
    };
    mocks.getDb.mockReturnValue({ transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) });
    await expect(importRules(demoUsers[1], input)).resolves.toMatchObject({ count: 1 });
    expect(events).toEqual(["lock", "read", "insert"]);
    expect(values.mock.calls[0][0]).toMatchObject([{ code: "TEST", version: "test-v1", text: "Giả lập" }]);
  });
  it("trùng phiên bản hoặc chồng thời gian đều không insert", async () => {
    const insert = vi.fn();
    for (const version of ["test-v1", "old"]) {
      const tx = { execute: vi.fn(), select: () => ({ from: async () => [{ code: "TEST", version, effectiveFrom: new Date("2026-01-01"), effectiveTo: null }] }), insert };
      mocks.getDb.mockReturnValue({ transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) });
      await expect(importRules(demoUsers[1], input)).rejects.toMatchObject({ status: 409 });
    }
    expect(insert).not.toHaveBeenCalled();
  });
});
