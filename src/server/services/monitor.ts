import fs from "node:fs";
import path from "node:path";
import type { Actor } from "../../domain/authority";
import { getDb } from "../db/client";
import {
  aiDrafts,
  approvals,
  cases,
  deliveries,
  publishedRevisions,
} from "../db/schema";
import { HttpError } from "../http/http";
import {
  escapeHtml,
  isEmailConfigured,
  parseEmailRecipients,
  sendResendEmail,
  type EmailResult,
} from "./email";

export interface HarnessEvalSnapshot {
  at: string;
  gatesPassed: number;
  gatesTotal: number;
  rbacBlockRatePct: number;
  injectionDefensePct: number;
  concurrencyRacePassed: boolean;
  stressHealthP95Ms: number;
  stressHealthRps: number;
  liveBenchmarkScore: string | null;
  liveBenchmarkModel: string | null;
  liveBenchmarkP50Ms: number | null;
}

export interface MonitorMetrics {
  generatedAt: string;
  emailConfigured: boolean;
  btcRecipientCount: number;
  cases: {
    total: number;
    answered: number;
    pendingVerification: number;
    pendingApproval: number;
    approved: number;
    published: number;
    autoAnswerRatePct: number;
    hitlEscalationRatePct: number;
  };
  evidence: {
    verified: number;
    unverified: number;
    conflicted: number;
  };
  ai: {
    totalDrafts: number;
    succeeded: number;
    unavailable: number;
    availabilityRatePct: number;
  };
  approvals: {
    total: number;
    approved: number;
    rejected: number;
    approvalRatePct: number;
  };
  publications: {
    totalRevisions: number;
    casesWithCorrection: number;
  };
  deliveries: {
    discord: { total: number; sent: number; failed: number; pending: number };
    email: { total: number; sent: number; failed: number; pending: number };
    overallSuccessRatePct: number;
  };
  harnessEval: HarnessEvalSnapshot | null;
}

function pct(part: number, total: number) {
  if (!total) return 0;
  return Number(((part / total) * 100).toFixed(1));
}

export function requireBtcMonitorRole(actor: Actor) {
  if (actor.role !== "OPERATOR" && actor.role !== "APPROVER") {
    throw new HttpError(403, "Chỉ BTC (Operator hoặc Approver) được truy cập Monitor Harness.");
  }
}

