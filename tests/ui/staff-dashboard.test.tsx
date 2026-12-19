import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

import {
  StaffCaseFilter,
  filterCases,
} from "../../src/components/cases/staff-case-filter";
import type { CaseRow } from "../../src/components/cases/case-list";

const now = new Date("2026-12-18T10:00:00Z");

const sampleCases: CaseRow[] = [
  {
    id: "aaaa1111-0000-4000-8000-000000000001",
    question: "Đội thi gặp lỗi không tải được file báo cáo lên cổng nộp bài",
    status: "PENDING_VERIFICATION",
    evidenceStatus: "UNVERIFIED",
    category: "TECHNICAL",
    createdAt: now,
  },
  {
    id: "bbbb2222-0000-4000-8000-000000000002",
    question: "Có mâu thuẫn giữa thời hạn trong booklet và thông báo Discord",
    status: "PENDING_APPROVAL",
    evidenceStatus: "CONFLICTED",
    category: "RULES",
    createdAt: now,
  },
  {
    id: "cccc3333-0000-4000-8000-000000000003",
    question: "Xác nhận đổi thành viên đội trước giờ khóa sổ",
    status: "PUBLISHED",
    evidenceStatus: "VERIFIED",
    category: "TEAM",
    createdAt: now,
  },
];

describe("Bộ lọc hàng chờ BTC", () => {
  it("filterCases trả về đủ danh sách khi không có từ khóa và chọn Tất cả", () => {
    expect(filterCases(sampleCases, "", "ALL")).toHaveLength(3);
    expect(filterCases(sampleCases, "   ", "ALL")).toHaveLength(3);
  });

  it("filterCases tìm theo chuỗi con mã ca UUID không phân biệt hoa thường", () => {
    const matched = filterCases(sampleCases, "BBBB2222", "ALL");
    expect(matched).toHaveLength(1);
    expect(matched[0].id).toBe(sampleCases[1].id);
  });

  it("filterCases tìm theo nội dung câu hỏi tiếng Việt không phân biệt hoa thường", () => {
    const matched = filterCases(sampleCases, "  ĐỘI THI GẶP LỖI ", "ALL");
    expect(matched).toHaveLength(1);
    expect(matched[0].id).toBe(sampleCases[0].id);
  });

  it("filterCases lọc đúng theo trạng thái bằng chứng", () => {
    expect(
      filterCases(sampleCases, "", "UNVERIFIED").map((c) => c.id),
    ).toEqual([sampleCases[0].id]);
    expect(
      filterCases(sampleCases, "", "CONFLICTED").map((c) => c.id),
    ).toEqual([sampleCases[1].id]);
    expect(filterCases(sampleCases, "", "VERIFIED").map((c) => c.id)).toEqual([
      sampleCases[2].id,
    ]);
  });

  it("filterCases kết hợp tìm kiếm và lọc trạng thái bằng chứng", () => {
    expect(filterCases(sampleCases, "đội", "VERIFIED")).toHaveLength(1);
    expect(filterCases(sampleCases, "đội", "CONFLICTED")).toHaveLength(0);
    expect(filterCases(sampleCases, "booklet", "CONFLICTED")).toHaveLength(1);
  });

  it("StaffCaseFilter render thanh lọc, các khu vực #cases và #published cùng nút tải lại", () => {
    const html = renderToStaticMarkup(
      createElement(StaffCaseFilter, {
        actionable: [sampleCases[0]],
        other: [sampleCases[1]],
        published: [sampleCases[2]],
        role: "OPERATOR",
      }),
    );

    expect(html).toContain('placeholder="Tìm theo mã ca hoặc nội dung câu hỏi…"');
    expect(html).toContain("Tất cả");
    expect(html).toContain("UNVERIFIED");
    expect(html).toContain("CONFLICTED");
    expect(html).toContain("VERIFIED");
    expect(html).toContain("Tổng cộng 3 ca");
    expect(html).not.toContain("Xóa bộ lọc");
    expect(html).toContain('id="cases"');
    expect(html).toContain('id="published"');
    expect(html).toContain("Tải lại hàng chờ");
    expect(html).toContain('type="button"');
    expect(html).toContain(sampleCases[0].question);
    expect(html).toContain(sampleCases[1].question);
    expect(html).toContain(sampleCases[2].question);
  });
});
