import type { Role } from "../../domain/authority";
import { portalHome } from "../../domain/portals";
import { PublicationPanel } from "../workflow/publication-panel";
import { publicationData } from "../../server/services/publish";
import { WorkflowPanel } from "../workflow/workflow-panel";
import { getWorkflow } from "../../server/services/workflow";
import Link from "next/link";
import { z } from "zod";
import { caseSteps, defaultCaseStep } from "../../domain/case-steps";
import { CaseProgress } from "./case-progress";
import { notFound, redirect } from "next/navigation";
import { requirePortal } from "../../server/auth/auth";
import { caseDetail } from "../../server/services/cases";
import { HttpError } from "../../server/http/http";
import { statusLabels } from "./case-list";
export async function CaseDetailPage({ id, role, step }: { id: string; role: Role; step?: string }) {
  const actor = await requirePortal(role);
  if (!z.string().uuid().safeParse(id).success) notFound();
  let data: Awaited<ReturnType<typeof caseDetail>>;
  try {
    data = await caseDetail(actor, id);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) notFound();
    return (
      <main>
        <h1>Chưa tải được ca</h1>
        <p>Cơ sở dữ liệu chưa sẵn sàng. Vui lòng thử lại sau.</p>
        <Link href="/">Quay lại →</Link>
      </main>
    );
  }
  const base = `${portalHome(role)}/cases/${id}`;
  if (!step) redirect(`${base}/${defaultCaseStep(role, data.item.status)}`);
  const steps = caseSteps[role];
  const stepIndex = steps.findIndex((item) => item.key === step);
  if (stepIndex === -1) notFound();
  const title = steps[stepIndex].label;
  let workflow: Awaited<ReturnType<typeof getWorkflow>> | null = null;
  let workflowUnavailable = false;
  if (actor.role !== "PARTICIPANT") {
    try {
      workflow = await getWorkflow(actor, id);
    } catch {
      workflowUnavailable = true;
    }
  }
  let publication: Awaited<ReturnType<typeof publicationData>> | null = null;
  if (actor.role !== "PARTICIPANT") {
    try {
      publication = await publicationData(actor, id);
    } catch {
      workflowUnavailable = true;
    }
  }
  const latestProposal = workflow?.proposals[0];
  const latestApproved =
    latestProposal &&
    workflow?.approvals.some(
      (a) => a.proposalId === latestProposal.id && a.decision === "APPROVE",
    )
      ? latestProposal
      : null;
  return (
    <main>
      <Link href={portalHome(actor.role)}>← Quay lại danh sách</Link>
      <h1 className="detail-title">{title}</h1>
      <CaseProgress role={role} caseId={id} step={step} status={data.item.status} />
      <section>
        <div className="badges">
          <span className="badge">{statusLabels[data.item.status]}</span>
          <span className={`badge ${data.item.evidenceStatus.toLowerCase()}`}>
            {data.item.evidenceStatus}
          </span>
        </div>
        <h2 className="question-text">{data.item.question}</h2>
        <p className="muted">Mã ca: {id}</p>
        {data.answer ? (
          <>
            <h3>AI trả lời theo điều khoản</h3>
            <p className="question-text">{data.answer}</p>
            <p className="muted">
              Đây là câu trả lời hỗ trợ, không phải quyết định chính thức của
              BTC.
            </p>
          </>
        ) : data.hasPublishedDecision ? (
          <p className="notice">
            <Link href={`/official/${id}`}>Mở quyết định đã công bố →</Link>
            {data.item.status !== "PUBLISHED" &&
              " · Bản hiện tại vẫn có hiệu lực trong khi BTC xử lý đính chính."}
          </p>
        ) : (
          <p className="notice">
            Ca đang chờ BTC xử lý. Chưa có kết luận chính thức.
            {data.aiError ? " AI chưa sẵn sàng; câu hỏi đã được lưu." : ""}
          </p>
        )}
      </section>
      {(step === "evidence" || step === "proposal" || step === "tracking" || (step === "result" && !!data.answer)) && <section>
        <h2>Điều khoản liên quan</h2>
        {data.citations.length ? (
          data.citations.map((c, i) => (
            <blockquote key={i}>
              <p>{c.quote}</p>
              <cite>
                {c.code} · Phiên bản {c.version}
              </cite>
            </blockquote>
          ))
        ) : (
          <p>Chưa có trích dẫn được kiểm chứng.</p>
        )}
      </section>}
      {publication && (step === "publication" || step === "delivery") && (
        <PublicationPanel
          actor={actor}
          caseId={id}
          status={data.item.status}
          approved={
            latestApproved
              ? { id: latestApproved.id, content: latestApproved.content }
              : null
          }
          screen={role === "APPROVER" ? step as "publication" | "delivery" : "all"}
          nextPath={role === "APPROVER" && step === "publication" ? `${base}/delivery` : role === "OPERATOR" ? `${base}/evidence` : undefined}
          data={publication}
        />
      )}
      {workflow && (step === "evidence" || step === "proposal" || step === "review") && (
        <WorkflowPanel
          actor={actor}
          caseId={id}
          status={data.item.status}
          evidence={data.item.evidenceStatus}
          claims={data.claims}
          screen={step as "evidence" | "proposal" | "review"}
          nextPath={step === "proposal" ? `${base}/review` : role === "APPROVER" && step === "review" ? `${base}/publication` : undefined}
          data={workflow}
        />
      )}
      {step === "proposal" && data.item.status !== "PENDING_VERIFICATION" && <section><p className="notice">Đề xuất đang được xử lý hoặc đã hoàn tất.</p></section>}
      {step === "review" && data.item.status === "PENDING_VERIFICATION" && <section><p className="notice">Đang chờ Operator xác minh và gửi đề xuất.</p></section>}
      {workflowUnavailable && (
        <section>
          <p className="notice">
            Chưa tải được hồ sơ xử lý. Hãy tải lại trang trước khi thao tác.
          </p>
        </section>
      )}
      <div className="step-navigation">
        <Link className="button secondary" href={portalHome(role)}>
          Về danh sách
        </Link>
        {stepIndex > 0 && (
          <Link
            className="button secondary"
            href={`${base}/${steps[stepIndex - 1].key}`}
          >
            ← Bước trước
          </Link>
        )}
        {stepIndex < steps.length - 1 && (
          <Link
            className="button"
            href={`${base}/${steps[stepIndex + 1].key}`}
          >
            Bước tiếp theo →
          </Link>
        )}
      </div>
    </main>
  );
}
