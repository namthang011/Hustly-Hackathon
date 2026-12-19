import Link from "next/link";
import type { Role } from "../../domain/authority";
import { caseSteps, defaultCaseStep } from "../../domain/case-steps";
import { portalCase } from "../../domain/portals";

export function CaseProgress({ role, caseId, step, status }: { role: Role; caseId: string; step: string; status: string }) {
  const steps = caseSteps[role];
  const current = steps.findIndex(item => item.key === step);
  const active = steps.findIndex(item => item.key === defaultCaseStep(role, status));
  const href = (key: string) => `${portalCase(role, caseId)}/${key}`;
  return <>
    <nav aria-label="Tiến trình xử lý ca" className="case-progress">
      <ol>{role === "PARTICIPANT" && <li><Link href="/participant/new"><span className="step-number">1</span><span>Gửi câu hỏi<small>Đã gửi</small></span></Link></li>}{steps.map((item, index) => <li key={item.key} className={index === current ? "selected" : ""}>
        <Link href={href(item.key)} aria-current={index === current ? "step" : undefined}>
          <span className="step-number">{index + (role === "PARTICIPANT" ? 2 : 1)}</span><span>{item.label}<small>{index === active ? "Bước hiện tại" : index < active ? "Đã qua bước này" : ""}</small></span>
        </Link>
      </li>)}</ol>
    </nav>
    <div className="step-navigation">
      {current > 0 ? <Link className="button secondary" href={href(steps[current - 1].key)}>← Bước trước</Link> : <span />}
      {current < steps.length - 1 && <Link className="button secondary" href={href(steps[current + 1].key)}>Bước tiếp theo →</Link>}
    </div>
  </>;
}
