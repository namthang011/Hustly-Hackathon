import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { demoUsers } from "../../src/domain/demo-users";
import {
  buildBtcDigestContent,
  computeMonitorStats,
  requireBtcMonitorRole,
} from "../../src/server/services/monitor";
import { MonitorDashboard } from "../../src/components/cases/monitor-dashboard";

const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  getMonitorMetrics: vi.fn(),
  sendBtcDigestEmail: vi.fn(),
}));

vi.mock("../../src/server/auth/auth", () => ({
  currentUser: mocks.currentUser,
}));
vi.mock("../../src/server/services/monitor", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../src/server/services/monitor")>();
  return {
    ...actual,
    getMonitorMetrics: mocks.getMonitorMetrics,
    sendBtcDigestEmail: mocks.sendBtcDigestEmail,
  };
});

import { GET as monitorGet } from "../../src/app/api/monitor/route";
import { POST as digestPost } from "../../src/app/api/monitor/email-digest/route";
import { resetRateLimits } from "../../src/server/http/rate-limit";

beforeEach(() => {
  vi.resetAllMocks();
  resetRateLimits();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Monitor Harness & Báo cáo Email thống kê cho BTC", () => {
  it("tính đúng toàn bộ tỷ lệ % từ dữ liệu DB và xử lý an toàn khi rỗng", () => {
    const empty = computeMonitorStats({
      caseRows: [],
      draftRows: [],
      approvalRows: [],
      revisionRows: [],
      deliveryRows: [],
      harnessEval: null,
      env: {},
    });
    expect(empty.cases.total).toBe(0);
    expect(empty.cases.autoAnswerRatePct).toBe(0);
    expect(empty.deliveries.overallSuccessRatePct).toBe(0);

    const stats = computeMonitorStats({
      caseRows: [
        { status: "ANSWERED", evidenceStatus: "VERIFIED" },
        { status: "PENDING_VERIFICATION", evidenceStatus: "UNVERIFIED" },
        { status: "PENDING_APPROVAL", evidenceStatus: "CONFLICTED" },
        { status: "PUBLISHED", evidenceStatus: "VERIFIED" },
      ],
      draftRows: [{ error: null }, { error: null }, { error: "AI_UNAVAILABLE" }],
      approvalRows: [{ decision: "APPROVE" }, { decision: "REJECT" }],
      revisionRows: [
        { caseId: "c1", revisionNo: 1 },
        { caseId: "c1", revisionNo: 2 },
      ],
      deliveryRows: [
        { channel: "DISCORD", status: "SENT" },
        { channel: "EMAIL", status: "SENT" },
        { channel: "EMAIL", status: "FAILED" },
      ],
      harnessEval: {
        at: "2026-12-19T06:34:00Z",
        gatesPassed: 5,
        gatesTotal: 5,
        rbacBlockRatePct: 100,
        injectionDefensePct: 100,
        concurrencyRacePassed: true,
        stressHealthP95Ms: 271.16,
        stressHealthRps: 177.1,
        liveBenchmarkScore: "9/10 (90%)",
        liveBenchmarkModel: "gemini-3.5-flash-lite",
        liveBenchmarkP50Ms: 798,
      },
      env: {
        RESEND_API_KEY: "test-key",
        EMAIL_BTC_TO: "btc1@example.com, btc2@example.com",
      },
    });

    expect(stats.cases.autoAnswerRatePct).toBe(25);
    expect(stats.cases.hitlEscalationRatePct).toBe(75);
    expect(stats.ai.availabilityRatePct).toBe(66.7);
    expect(stats.approvals.approvalRatePct).toBe(50);
    expect(stats.publications.casesWithCorrection).toBe(1);
    expect(stats.deliveries.overallSuccessRatePct).toBe(66.7);
    expect(stats.btcRecipientCount).toBe(2);

    const digest = buildBtcDigestContent(stats, "http://localhost:3000/monitor");
    expect(digest.subject).toContain("4 ca");
    expect(digest.text).toContain("9/10 (90%)");
    expect(digest.html).toContain("http://localhost:3000/monitor");

    const html = renderToStaticMarkup(
      createElement(MonitorDashboard, { initial: stats }),
    );
    expect(html).toContain("Gửi Email thống kê cho BTC");
    expect(html).toContain("Cập nhật số liệu ngay");
    expect(html).toContain("9/10 (90%)");
  });

  it("chặn Anonymous (401) và Participant (403) ở cả /api/monitor lẫn /api/monitor/email-digest", async () => {
    expect(() => requireBtcMonitorRole(demoUsers[0])).toThrow();
    expect(() => requireBtcMonitorRole(demoUsers[1])).not.toThrow();
    expect(() => requireBtcMonitorRole(demoUsers[2])).not.toThrow();

    mocks.currentUser.mockResolvedValue(null);
    expect((await monitorGet()).status).toBe(401);

    mocks.currentUser.mockResolvedValue(demoUsers[0]);
    mocks.getMonitorMetrics.mockRejectedValueOnce({ status: 403 });
    expect(
      (
        await digestPost(
          new Request("http://localhost/api/monitor/email-digest", {
            method: "POST",
            headers: { Origin: "http://localhost" },
          }),
        )
      ).status,
    ).toBe(403);
  });

  it("cho phép BTC Operator/Approver gửi báo cáo thống kê qua /api/monitor/email-digest", async () => {
    mocks.currentUser.mockResolvedValue(demoUsers[2]);
    mocks.sendBtcDigestEmail.mockResolvedValue({
      metrics: { cases: { total: 4 } },
      delivery: { status: "SENT", error: null },
    });

    const res = await digestPost(
      new Request("http://localhost/api/monitor/email-digest", {
        method: "POST",
        headers: { Origin: "http://localhost" },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.delivery.status).toBe("SENT");
  });
});
