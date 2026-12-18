import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { caseSteps, defaultCaseStep } from "../src/domain/case-steps";
import { WorkflowPanel } from "../src/components/workflow-panel";
import { demoUsers } from "../src/domain/demo-users";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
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
});
