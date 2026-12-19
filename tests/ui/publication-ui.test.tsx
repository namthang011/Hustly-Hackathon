import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import { PublicationPanel } from "../../src/components/workflow/publication-panel";
import { OfficialDecision } from "../../src/components/workflow/official-decision";
import { demoUsers } from "../../src/domain/demo-users";
import type { PublicationData } from "../../src/server/services/publish";
const empty: PublicationData = { revisions: [], deliveries: [] };
const base = {
  actor: demoUsers[2],
  caseId: "case",
  status: "APPROVED",
  approved: { id: "proposal", content: "Nội dung duyệt" },
  data: empty,
};
describe("Giao diện công bố và retry", () => {
  it("Approver thấy xác nhận public; Operator không có nút phát hành", () => {
    let html = renderToStaticMarkup(createElement(PublicationPanel, base));
    expect(html).toContain('name="confirmPublic"');
    expect(html).toContain("Phát hành quyết định và gửi Discord");
    html = renderToStaticMarkup(
      createElement(PublicationPanel, { ...base, actor: demoUsers[1] }),
    );
    expect(html).not.toContain('name="confirmPublic"');
  });
  it("retry chỉ hiện FAILED còn lượt, PENDING có nút phục hồi; SENT không gửi lại", () => {
    for (const [status, attempts, visible] of [
      ["FAILED", 1, true],
      ["PENDING", 0, true],
      ["SENT", 1, false],
      ["FAILED", 3, false],
    ] as const) {
      const data: PublicationData = {
        revisions: [
          {
            id: "r",
            revisionNo: 1,
            content: "public",
            publishedAt: new Date(0),
          },
        ],
        deliveries: [
          {
            id: "d",
            revisionId: "r",
            channel: "DISCORD",
            status,
            error: null,
            attempts,
            sentAt: null,
          },
        ],
      };
      const html = renderToStaticMarkup(
        createElement(PublicationPanel, { ...base, status: "PUBLISHED", data }),
      );
      expect(
        html.includes(
          status === "PENDING" ? "Gửi thông báo đang chờ" : "Gửi lại Discord",
        ),
      ).toBe(visible);
    }
  });
  it("hiển thị song song trạng thái và nút gửi lại cho kênh Email khi được điều phối", () => {
    const data: PublicationData = {
      revisions: [
        {
          id: "r",
          revisionNo: 1,
          content: "public",
          publishedAt: new Date(0),
        },
      ],
      deliveries: [
        {
          id: "d-discord",
          revisionId: "r",
          channel: "DISCORD",
          status: "SENT",
          error: null,
          attempts: 1,
          sentAt: new Date(0),
        },
        {
          id: "d-email",
          revisionId: "r",
          channel: "EMAIL",
          status: "FAILED",
          error: "EMAIL_HTTP_500",
          attempts: 1,
          sentAt: null,
        },
      ],
    };
    const html = renderToStaticMarkup(
      createElement(PublicationPanel, { ...base, status: "PUBLISHED", data }),
    );
    expect(html).toContain("Discord");
    expect(html).toContain("Email");
    expect(html).toContain("Gửi lại Email");
    expect(html).not.toContain("Gửi lại Discord");
  });
  it("bản cũ có cảnh báo và link ổn định tới mới nhất, lịch sử giữ cả 2", () => {
    const snapshot = {
      outcome: "GRANT" as const,
      clauses: [{ code: "A", text: "Thể lệ giả lập", version: "v1" }],
    };
    const html = renderToStaticMarkup(
      createElement(OfficialDecision, {
        caseId: "case",
        selected: 1,
        revisions: [
          {
            revisionNo: 2,
            content: "Quyết định mới",
            publishedAt: new Date(1),
            snapshot,
          },
          {
            revisionNo: 1,
            content: "Quyết định cũ",
            publishedAt: new Date(0),
            snapshot,
          },
        ],
      }),
    );
    expect(html).toContain("Bạn đang xem bản cũ");
    expect(html).toContain("Quyết định cũ");
    expect(html).toContain('href="/official/case"');
    expect(html).toContain("/official/case?revision=2");
  });
});
