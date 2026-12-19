import Link from "next/link";
import type { Role } from "../../domain/authority";
import type { DemoContest } from "../../domain/contests";

export function ContestShowcase({
  contests,
  label,
  role,
}: {
  contests: DemoContest[];
  label: string;
  role: Role;
}) {
  const heading =
    role === "PARTICIPANT"
      ? "Cuộc thi đang mở trên hustly.space"
      : role === "OPERATOR"
        ? "Cuộc thi đang vận hành"
        : "Cuộc thi đang giám sát";

  return (
    <section id="contests" className="contest-section">
      <div className="section-title">
        <h2>{heading}</h2>
        <span className="badge">{contests.length} cuộc thi</span>
      </div>
      <p className="muted">{label}</p>
      <div className="contest-grid">
        {contests.map((contest) => (
          <article className="contest-card" key={contest.slug}>
            <a
              className="contest-cover"
              href={contest.sourceUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`Xem trang cuộc thi ${contest.name}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={contest.imageUrl}
                alt={contest.name}
                loading="lazy"
                className="contest-cover-img"
              />
              <span className="contest-cover-badge">{contest.status}</span>
            </a>
            <div className="contest-body">
              <div className="badges">
                <span className="badge">{contest.category}</span>
              </div>
              <h3>{contest.name}</h3>
              <p className="contest-summary">{contest.summary}</p>
              <dl className="contest-meta">
                <div>
                  <dt>Đơn vị</dt>
                  <dd>{contest.organizer}</dd>
                </div>
                <div>
                  <dt>Hạn nộp</dt>
                  <dd>{contest.deadline}</dd>
                </div>
                <div>
                  <dt>Đội thi</dt>
                  <dd>{contest.teamSize}</dd>
                </div>
              </dl>
              <div className="contest-actions">
                {role === "PARTICIPANT" && (
                  <Link
                    className="button small-button"
                    href={`/participant/new?contest=${encodeURIComponent(contest.slug)}`}
                  >
                    Chat AI support →
                  </Link>
                )}
                {role === "OPERATOR" && (
                  <Link
                    className="button secondary small-button"
                    href="/operator/create-contest"
                  >
                    Tạo cuộc thi (Agent) →
                  </Link>
                )}
                {role === "APPROVER" && (
                  <Link
                    className="button secondary small-button"
                    href="#published"
                  >
                    Xem quyết định →
                  </Link>
                )}
                <a
                  className="contest-link"
                  href={contest.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Xem trang cuộc thi ↗
                </a>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
