"use client";
import { useState } from "react";
import { CaseList, type CaseRow } from "./case-list";
import { RefreshButton } from "../layout/refresh-button";

type EvidenceFilter = "ALL" | "UNVERIFIED" | "CONFLICTED" | "VERIFIED";

const evidenceOptions: { value: EvidenceFilter; label: string }[] = [
  { value: "ALL", label: "Tất cả" },
  { value: "UNVERIFIED", label: "UNVERIFIED" },
  { value: "CONFLICTED", label: "CONFLICTED" },
  { value: "VERIFIED", label: "VERIFIED" },
];

export function filterCases(
  items: CaseRow[],
  query: string,
  evidence: EvidenceFilter,
): CaseRow[] {
  const normalized = query.trim().toLocaleLowerCase("vi");
  return items.filter((item) => {
    if (evidence !== "ALL" && item.evidenceStatus !== evidence) {
      return false;
    }
    if (!normalized) {
      return true;
    }
    return (
      item.id.toLocaleLowerCase("vi").includes(normalized) ||
      item.question.toLocaleLowerCase("vi").includes(normalized)
    );
  });
}

export function StaffCaseFilter({
  actionable,
  other,
  published,
  role,
}: {
  actionable: CaseRow[];
  other: CaseRow[];
  published: CaseRow[];
  role: "OPERATOR" | "APPROVER";
}) {
  const [query, setQuery] = useState("");
  const [evidence, setEvidence] = useState<EvidenceFilter>("ALL");

  const filteredActionable = filterCases(actionable, query, evidence);
  const filteredOther = filterCases(other, query, evidence);
  const filteredPublished = filterCases(published, query, evidence);

  const totalAll = actionable.length + other.length + published.length;
  const totalMatched =
    filteredActionable.length +
    filteredOther.length +
    filteredPublished.length;
  const hasFilter = query.trim().length > 0 || evidence !== "ALL";

  return (
    <>
      <div className="filter-bar" role="search" aria-label="Lọc danh sách ca">
        <div className="filter-controls">
          <input
            type="search"
            className="filter-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo mã ca hoặc nội dung câu hỏi…"
            aria-label="Tìm theo mã ca hoặc nội dung câu hỏi"
          />
          <div
            className="filter-pills"
            role="group"
            aria-label="Lọc theo trạng thái bằng chứng"
          >
            {evidenceOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className="filter-pill"
                aria-pressed={evidence === option.value}
                onClick={() => setEvidence(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-meta" aria-live="polite">
          <p>
            {hasFilter
              ? `Hiển thị ${totalMatched}/${totalAll} ca phù hợp`
              : `Tổng cộng ${totalAll} ca`}
          </p>
          {hasFilter && (
            <button
              type="button"
              className="button secondary small-button"
              onClick={() => {
                setQuery("");
                setEvidence("ALL");
              }}
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      <section id="cases">
        <div className="section-title">
          <h2>Cần bạn xử lý</h2>
          <span className="badge">{filteredActionable.length} ca</span>
        </div>
        <CaseList items={filteredActionable} role={role} />
        <RefreshButton />
      </section>

      <section>
        <div className="section-title">
          <h2>Đang ở bước khác</h2>
          <span className="badge">{filteredOther.length} ca</span>
        </div>
        <CaseList items={filteredOther} role={role} />
      </section>

      <section id="published">
        <div className="section-title">
          <h2>Ca đã công bố</h2>
          <span className="badge">{filteredPublished.length} ca</span>
        </div>
        <CaseList items={filteredPublished} role={role} />
      </section>
    </>
  );
}
