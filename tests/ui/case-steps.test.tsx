import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { caseSteps, defaultCaseStep } from "../../src/domain/case-steps";
import { WorkflowPanel } from "../../src/components/workflow/workflow-panel";
import { CaseDetailPage } from "../../src/components/cases/case-detail-page";
import { demoUsers } from "../../src/domain/demo-users";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));
vi.mock("../../src/server/auth/auth", () => ({
  requirePortal: vi.fn(async (role: string) => {
    return demoUsers.find((u) => u.role === role) ?? demoUsers[1];
  }),
}));
vi.mock("../../src/server/services/cases", () => ({
  caseDetail: vi.fn(async (_actor: unknown, id: string) => ({
    item: {
      id,
      question: "Câu hỏi giả lập về thời hạn nộp bài",
      status: "PENDING_VERIFICATION",
      evidenceStatus: "UNVERIFIED",
      category: "SUBMISSION",
      createdBy: demoUsers[0].id,
      createdAt: new Date("2026-12-18T10:00:00Z"),
    },
    hasPublishedDecision: false,
    claims: [],
    citations: [],
    answer: null,
    aiError: null,
  })),
}));
vi.mock("../../src/server/services/workflow", () => ({
  getWorkflow: vi.fn(async () => ({
    verifications: [],
    proposals: [],
    approvals: [],
    clauses: [],
  })),
}));
vi.mock("../../src/server/services/publish", () => ({
  publicationData: vi.fn(async () => ({
    revisions: [],
    deliveries: [],
  })),
}));
describe("Màn hình theo bước", () => {
  it("chọn bước theo trạng thái và vai trò", () => {
    expect(defaultCaseStep("OPERATOR", "PENDING_VERIFICATION")).toBe("evidence");
    expect(defaultCaseStep("APPROVER", "PENDING_APPROVAL")).toBe("review");
    expect(defaultCaseStep("APPROVER", "APPROVED")).toBe("publication");
    expect(defaultCaseStep("APPROVER", "PUBLISHED")).toBe("delivery");
    expect(defaultCaseStep("PARTICIPANT", "ANSWERED")).toBe("result");
    expect(caseSteps.PARTICIPANT.some(s => s.key === "review")).toBe(false);
  });
  it("màn hình xác minh và đề xuất không chứa form của nhau", () => {
    const props = { actor: demoUsers[1], caseId: "case", status: "PENDING_VERIFICATION", evidence: "UNVERIFIED" as const,
      claims: [{ id: "claim", text: "Giả lập", evidenceStatus: "UNVERIFIED" as const }],
      data: { verifications: [], proposals: [], approvals: [], clauses: [] } };
    const evidence = renderToStaticMarkup(createElement(WorkflowPanel, { ...props, screen: "evidence" }));
    expect(evidence).toContain('name="source"');
    expect(evidence).not.toContain('name="rationale"');
    const proposal = renderToStaticMarkup(createElement(WorkflowPanel, { ...props, screen: "proposal" }));
    expect(proposal).toContain('name="rationale"');
    expect(proposal).not.toContain('name="source"');
    expect(proposal).not.toContain('name="reason"');
  });
  it("điều hướng cuối trang hiển thị nút Bước trước và Bước tiếp theo đúng theo vị trí bước", async () => {
    const caseId = "20000000-0000-4000-8000-000000000001";
    const renderFooterNav = async (step: string) => {
      const element = await CaseDetailPage({
        id: caseId,
        role: "OPERATOR",
        step,
      });
      const html = renderToStaticMarkup(element);
      return html.slice(html.lastIndexOf('class="step-navigation"'));
    };

    const firstNav = await renderFooterNav("evidence");
    expect(firstNav).toContain("Về danh sách");
    expect(firstNav).not.toContain("← Bước trước");
    expect(firstNav).toContain("Bước tiếp theo →");
    expect(firstNav).toContain(`/operator/cases/${caseId}/proposal`);

    const middleNav = await renderFooterNav("proposal");
    expect(middleNav).toContain("Về danh sách");
    expect(middleNav).toContain("← Bước trước");
    expect(middleNav).toContain(`/operator/cases/${caseId}/evidence`);
    expect(middleNav).toContain("Bước tiếp theo →");
    expect(middleNav).toContain(`/operator/cases/${caseId}/review`);

    const lastNav = await renderFooterNav("publication");
    expect(lastNav).toContain("Về danh sách");
    expect(lastNav).toContain("← Bước trước");
    expect(lastNav).toContain(`/operator/cases/${caseId}/review`);
    expect(lastNav).not.toContain("Bước tiếp theo →");
  });
});
