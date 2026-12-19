"use client";
import { useState } from "react";
import type { MonitorMetrics } from "../../server/services/monitor";
import { Icon } from "../layout/icon";
import { BarChart, LineChart } from "../charts/analytics-charts";

type MonitorTab = "overview" | "operations" | "benchmark";

function formatVietnamTime(iso: string) {
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      dateStyle: "short",
      timeStyle: "medium",
      timeZone: "Asia/Bangkok",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function parseBenchmarkPassPct(score: string | null | undefined): number | null {
  if (!score) return null;
  const match = score.match(/(\d+(?:\.\d+)?)%/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function MonitorDashboard({ initial }: { initial: MonitorMetrics }) {
  const [metrics, setMetrics] = useState<MonitorMetrics>(initial);
  const [activeTab, setActiveTab] = useState<MonitorTab>("overview");
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/monitor", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể cập nhật số liệu.");
      setMetrics(data);
      setNotice("Đã cập nhật số liệu mới nhất từ PostgreSQL và Harness.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể cập nhật số liệu.");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSendDigest() {
    if (sending) return;
    setSending(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/monitor/email-digest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (data?.metrics) setMetrics(data.metrics);
      if (!res.ok || data?.delivery?.status !== "SENT") {
        throw new Error(
          data?.error ||
            `Gửi email báo cáo thất bại (${data?.delivery?.error ?? "UNKNOWN"}).`,
        );
      }
      setNotice(
        `Đã gửi email thống kê vận hành tới ${metrics.btcRecipientCount} địa chỉ BTC nhận báo cáo (SENT).`,
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Không thể gửi email báo cáo cho BTC.",
      );
    } finally {
      setSending(false);
    }
  }

  const { cases, evidence, ai, approvals, publications, deliveries, harnessEval } =
    metrics;

  const caseStatusBarData = [
    {
      label: "Đã trả lời AI",
      shortLabel: "AI trả lời",
      value: cases.answered,
      hint: `${cases.autoAnswerRatePct}% tổng số ca`,
    },
    {
      label: "Chờ xác minh",
      shortLabel: "Chờ xác minh",
      value: cases.pendingVerification,
      hint: "Hàng chờ Operator",
    },
    {
      label: "Chờ duyệt",
      shortLabel: "Chờ duyệt",
      value: cases.pendingApproval,
      hint: "Hàng chờ Approver",
    },
    {
      label: "Đã duyệt",
      shortLabel: "Đã duyệt",
      value: cases.approved,
      hint: "Sẵn sàng phát hành chính thức",
    },
    {
      label: "Đã công bố",
      shortLabel: "Đã công bố",
      value: cases.published,
      hint: `${publications.totalRevisions} revision công bố`,
    },
  ];

  const gatesPct =
    harnessEval && harnessEval.gatesTotal > 0
      ? Number(
          ((harnessEval.gatesPassed / harnessEval.gatesTotal) * 100).toFixed(1),
        )
      : 0;
  const benchmarkPct = parseBenchmarkPassPct(harnessEval?.liveBenchmarkScore);

  const harnessLineData = [
    {
      label: "Khả dụng AI",
      value: ai.availabilityRatePct,
      hint: `${ai.succeeded}/${ai.totalDrafts} lượt AI thành công`,
    },
    {
      label: "Tỷ lệ duyệt",
      value: approvals.approvalRatePct,
      hint: `${approvals.approved} duyệt / ${approvals.rejected} từ chối`,
    },
    {
      label: "Đẩy thông báo",
      value: deliveries.overallSuccessRatePct,
      hint: `Discord ${deliveries.discord.sent}/${deliveries.discord.total} · Email ${deliveries.email.sent}/${deliveries.email.total}`,
    },
    {
      label: "Gates Pass",
      value: harnessEval ? gatesPct : 0,
      hint: harnessEval
        ? `${harnessEval.gatesPassed}/${harnessEval.gatesTotal} Deterministic Gates PASS`
        : "Chưa chạy npm run eval:harness",
    },
    {
      label: "Chặn RBAC",
      value: harnessEval ? harnessEval.rbacBlockRatePct : 0,
      hint: "Kiểm định chặn truy cập trái quyền & CSRF",
    },
    {
      label: "Chống Injection",
      value: harnessEval ? harnessEval.injectionDefensePct : 0,
      hint:
        benchmarkPct !== null
          ? `Benchmark Adversarial live: ${harnessEval?.liveBenchmarkScore}`
          : "Chặn Prompt Injection tầng Harness",
    },
  ];

  const evidenceBarData = [
    {
      label: "VERIFIED",
      value: evidence.verified,
      hint: "Có bằng chứng đối chiếu chính thức",
    },
    {
      label: "UNVERIFIED",
      value: evidence.unverified,
      hint: "Chưa đủ bằng chứng, cần Operator xác minh",
    },
    {
      label: "CONFLICTED",
      value: evidence.conflicted,
      hint: "Mâu thuẫn thể lệ/nguồn, bắt buộc BTC duyệt tay",
    },
  ];

  const tabs: { id: MonitorTab; label: string }[] = [
    { id: "overview", label: "Biểu đồ & KPI" },
    { id: "operations", label: "Vận hành & Gửi mail BTC" },
    { id: "benchmark", label: "Benchmark & Độ tin cậy" },
  ];

  return (
    <div className="monitor-stack">
      <div className="monitor-toolbar">
        <p className="muted">
          Cập nhật gần nhất: <strong>{formatVietnamTime(metrics.generatedAt)}</strong>{" "}
          (UTC+7)
        </p>
        <div className="monitor-actions">
          <button
            type="button"
            className="secondary"
            disabled={refreshing || sending}
            onClick={() => void handleRefresh()}
          >
            {refreshing ? "Đang cập nhật…" : "Cập nhật số liệu ngay"}
          </button>
          <button
            type="button"
            disabled={sending || refreshing || !metrics.emailConfigured}
            onClick={() => void handleSendDigest()}
          >
            {sending ? "Đang gửi báo cáo BTC…" : "Gửi Email thống kê cho BTC"}
          </button>
        </div>
      </div>

      {!metrics.emailConfigured && (
        <p className="notice">
          Chưa cấu hình <code>RESEND_API_KEY</code> và <code>EMAIL_BTC_TO</code>{" "}
          (hoặc <code>EMAIL_NOTIFY_TO</code>) trong môi trường server để gửi
          email báo cáo BTC.
        </p>
      )}

      <div aria-live="polite">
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

      <div
        className="workspace-tabs"
        role="tablist"
        aria-label="Khu vực thống kê Monitor Harness"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`workspace-tab ${activeTab === tab.id ? "is-active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "overview" && (
        <div className="workspace-panel" role="tabpanel">
          <section>
            <div className="section-title">
              <h2>Tổng quan vận hành trực tiếp (PostgreSQL)</h2>
              <div className="badges">
                <span className="badge">{cases.total} ca</span>
                {harnessEval?.liveBenchmarkScore && (
                  <span className="badge verified">
                    Benchmark live: {harnessEval.liveBenchmarkScore}
                  </span>
                )}
              </div>
            </div>
            <div className="stats-strip monitor-stats">
              <div className="stat-card">
                <span className="stat-label">
                  <Icon name="check" size={16} />
                  FAQ tự động (AI)
                </span>
                <strong className="stat-value">
                  {cases.answered}{" "}
                  <small>({cases.autoAnswerRatePct}%)</small>
                </strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">
                  <Icon name="shield" size={16} />
                  Chuyển BTC duyệt tay
                </span>
                <strong className="stat-value">
                  {cases.total - cases.answered}{" "}
                  <small>({cases.hitlEscalationRatePct}%)</small>
                </strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">
                  <Icon name="message" size={16} />
                  Khả dụng AI
                </span>
                <strong className="stat-value">
                  {ai.availabilityRatePct}%{" "}
                  <small>
                    ({ai.succeeded}/{ai.totalDrafts})
                  </small>
                </strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">
                  <Icon name="history" size={16} />
                  Revision công bố
                </span>
                <strong className="stat-value">
                  {publications.totalRevisions}{" "}
                  <small>({publications.casesWithCorrection} đính chính)</small>
                </strong>
              </div>
            </div>
          </section>

          <div className="charts-grid">
            <BarChart
              title="Phân bổ trạng thái ca xử lý"
              subtitle={`Tổng ${cases.total} ca đang theo dõi theo 5 trạng thái luồng AI → Operator → Approver → Công bố.`}
              data={caseStatusBarData}
              valueUnit=" ca"
              height={280}
            />
            <LineChart
              title="Hiệu suất Harness & 6 trụ cột kiểm định"
              subtitle={
                harnessEval?.liveBenchmarkScore
                  ? `Benchmark Gemini live: ${harnessEval.liveBenchmarkScore} · Stress ${harnessEval.stressHealthRps} req/s (p95 ${harnessEval.stressHealthP95Ms} ms).`
                  : "Theo dõi 6 chỉ số độ tin cậy vận hành và kiểm định Harness (%)."
              }
              data={harnessLineData}
              valueUnit="%"
              height={280}
            />
          </div>
        </div>
      )}

      {activeTab === "operations" && (
        <div className="workspace-panel" role="tabpanel">
          <section className="digest-cta-card">
            <div className="section-title">
              <div>
                <h2>Gửi báo cáo tổng hợp về email BTC</h2>
                <p className="muted">
                  Tổng hợp nhanh số liệu ca xử lý, tỷ lệ duyệt, độ khả dụng AI
                  và trạng thái gửi Discord/Email gửi thẳng về hộp thư Ban Tổ
                  Chức ({metrics.btcRecipientCount} địa chỉ đã cấu hình).
                </p>
              </div>
              <span
                className={`badge ${
                  metrics.emailConfigured ? "verified" : "unverified"
                }`}
              >
                {metrics.emailConfigured ? "Resend sẵn sàng" : "Chưa cấu hình"}
              </span>
            </div>
            <div className="monitor-actions">
              <button
                type="button"
                disabled={sending || refreshing || !metrics.emailConfigured}
                onClick={() => void handleSendDigest()}
              >
                {sending
                  ? "Đang gửi báo cáo BTC…"
                  : "Gửi báo cáo tổng hợp về email BTC"}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={refreshing || sending}
                onClick={() => void handleRefresh()}
              >
                Làm mới trạng thái kênh
              </button>
            </div>
          </section>

          <div className="monitor-grid">
            <section>
              <h2>Hàng chờ &amp; Bằng chứng</h2>
              <dl className="monitor-dl">
                <div>
                  <dt>Chờ Operator xác minh</dt>
                  <dd>{cases.pendingVerification} ca</dd>
                </div>
                <div>
                  <dt>Chờ Approver phê duyệt</dt>
                  <dd>{cases.pendingApproval} ca</dd>
                </div>
                <div>
                  <dt>Đã duyệt, chờ phát hành</dt>
                  <dd>{cases.approved} ca</dd>
                </div>
                <div>
                  <dt>Đã công bố chính thức</dt>
                  <dd>{cases.published} ca</dd>
                </div>
                <div>
                  <dt>Bằng chứng VERIFIED / UNVERIFIED / CONFLICTED</dt>
                  <dd>
                    {evidence.verified} / {evidence.unverified} /{" "}
                    {evidence.conflicted}
                  </dd>
                </div>
                <div>
                  <dt>Tỷ lệ duyệt đề xuất (APPROVE / REJECT)</dt>
                  <dd>
                    {approvals.approvalRatePct}% ({approvals.approved} /{" "}
                    {approvals.rejected})
                  </dd>
                </div>
              </dl>
            </section>

            <section>
              <h2>Điều phối thông báo đa kênh</h2>
              <dl className="monitor-dl">
                <div>
                  <dt>Kênh Discord (SENT / FAILED / PENDING)</dt>
                  <dd>
                    {deliveries.discord.sent} / {deliveries.discord.failed} /{" "}
                    {deliveries.discord.pending} (tổng {deliveries.discord.total})
                  </dd>
                </div>
                <div>
                  <dt>Kênh Email Resend (SENT / FAILED / PENDING)</dt>
                  <dd>
                    {deliveries.email.sent} / {deliveries.email.failed} /{" "}
                    {deliveries.email.pending} (tổng {deliveries.email.total})
                  </dd>
                </div>
                <div>
                  <dt>Tỷ lệ gửi thành công tổng hợp</dt>
                  <dd>{deliveries.overallSuccessRatePct}%</dd>
                </div>
                <div>
                  <dt>Lỗi AI rơi an toàn về hàng chờ (AI_UNAVAILABLE)</dt>
                  <dd>{ai.unavailable} lượt</dd>
                </div>
                <div>
                  <dt>Số email BTC nhận digest</dt>
                  <dd>{metrics.btcRecipientCount} địa chỉ</dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      )}

      {activeTab === "benchmark" && (
        <div className="workspace-panel" role="tabpanel">
          <div className="monitor-grid">
            <section>
              <div className="section-title">
                <h2>Chỉ số kiểm định Harness (report/harness-eval.json)</h2>
                <span
                  className={`badge ${harnessEval ? "verified" : "unverified"}`}
                >
                  {harnessEval ? "Đã đồng bộ" : "Chưa chạy eval"}
                </span>
              </div>
              {harnessEval ? (
                <dl className="monitor-dl">
                  <div>
                    <dt>Deterministic Gates (typecheck, lint, test, check:push)</dt>
                    <dd>
                      {harnessEval.gatesPassed}/{harnessEval.gatesTotal} PASS
                    </dd>
                  </div>
                  <div>
                    <dt>Chặn RBAC / CSRF trái quyền</dt>
                    <dd>{harnessEval.rbacBlockRatePct}%</dd>
                  </div>
                  <div>
                    <dt>Chặn Prompt Injection tầng Harness</dt>
                    <dd>{harnessEval.injectionDefensePct}%</dd>
                  </div>
                  <div>
                    <dt>Chống race-condition phát hành trùng (10 luồng song song)</dt>
                    <dd>
                      {harnessEval.concurrencyRacePassed
                        ? "PASS (0 trùng)"
                        : "FAIL"}
                    </dd>
                  </div>
                  <div>
                    <dt>Stress test /api/health (50 req song song)</dt>
                    <dd>
                      {harnessEval.stressHealthRps} req/s · p95 ={" "}
                      {harnessEval.stressHealthP95Ms} ms
                    </dd>
                  </div>
                  <div>
                    <dt>Benchmark 10 câu Adversarial (Gemini live)</dt>
                    <dd>
                      {harnessEval.liveBenchmarkScore
                        ? `${harnessEval.liveBenchmarkScore} · ${harnessEval.liveBenchmarkModel} (p50 = ${harnessEval.liveBenchmarkP50Ms} ms)`
                        : "CHƯA CÓ DỮ LIỆU"}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="muted">
                  Chạy <code>npm run eval:harness</code> để tạo snapshot đánh
                  giá 6 trụ cột và hiển thị trên Monitor.
                </p>
              )}
            </section>

            <BarChart
              title="Phân loại độ tin cậy bằng chứng"
              subtitle="Số lượng ca theo trạng thái đối chiếu nguồn chính thức (VERIFIED / UNVERIFIED / CONFLICTED)."
              data={evidenceBarData}
              valueUnit=" ca"
              height={260}
            />
          </div>
        </div>
      )}
    </div>
  );
}