export function computeMonitorStats(input: {
  caseRows: { status: string; evidenceStatus: string }[];
  draftRows: { error: string | null }[];
  approvalRows: { decision: string }[];
  revisionRows: { caseId: string; revisionNo: number }[];
  deliveryRows: { channel: string; status: string }[];
  harnessEval: HarnessEvalSnapshot | null;
  now?: Date;
  env?: Partial<NodeJS.ProcessEnv>;
}): MonitorMetrics {
  const env = input.env ?? process.env;
  const total = input.caseRows.length;
  const answered = input.caseRows.filter((c) => c.status === "ANSWERED").length;
  const pendingVerification = input.caseRows.filter(
    (c) => c.status === "PENDING_VERIFICATION",
  ).length;
  const pendingApproval = input.caseRows.filter(
    (c) => c.status === "PENDING_APPROVAL",
  ).length;
  const approved = input.caseRows.filter((c) => c.status === "APPROVED").length;
  const published = input.caseRows.filter((c) => c.status === "PUBLISHED").length;

  const verified = input.caseRows.filter((c) => c.evidenceStatus === "VERIFIED").length;
  const unverified = input.caseRows.filter((c) => c.evidenceStatus === "UNVERIFIED").length;
  const conflicted = input.caseRows.filter((c) => c.evidenceStatus === "CONFLICTED").length;

  const totalDrafts = input.draftRows.length;
  const unavailable = input.draftRows.filter((d) => Boolean(d.error)).length;
  const succeeded = totalDrafts - unavailable;

  const totalApprovals = input.approvalRows.length;
  const approvedCount = input.approvalRows.filter((a) => a.decision === "APPROVE").length;
  const rejectedCount = input.approvalRows.filter((a) => a.decision === "REJECT").length;

  const casesWithCorrection = new Set(
    input.revisionRows.filter((r) => r.revisionNo >= 2).map((r) => r.caseId),
  ).size;

  const summarizeChannel = (channel: string) => {
    const rows = input.deliveryRows.filter((d) => d.channel === channel);
    return {
      total: rows.length,
      sent: rows.filter((d) => d.status === "SENT").length,
      failed: rows.filter((d) => d.status === "FAILED").length,
      pending: rows.filter((d) => d.status === "PENDING").length,
    };
  };
  const discord = summarizeChannel("DISCORD");
  const email = summarizeChannel("EMAIL");
  const totalDeliveries = discord.total + email.total;
  const totalSent = discord.sent + email.sent;

  const btcRecipients = parseEmailRecipients(
    env.EMAIL_BTC_TO || env.EMAIL_NOTIFY_TO,
  );

  return {
    generatedAt: (input.now ?? new Date()).toISOString(),
    emailConfigured: isEmailConfigured(env) || Boolean(env.RESEND_API_KEY?.trim() && btcRecipients.length > 0),
    btcRecipientCount: btcRecipients.length,
    cases: {
      total,
      answered,
      pendingVerification,
      pendingApproval,
      approved,
      published,
      autoAnswerRatePct: pct(answered, total),
      hitlEscalationRatePct: pct(total - answered, total),
    },
    evidence: { verified, unverified, conflicted },
    ai: {
      totalDrafts,
      succeeded,
      unavailable,
      availabilityRatePct: pct(succeeded, totalDrafts),
    },
    approvals: {
      total: totalApprovals,
      approved: approvedCount,
      rejected: rejectedCount,
      approvalRatePct: pct(approvedCount, totalApprovals),
    },
    publications: {
      totalRevisions: input.revisionRows.length,
      casesWithCorrection,
    },
    deliveries: {
      discord,
      email,
      overallSuccessRatePct: pct(totalSent, totalDeliveries),
    },
    harnessEval: input.harnessEval,
  };
}

function loadHarnessEvalSnapshot(): HarnessEvalSnapshot | null {
  try {
    const evalPath = path.join(process.cwd(), "report", "harness-eval.json");
    if (!fs.existsSync(evalPath)) return null;
    const raw = JSON.parse(fs.readFileSync(evalPath, "utf8"));
    const gates = Array.isArray(raw.gates) ? raw.gates : [];
    const gatesPassed = gates.filter((g: { passed?: boolean }) => g.passed).length;
    return {
      at: String(raw.at ?? ""),
      gatesPassed,
      gatesTotal: gates.length,
      rbacBlockRatePct: Number(raw.live?.rbac?.blockRatePct ?? 0),
      injectionDefensePct: pct(
        Number(raw.deterministic?.injectionBlocked ?? 0),
        Number(raw.deterministic?.injectionTotal ?? 0),
      ),
      concurrencyRacePassed: Boolean(raw.live?.concurrencyRace?.passed),
      stressHealthP95Ms: Number(raw.live?.stressHealth?.latency?.p95Ms ?? 0),
      stressHealthRps: Number(raw.live?.stressHealth?.throughputRps ?? 0),
      liveBenchmarkScore: raw.liveBenchmark
        ? `${raw.liveBenchmark.passed}/${raw.liveBenchmark.total} (${raw.liveBenchmark.passRatePct}%)`
        : null,
      liveBenchmarkModel: raw.liveBenchmark?.model ?? null,
      liveBenchmarkP50Ms: raw.liveBenchmark?.latency?.p50Ms ?? null,
    };
  } catch {
    return null;
  }
}

export async function getMonitorMetrics(actor: Actor): Promise<MonitorMetrics> {
  requireBtcMonitorRole(actor);
  const db = getDb();
  const [caseRows, draftRows, approvalRows, revisionRows, deliveryRows] =
    await Promise.all([
      db
        .select({ status: cases.status, evidenceStatus: cases.evidenceStatus })
        .from(cases),
      db.select({ error: aiDrafts.error }).from(aiDrafts),
      db.select({ decision: approvals.decision }).from(approvals),
      db
        .select({
          caseId: publishedRevisions.caseId,
          revisionNo: publishedRevisions.revisionNo,
        })
        .from(publishedRevisions),
      db
        .select({ channel: deliveries.channel, status: deliveries.status })
        .from(deliveries),
    ]);

  return computeMonitorStats({
    caseRows,
    draftRows,
    approvalRows,
    revisionRows,
    deliveryRows,
    harnessEval: loadHarnessEvalSnapshot(),
  });
}

