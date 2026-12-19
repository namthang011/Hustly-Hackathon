"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Actor } from "../../domain/authority";
import { demoUsers } from "../../domain/demo-users";
import { snapshotSchema } from "../../domain/workflow";
import type { WorkflowData } from "../../server/services/workflow";
import type { Evidence } from "../../domain/evidence";
type Claim = { id: string; text: string; evidenceStatus: Evidence };
const actorLabel = (id: string) =>
  demoUsers.find((u) => u.id === id)?.name ?? id;
const formatTime = (date: Date) =>
  new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(date));
export function WorkflowPanel({
  actor,
  caseId,
  status,
  evidence,
  claims,
  data,
  screen = "all",
  nextPath,
}: {
  actor: Actor;
  caseId: string;
  status: string;
  evidence: Evidence;
  claims: Claim[];
  data: WorkflowData;
  screen?: "all" | "evidence" | "proposal" | "review";
  nextPath?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const latest = data.proposals[0];
  const latestDecision = latest
    ? data.approvals.find((a) => a.proposalId === latest.id)
    : undefined;
  async function submit(
    event: FormEvent<HTMLFormElement>,
    url: string,
    body: unknown,
  ) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error);
      if (url.endsWith("/verify")) {
        form.reset();
      }
      setNotice("Đã lưu thao tác. Hồ sơ được cập nhật.");
      if (nextPath && !url.endsWith("/verify")) {
        const rejected = typeof body === "object" && body !== null && "decision" in body && body.decision === "REJECT";
        if (!rejected) router.push(nextPath);
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể lưu thao tác.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="workflow-feedback" aria-live="polite">
        {busy && <p role="status">Đang lưu…</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
      </div>
      {(screen === "all" || screen === "evidence") && <section>
        <h2>Hồ sơ xác minh của BTC</h2>
        <p className="muted">
          Nguồn và ghi chú nội bộ chỉ hiển thị cho BTC. Chỉ dùng dữ liệu giả lập
          hoặc công khai.
        </p>
        {claims.length ? (
          claims.map((claim) => (
            <article className="workflow-card" key={claim.id}>
              <h3 className="question-text">{claim.text}</h3>
              <span className={`badge ${claim.evidenceStatus.toLowerCase()}`}>
                {claim.evidenceStatus}
              </span>
              {actor.role === "OPERATOR" &&
                status === "PENDING_VERIFICATION" && (
                  <form
                    onSubmit={(event) => {
                      const f = new FormData(event.currentTarget);
                      void submit(event, `/api/cases/${caseId}/verify`, {
                        claimId: claim.id,
                        source: f.get("source"),
                        finding: f.get("finding"),
                        conclusion: f.get("conclusion"),
                      });
                    }}
                  >
                    <fieldset disabled={busy}>
                      <legend>Ghi nhận xác minh</legend>
                      <label>
                        Nguồn bằng chứng
                        <input
                          name="source"
                          required
                          maxLength={2000}
                          placeholder="Ví dụ: log giả lập, thời điểm kiểm tra"
                        />
                      </label>
                      <label>
                        Kết quả kiểm tra
                        <textarea
                          name="finding"
                          rows={3}
                          required
                          maxLength={4000}
                        />
                      </label>
                      <label>
                        Kết luận
                        <select name="conclusion" defaultValue="UNVERIFIED">
                          <option value="UNVERIFIED">Chưa đủ bằng chứng</option>
                          <option value="VERIFIED">Đã xác minh</option>
                          <option value="CONFLICTED">Có mâu thuẫn</option>
                        </select>
                      </label>
                      <button>Lưu xác minh</button>
                    </fieldset>
                  </form>
                )}
              <details>
                <summary>
                  Lịch sử xác minh (
                  {
                    data.verifications.filter((v) => v.claimId === claim.id)
                      .length
                  }
                  )
                </summary>
                {data.verifications
                  .filter((v) => v.claimId === claim.id)
                  .map((v) => (
                    <div key={v.id} className="history-entry">
                      <p>
                        <strong>{v.conclusion}</strong> ·{" "}
                        {formatTime(v.createdAt)}
                      </p>
                      <p className="question-text">Nguồn: {v.source}</p>
                      <p className="question-text">{v.finding}</p>
                      <p className="muted">Operator: {actorLabel(v.operatorId)}</p>
                    </div>
                  ))}
              </details>
            </article>
          ))
        ) : (
          <p>Chưa có lời khai cần xác minh.</p>
        )}
      </section>}
      {(screen === "all" || screen === "proposal") && actor.role === "OPERATOR" && status === "PENDING_VERIFICATION" && (
        <section>
          <h2>Tạo đề xuất gửi duyệt</h2>
          {claims.some(claim => !data.verifications.some(v => v.claimId === claim.id)) && <p className="notice">Hãy lưu xác minh cho từng lời khai ở bước trước để mở form đề xuất.</p>}
          <p>
            Cần ghi nhận xác minh cho từng lời khai. DENY là đề xuất từ chối yêu
            cầu thí sinh, vẫn cần Approver duyệt.
          </p>
          <form
            onSubmit={(event) => {
              const f = new FormData(event.currentTarget);
              void submit(event, `/api/cases/${caseId}/proposals`, {
                outcome: f.get("outcome"),
                content: f.get("content"),
                rationale: f.get("rationale"),
                clauseIds: f.getAll("clauseIds"),
                conflictResolution: f.get("conflictResolution"),
              });
            }}
          >
            <fieldset disabled={busy || claims.some(claim => !data.verifications.some(v => v.claimId === claim.id))}>
              <label>
                Phương án
                <select name="outcome" defaultValue="DENY">
                  <option value="DENY">DENY — Không chấp thuận yêu cầu</option>
                  <option value="GRANT">GRANT — Chấp thuận yêu cầu</option>
                </select>
              </label>
              <label>
                Nội dung đề xuất
                <textarea name="content" required maxLength={8000} rows={4} />
              </label>
              <label>
                Căn cứ và lý do
                <textarea name="rationale" required maxLength={4000} rows={3} />
              </label>
              <fieldset>
                <legend>Điều khoản áp dụng</legend>
                {data.clauses.length ? (
                  data.clauses.map((c) => (
                    <label className="checkbox" key={c.id}>
                      <input type="checkbox" name="clauseIds" value={c.id} />
                      <span>
                        <strong>
                          {c.code} · {c.version}
                        </strong>
                        <br />
                        {c.text}
                      </span>
                    </label>
                  ))
                ) : (
                  <p className="notice">
                    Chưa có điều khoản hiệu lực. Cần bổ sung thể lệ trước khi
                    gửi duyệt.
                  </p>
                )}
              </fieldset>
              <label>
                Cách xử lý mâu thuẫn{" "}
                {evidence === "CONFLICTED" ? "(bắt buộc)" : "(nếu có)"}
                <textarea
                  name="conflictResolution"
                  required={evidence === "CONFLICTED"}
                  maxLength={4000}
                  rows={3}
                  placeholder="Điều khoản nào được áp dụng và vì sao?"
                />
              </label>
              <button disabled={!data.clauses.length}>
                Gửi đề xuất cho Approver
              </button>
            </fieldset>
          </form>
        </section>
      )}
      {(screen === "all" || screen === "review") && status === "PENDING_APPROVAL" && (
        <section>
          <h2>Đang chờ Approver</h2>
          <p>Bằng chứng và đề xuất được khóa trong lúc chờ duyệt.</p>
          {latest && <article className="workflow-card"><h3>Nội dung cần duyệt</h3><p className="question-text">{latest.content}</p><p className="question-text">Căn cứ: {latest.rationale}</p><span className="badge">{latest.outcome}</span></article>}
          {actor.role === "APPROVER" &&
            latest &&
            !latestDecision &&
            actor.id !== latest.createdBy && (
              <form
                onSubmit={(event) => {
                  const f = new FormData(event.currentTarget);
                  void submit(event, `/api/proposals/${latest.id}/decision`, {
                    decision: f.get("decision"),
                    reason: f.get("reason"),
                  });
                }}
              >
                <fieldset disabled={busy}>
                  <label>
                    Quyết định
                    <select name="decision" defaultValue="REJECT">
                      <option value="REJECT">
                        Từ chối đề xuất, trả về Operator
                      </option>
                      <option value="APPROVE">Duyệt đề xuất</option>
                    </select>
                  </label>
                  <label>
                    Lý do quyết định
                    <textarea
                      name="reason"
                      required
                      maxLength={4000}
                      rows={4}
                    />
                  </label>
                  <button>Lưu quyết định</button>
                </fieldset>
              </form>
            )}
          {actor.id === latest?.createdBy && (
            <p className="notice">Người tạo đề xuất không được tự duyệt.</p>
          )}
        </section>
      )}
      {(screen === "all" || screen === "review") && status === "APPROVED" && (
        <section>
          <h2>Đề xuất đã được duyệt</h2>
          <p>
            Chưa phát hành bản chính thức. Approver có thể kiểm tra nội dung và
            phát hành ở bước tiếp theo.
          </p>
        </section>
      )}
      {(screen === "all" || screen === "review") && <section>
        <h2>Lịch sử đề xuất và quyết định</h2>
        {data.proposals.length ? (
          data.proposals.map((p) => {
            const decision = data.approvals.find((a) => a.proposalId === p.id);
            const snapshot = snapshotSchema.safeParse(p.clauseSnapshot);
            return (
              <article className="workflow-card" key={p.id}>
                <div className="badges">
                  <span className="badge">{p.outcome}</span>
                  <span className="badge">
                    {decision
                      ? decision.decision === "APPROVE"
                        ? "Đã duyệt"
                        : "Đề xuất bị từ chối"
                      : "Chờ duyệt"}
                  </span>
                </div>
                <h3 className="question-text">{p.content}</h3>
                <p className="question-text">Căn cứ: {p.rationale}</p>
                <p className="muted">
                  {formatTime(p.createdAt)} · Operator: {actorLabel(p.createdBy)}
                </p>
                {snapshot.success && (
                  <details>
                    <summary>Điều khoản và bằng chứng tại lúc đề xuất</summary>
                    {snapshot.data.clauses.map((c) => (
                      <blockquote key={c.id}>
                        <p>{c.text}</p>
                        <cite>
                          {c.code} · {c.version}
                        </cite>
                      </blockquote>
                    ))}
                    <p>
                      Trạng thái: {snapshot.data.evidenceStatus} ·{" "}
                      {snapshot.data.verificationIds.length} bản ghi xác minh
                    </p>
                    {snapshot.data.conflictResolution && (
                      <p className="question-text">
                        Xử lý mâu thuẫn: {snapshot.data.conflictResolution}
                      </p>
                    )}
                  </details>
                )}
                {decision && (
                  <div className="history-entry">
                    <p className="question-text">
                      <strong>
                        Lý do{" "}
                        {decision.decision === "APPROVE" ? "duyệt" : "từ chối"}:
                      </strong>{" "}
                      {decision.reason}
                    </p>
                    <p className="muted">
                      {formatTime(decision.createdAt)} · Approver:{" "}
                      {actorLabel(decision.approverId)}
                    </p>
                  </div>
                )}
              </article>
            );
          })
        ) : (
          <p>Chưa có đề xuất.</p>
        )}
      </section>}
    </>
  );
}
