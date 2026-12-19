import { beforeEach, describe, it, expect, vi } from "vitest";
import {
  cases,
  claims,
  citations,
  aiDrafts,
  publishedRevisions,
} from "../../src/server/db/schema";
const mocks = vi.hoisted(() => ({ getDb: vi.fn(), analyze: vi.fn() }));
vi.mock("../../src/server/db/client", () => ({ getDb: mocks.getDb }));
vi.mock("../../src/server/ai/analyze", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../src/server/ai/analyze")>();
  return {
    ...actual,
    analyze: mocks.analyze,
    PROMPT_VERSION: "test",
  };
});
import {
  analysisResponseSchema,
  sanitizeSourceAnalysis,
} from "../../src/server/ai/analyze";
import { createCase, caseDetail, listCases } from "../../src/server/services/cases";
const actor = { id: "participant", role: "PARTICIPANT" as const };
beforeEach(() => vi.resetAllMocks());
describe("Lưu ca và kiểm quyền ở service", () => {
  it("AI chỉ nhận điều khoản đang hiệu lực, gồm dữ liệu vừa nhập", async () => {
    const active = { id: "imported", code: "TEST", text: "Dữ liệu mới", version: "v1", effectiveFrom: new Date("2000-01-01"), effectiveTo: null };
    const tx = { insert: (table: unknown) => ({ values: () => table === cases ? { returning: async () => [{ id: "saved" }] } : { onConflictDoNothing: async () => undefined } }) };
    mocks.getDb.mockReturnValue({ transaction: async (fn: (t: typeof tx) => unknown) => fn(tx), select: () => ({ from: async () => [active, { ...active, id: "future", effectiveFrom: new Date("2999-01-01") }, { ...active, id: "expired", effectiveTo: new Date("2001-01-01") }] }) });
    mocks.analyze.mockRejectedValue(new Error("stop after checking request"));
    await createCase(actor, "Câu hỏi giả lập");
    expect(mocks.analyze).toHaveBeenCalledWith("Câu hỏi giả lập", [{ ...active, effectiveFrom: active.effectiveFrom.toISOString() }]);
  });
  it("không cho thí sinh xem queue hoặc BTC gửi ca trước khi chạm DB", async () => {
    await expect(listCases(actor, true)).rejects.toMatchObject({ status: 403 });
    await expect(
      createCase({ ...actor, role: "OPERATOR" }, "question"),
    ).rejects.toMatchObject({ status: 403 });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("không đọc claims/citations khi ca thuộc thí sinh khác", async () => {
    const select = vi.fn(() => ({
      from: () => ({
        where: () => ({ limit: async () => [{ createdBy: "someone-else" }] }),
      }),
    }));
    mocks.getDb.mockReturnValue({ select });
    await expect(caseDetail(actor, "case-id")).rejects.toMatchObject({
      status: 404,
    });
    expect(select).toHaveBeenCalledTimes(1);
  });
  it("lưu ca và claim UNVERIFIED trước AI; lỗi phân tích không làm mất id", async () => {
    const events: string[] = [];
    const saved: unknown[] = [];
    const tx = {
      insert: (table: unknown) => ({
        values: (value: unknown) => {
          saved.push(value);
          if (table === cases)
            return {
              returning: async () => {
                events.push("case");
                return [{ id: "saved-case" }];
              },
            };
          if (table === claims) events.push("claim");
          return { onConflictDoNothing: async () => undefined };
        },
      }),
    };
    const db = {
      transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
      select: () => ({ from: async () => [] }),
    };
    mocks.getDb.mockReturnValue(db);
    mocks.analyze.mockImplementation(async () => {
      events.push("ai");
      throw new Error("offline");
    });
    await expect(createCase(actor, "Lỗi hệ thống giả lập")).resolves.toEqual({
      id: "saved-case",
    });
    expect(events).toEqual(["case", "claim", "ai"]);
    expect(saved).toContainEqual({
      caseId: "saved-case",
      text: "Lỗi hệ thống giả lập",
      evidenceStatus: "UNVERIFIED",
    });
  });
  it("DB không lưu được thì không gọi AI và không báo thành công", async () => {
    mocks.getDb.mockReturnValue({
      transaction: vi.fn().mockRejectedValue(new Error("offline")),
    });
    await expect(createCase(actor, "Câu hỏi giả lập")).rejects.toThrow(
      "offline",
    );
    expect(mocks.analyze).not.toHaveBeenCalled();
  });
  for (const humanStarted of [true, false]) {
    it(`AI đến muộn không ghi đè khi ${humanStarted ? "Operator đã xác minh" : "ca đã gửi duyệt"}`, async () => {
      const deleteClaims = vi.fn();
      let count = 0;
      const initial = {
        insert: (table: unknown) => ({
          values: () =>
            table === cases
              ? { returning: async () => [{ id: "saved" }] }
              : { onConflictDoNothing: async () => undefined },
        }),
      };
      const reviewed = {
        select: () => ({
          from: () => ({
            where: () => ({
              for: async () => [
                {
                  status: humanStarted
                    ? "PENDING_VERIFICATION"
                    : "PENDING_APPROVAL",
                },
              ],
              limit: async () => (humanStarted ? [{ id: "verification" }] : []),
            }),
          }),
        }),
        delete: deleteClaims,
      };
      mocks.getDb.mockReturnValue({
        transaction: async (fn: (tx: unknown) => unknown) =>
          fn(count++ === 0 ? initial : reviewed),
        select: () => ({ from: async () => [] }),
      });
      mocks.analyze.mockResolvedValue({
        claims: [],
        citations: [],
        status: "ANSWERED",
        evidence: "VERIFIED",
        draft: "AI answer",
        category: "FAQ",
        error: null,
      });
      await expect(createCase(actor, "Câu hỏi giả lập")).resolves.toEqual({
        id: "saved",
      });
      expect(deleteClaims).not.toHaveBeenCalled();
    });
  }
  it("thứ tự form lời khai ổn định khi Postgres đổi vị trí tuple sau UPDATE", async () => {
    const unordered = [
      { id: "b", text: "second" },
      { id: "a", text: "first" },
    ];
    const rows = new Map<unknown, Record<string, unknown>[]>([
      [cases, [{ createdBy: actor.id, status: "PENDING_VERIFICATION" }]],
      [claims, unordered],
      [citations, []],
      [aiDrafts, []],
      [publishedRevisions, []],
    ]);
    const claimOrder = vi.fn();
    mocks.getDb.mockReturnValue({
      select: () => ({
        from: (table: unknown) => {
          let result = rows.get(table) ?? [];
          const q = {
            where: () => q,
            innerJoin: () => q,
            orderBy: (column: unknown) => {
              if (table === claims) {
                claimOrder(column);
                result = [...result].sort((a, b) =>
                  String(a.id).localeCompare(String(b.id)),
                );
              }
              return q;
            },
            limit: () => q,
            then: (resolve: (value: Record<string, unknown>[]) => unknown) =>
              Promise.resolve(result).then(resolve),
          };
          return q;
        },
      }),
    });
    const result = await caseDetail(actor, "case-id");
    expect(result.claims.map((c) => c.id)).toEqual(["a", "b"]);
    expect(claimOrder).toHaveBeenCalledWith(claims.id);
  });
  it("schema chuyển từ enum sang string khi có hơn 250 đoạn nguồn nhưng server vẫn chặn sourceId sai", () => {
    const makeClauses = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        id: `clause-${i}`,
        code: `RULE-${i}`,
        text: `Nội dung điều khoản ${i}`,
        version: "v1",
        effectiveFrom: "2020-01-01T00:00:00.000Z",
        effectiveTo: null,
      }));
    const sourceIdSchema = (schema: Record<string, unknown>) => {
      const properties = schema.properties as Record<string, Record<string, unknown>>;
      const items = properties.citations.items as Record<string, unknown>;
      const itemProps = items.properties as Record<string, Record<string, unknown>>;
      return itemProps.sourceId;
    };
    const withinLimit = sourceIdSchema(
      analysisResponseSchema(makeClauses(250)) as Record<string, unknown>,
    );
    expect(withinLimit.enum).toHaveLength(250);

    const largeClauses = makeClauses(251);
    const overLimit = sourceIdSchema(
      analysisResponseSchema(largeClauses) as Record<string, unknown>,
    );
    expect(overLimit.type).toBe("string");
    expect(overLimit.enum).toBeUndefined();

    const rejected = sanitizeSourceAnalysis(
      {
        category: "FAQ",
        evidence: "VERIFIED",
        relevant: true,
        claims: [],
        citations: [{ sourceId: "s999" }],
        draft: "Trả lời giả mạo",
      },
      largeClauses,
    );
    expect(rejected.status).toBe("PENDING_VERIFICATION");
    expect(rejected.evidence).toBe("UNVERIFIED");
    expect(rejected.citations).toEqual([]);
    expect(rejected.draft).toBe("");

    const accepted = sanitizeSourceAnalysis(
      {
        category: "FAQ",
        evidence: "VERIFIED",
        relevant: true,
        claims: [],
        citations: [{ sourceId: "s250" }],
        draft: "Trả lời có căn cứ",
      },
      largeClauses,
    );
    expect(accepted.status).toBe("ANSWERED");
    expect(accepted.evidence).toBe("VERIFIED");
    expect(accepted.citations).toEqual([
      { clauseId: "clause-250", quote: "Nội dung điều khoản 250" },
    ]);
  });
});
