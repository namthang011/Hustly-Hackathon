import Link from "next/link";
import { officialPath } from "../../domain/publication";
import type { publicDecision } from "../../server/services/publish";
export function OfficialDecision({
  caseId,
  revisions,
  selected,
}: {
  caseId: string;
  revisions: Awaited<ReturnType<typeof publicDecision>>["revisions"];
  selected: number;
}) {
  const current = revisions.find((r) => r.revisionNo === selected)!;
  const latest = revisions[0];
  return (
    <main>
      <p className="eyebrow">TRANG CÔNG BỐ MÔ PHỎNG · DỮ LIỆU GIẢ LẬP</p>
      <h1 className="detail-title">Quyết định đã công bố</h1>

      {current.revisionNo !== latest.revisionNo && (
        <p className="notice">
          Bạn đang xem bản cũ.{" "}
          <Link href={officialPath(caseId)}>
            Mở revision {latest.revisionNo} mới nhất →
          </Link>
        </p>
      )}
      <section>
        <div className="badges">
          <span className="badge">Revision {current.revisionNo}</span>
          <span className="badge verified">Đã được BTC Approver duyệt</span>
        </div>
        <h2>
          {current.snapshot.outcome === "GRANT"
            ? "Chấp thuận yêu cầu"
            : "Không chấp thuận yêu cầu"}
        </h2>
        <p className="question-text">{current.content}</p>
        <p className="muted">
          Phát hành:{" "}
          {new Intl.DateTimeFormat("vi-VN", {
            dateStyle: "long",
            timeStyle: "short",
            timeZone: "Asia/Bangkok",
          }).format(new Date(current.publishedAt))}{" "}
          · Asia/Bangkok
        </p>
      </section>
      <section>
        <h2>Điều khoản áp dụng</h2>
        {current.snapshot.clauses.map((c, i) => (
          <blockquote key={i}>
            <p>{c.text}</p>
            <cite>
              {c.code} · Phiên bản {c.version}
            </cite>
          </blockquote>
        ))}
      </section>
      <section>
        <h2>Lịch sử công bố</h2>
        <ul>
          {revisions.map((r) => (
            <li key={r.revisionNo}>
              <Link href={officialPath(caseId, r.revisionNo)}>
                Revision {r.revisionNo}
              </Link>
              {r.revisionNo === latest.revisionNo
                ? " · Mới nhất"
                : " · Đã được thay thế"}
              {r.revisionNo === selected ? " · Đang xem" : ""}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
