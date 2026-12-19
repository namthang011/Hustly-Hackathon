import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import { WorkflowPanel } from "../../src/components/workflow/workflow-panel";
import { demoUsers } from "../../src/domain/demo-users";
import type { WorkflowData } from "../../src/server/services/workflow";
const now = new Date("2026-12-18T10:00:00Z");
const data: WorkflowData = {
  verifications: [],
  proposals: [],
  approvals: [],
  clauses: [
    {
      id: "clause",
      code: "RULE-1",
      text: "Thể lệ giả lập",
      version: "v1",
      effectiveFrom: now,
      effectiveTo: null,
    },
  ],
};
const props = {
  actor: demoUsers[1],
  caseId: "case",
  status: "PENDING_VERIFICATION",
  evidence: "UNVERIFIED" as const,
  claims: [
    {
      id: "claim",
      text: "Hệ thống lỗi giả lập",
      evidenceStatus: "UNVERIFIED" as const,
    },
  ],
  data,
};
const render = (value: typeof props) =>
  renderToStaticMarkup(createElement(WorkflowPanel, value));
describe("Giao diện thao tác BTC", () => {
  it("Operator có form xác minh và đề xuất, không có form duyệt", () => {
    const html = render(props);
    expect(html).toContain("Ghi nhận xác minh");
    expect(html).toContain('name="source"');
    expect(html).toContain('name="finding"');
    expect(html).toContain('name="rationale"');
    expect(html).not.toContain('name="reason"');
  });
  it("pending approval khóa Operator; Approver thấy quyết định và lý do bắt buộc", () => {
    const pending = {
      ...data,
      proposals: [
        {
          id: "proposal",
          caseId: "case",
          createdBy: demoUsers[1].id,
          outcome: "DENY" as const,
          content: "Không chấp thuận",
          rationale: "Chưa đủ bằng chứng",
          clauseSnapshot: {},
          createdAt: now,
        },
      ],
    };
    let html = render({ ...props, status: "PENDING_APPROVAL", data: pending });
    expect(html).not.toContain('name="source"');
    expect(html).not.toContain('name="reason"');
    html = render({
      ...props,
      actor: demoUsers[2],
      status: "PENDING_APPROVAL",
      data: pending,
    });
    expect(html).toContain('name="reason"');
    expect(html).toContain('value="APPROVE"');
    expect(html).toContain('value="REJECT"');
  });
  it("đã duyệt chỉ thông báo chờ phát hành; lưu lịch sử lý do", () => {
    const history: WorkflowData = {
      ...data,
      proposals: [
        {
          id: "proposal",
          caseId: "case",
          createdBy: demoUsers[1].id,
          outcome: "DENY",
          content: "Không chấp thuận",
          rationale: "Chưa đủ bằng chứng",
          clauseSnapshot: {},
          createdAt: now,
        },
      ],
      approvals: [
        {
          id: "a",
          proposalId: "proposal",
          decision: "APPROVE",
          reason: "Đã đối chiếu log giả lập",
          approverId: demoUsers[2].id,
          createdAt: now,
        },
      ],
    };
    const html = render({
      ...props,
      actor: demoUsers[2],
      status: "APPROVED",
      data: history,
    });
    expect(html).toContain("Chưa phát hành bản chính thức");
    expect(html).toContain("Đã đối chiếu log giả lập");
    expect(html).not.toContain('name="reason"');
  });
  it("hiển thị tên thân thiện thay vì UUID trong lịch sử xác minh, đề xuất và phê duyệt", () => {
    const unknownId = "99999999-9999-4999-8999-999999999999";
    const history: WorkflowData = {
      ...data,
      verifications: [
        {
          id: "v1",
          caseId: "case",
          claimId: "claim",
          operatorId: demoUsers[1].id,
          source: "Log hệ thống giả lập",
          finding: "Khớp thời điểm nộp bài",
          conclusion: "VERIFIED",
          createdAt: now,
        },
        {
          id: "v2",
          caseId: "case",
          claimId: "claim",
          operatorId: unknownId,
          source: "Nguồn bổ sung",
          finding: "Ghi chú kiểm tra",
          conclusion: "UNVERIFIED",
          createdAt: now,
        },
      ],
      proposals: [
        {
          id: "proposal",
          caseId: "case",
          createdBy: demoUsers[1].id,
          outcome: "GRANT",
          content: "Chấp thuận gia hạn",
          rationale: "Đã xác minh log hệ thống",
          clauseSnapshot: {},
          createdAt: now,
        },
      ],
      approvals: [
        {
          id: "a1",
          proposalId: "proposal",
          decision: "APPROVE",
          reason: "Đồng ý theo bằng chứng",
          approverId: demoUsers[2].id,
          createdAt: now,
        },
      ],
    };
    const html = render({
      ...props,
      actor: demoUsers[2],
      status: "APPROVED",
      data: history,
    });
    expect(html).toContain(`Operator: ${demoUsers[1].name}`);
    expect(html).toContain(`Approver: ${demoUsers[2].name}`);
    expect(html).toContain(`Operator: ${unknownId}`);
    expect(html).not.toContain(demoUsers[1].id);
    expect(html).not.toContain(demoUsers[2].id);
    expect(html.indexOf('aria-live="polite"')).toBeGreaterThan(-1);
    expect(html.indexOf('aria-live="polite"')).toBeLessThan(
      html.indexOf("<section>"),
    );
  });
});