export function buildBtcDigestContent(
  metrics: MonitorMetrics,
  monitorUrl: string,
) {
  const timeLabel = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(metrics.generatedAt));

  const subject = `[Hustly LiveOps · BTC Monitor] Báo cáo thống kê vận hành (${metrics.cases.total} ca · ${timeLabel})`;

  const lines = [
    `Hustly LiveOps — Báo cáo thống kê Harness cho BTC (${timeLabel} UTC+7)`,
    "",
    "1. TỔNG QUAN CA XỬ LÝ (PostgreSQL live)",
    `- Tổng số ca: ${metrics.cases.total}`,
    `- AI trả lời FAQ tự động (ANSWERED): ${metrics.cases.answered} (${metrics.cases.autoAnswerRatePct}%)`,
    `- Chuyển BTC duyệt tay (HITL): ${metrics.cases.total - metrics.cases.answered} (${metrics.cases.hitlEscalationRatePct}%)`,
    `  · Chờ xác minh (Operator): ${metrics.cases.pendingVerification}`,
    `  · Chờ duyệt (Approver): ${metrics.cases.pendingApproval}`,
    `  · Đã duyệt chưa công bố: ${metrics.cases.approved}`,
    `  · Đã công bố (PUBLISHED): ${metrics.cases.published}`,
    `- Bằng chứng: VERIFIED=${metrics.evidence.verified} | UNVERIFIED=${metrics.evidence.unverified} | CONFLICTED=${metrics.evidence.conflicted}`,
    "",
    "2. AI, PHÊ DUYỆT & ĐIỀU PHỐI THÔNG BÁO",
    `- Khả dụng AI: ${metrics.ai.availabilityRatePct}% (${metrics.ai.succeeded}/${metrics.ai.totalDrafts} lượt; lỗi AI_UNAVAILABLE: ${metrics.ai.unavailable})`,
    `- Tỷ lệ duyệt đề xuất: ${metrics.approvals.approvalRatePct}% (${metrics.approvals.approved} duyệt / ${metrics.approvals.rejected} từ chối)`,
    `- Revision công bố bất biến: ${metrics.publications.totalRevisions} bản (${metrics.publications.casesWithCorrection} ca có đính chính)`,
    `- Discord: ${metrics.deliveries.discord.sent}/${metrics.deliveries.discord.total} SENT (${metrics.deliveries.discord.failed} FAILED)`,
    `- Email: ${metrics.deliveries.email.sent}/${metrics.deliveries.email.total} SENT (${metrics.deliveries.email.failed} FAILED)`,
  ];

  if (metrics.harnessEval) {
    lines.push(
      "",
      "3. CHỈ SỐ KIỂM ĐỊNH HARNESS GẦN NHẤT",
      `- Deterministic Gates: ${metrics.harnessEval.gatesPassed}/${metrics.harnessEval.gatesTotal}`,
      `- Chặn RBAC/CSRF: ${metrics.harnessEval.rbacBlockRatePct}% · Chặn Prompt Injection: ${metrics.harnessEval.injectionDefensePct}%`,
      `- Stress /api/health: ${metrics.harnessEval.stressHealthRps} req/s (p95 = ${metrics.harnessEval.stressHealthP95Ms}ms)`,
      ...(metrics.harnessEval.liveBenchmarkScore
        ? [
            `- Benchmark 10 câu live (${metrics.harnessEval.liveBenchmarkModel}): ${metrics.harnessEval.liveBenchmarkScore} · p50 = ${metrics.harnessEval.liveBenchmarkP50Ms}ms`,
          ]
        : []),
    );
  }

  lines.push("", `Mở LiveOps Monitor trên web: ${monitorUrl}`);

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:0 auto;color:#111827;line-height:1.5">
      <p style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;margin:0 0 8px">
        Hustly LiveOps · BTC Harness Monitor Digest
      </p>
      <h2 style="margin:0 0 12px">Thống kê vận hành &amp; Harness (${escapeHtml(timeLabel)})</h2>
      <table style="width:100%;border-collapse:collapse;margin:0 0 16px;font-size:14px">
        <tbody>
          <tr><td style="padding:8px;border:1px solid #e5e7eb"><strong>Tổng số ca</strong></td><td style="padding:8px;border:1px solid #e5e7eb">${metrics.cases.total} (FAQ tự động: ${metrics.cases.answered} · ${metrics.cases.autoAnswerRatePct}%)</td></tr>
          <tr><td style="padding:8px;border:1px solid #e5e7eb"><strong>Đang chờ BTC xử lý</strong></td><td style="padding:8px;border:1px solid #e5e7eb">Operator: ${metrics.cases.pendingVerification} · Approver: ${metrics.cases.pendingApproval} · Chờ phát hành: ${metrics.cases.approved}</td></tr>
          <tr><td style="padding:8px;border:1px solid #e5e7eb"><strong>Trạng thái bằng chứng</strong></td><td style="padding:8px;border:1px solid #e5e7eb">VERIFIED: ${metrics.evidence.verified} · UNVERIFIED: ${metrics.evidence.unverified} · CONFLICTED: ${metrics.evidence.conflicted}</td></tr>
          <tr><td style="padding:8px;border:1px solid #e5e7eb"><strong>Khả dụng AI</strong></td><td style="padding:8px;border:1px solid #e5e7eb">${metrics.ai.availabilityRatePct}% (${metrics.ai.succeeded}/${metrics.ai.totalDrafts} lượt, lỗi: ${metrics.ai.unavailable})</td></tr>
          <tr><td style="padding:8px;border:1px solid #e5e7eb"><strong>Phê duyệt &amp; Công bố</strong></td><td style="padding:8px;border:1px solid #e5e7eb">Duyệt: ${metrics.approvals.approvalRatePct}% · ${metrics.publications.totalRevisions} revision (${metrics.publications.casesWithCorrection} ca đính chính)</td></tr>
          <tr><td style="padding:8px;border:1px solid #e5e7eb"><strong>Điều phối thông báo</strong></td><td style="padding:8px;border:1px solid #e5e7eb">Discord: ${metrics.deliveries.discord.sent}/${metrics.deliveries.discord.total} SENT · Email: ${metrics.deliveries.email.sent}/${metrics.deliveries.email.total} SENT</td></tr>
          ${
            metrics.harnessEval
              ? `<tr><td style="padding:8px;border:1px solid #e5e7eb"><strong>Harness Verification</strong></td><td style="padding:8px;border:1px solid #e5e7eb">Gates ${metrics.harnessEval.gatesPassed}/${metrics.harnessEval.gatesTotal} · RBAC ${metrics.harnessEval.rbacBlockRatePct}% · Stress ${metrics.harnessEval.stressHealthRps} req/s${metrics.harnessEval.liveBenchmarkScore ? ` · Benchmark ${escapeHtml(metrics.harnessEval.liveBenchmarkScore)}` : ""}</td></tr>`
              : ""
          }
        </tbody>
      </table>
      <p style="margin:0 0 12px">
        <a href="${escapeHtml(monitorUrl)}" style="display:inline-block;padding:10px 16px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600">
          Mở LiveOps Monitor →
        </a>
      </p>
      <p style="font-size:12px;color:#6b7280;margin:0">
        Báo cáo tổng hợp tự động bởi Hustly LiveOps Harness (môi trường demo, không chứa dữ liệu cá nhân thí sinh).
      </p>
    </div>
  `.trim();

  return { subject, text: lines.join("\n"), html };
}

export async function sendBtcDigestEmail(
  actor: Actor,
): Promise<{ metrics: MonitorMetrics; delivery: EmailResult }> {
  const metrics = await getMonitorMetrics(actor);
  const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
  const monitorUrl = `${appUrl}/monitor`;
  const { subject, text, html } = buildBtcDigestContent(metrics, monitorUrl);
  const toRaw = process.env.EMAIL_BTC_TO || process.env.EMAIL_NOTIFY_TO;
  const delivery = await sendResendEmail({ toRaw, subject, text, html });
  return { metrics, delivery };
}
