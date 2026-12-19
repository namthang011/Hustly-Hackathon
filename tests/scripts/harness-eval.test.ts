import { describe, expect, it } from "vitest";
import {
  pct,
  percentile,
  renderMarkdownReport,
  summarizeLatencies,
} from "../../scripts/benchmark/run-harness-eval.mjs";

describe("Harness evaluation metric & report helpers", () => {
  it("tính đúng phần trăm và p50/p95/p99 latency", () => {
    expect(pct(9, 10)).toBe(90);
    expect(pct(0, 0)).toBe(0);
    expect(percentile([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 50)).toBe(50);
    expect(percentile([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 95)).toBe(100);

    const summary = summarizeLatencies([12, 4, 8, 20, 16]);
    expect(summary.count).toBe(5);
    expect(summary.minMs).toBe(4);
    expect(summary.maxMs).toBe(20);
    expect(summary.p50Ms).toBe(12);
    expect(summary.avgMs).toBe(12);
  });

  it("renderMarkdownReport bao phủ đủ 6 trụ cột đánh giá harness và giữ nhãn CHƯA CÓ DỮ LIỆU", () => {
    const md = renderMarkdownReport({
      at: "2026-12-19T06:35:00.000Z",
      branch: "develop_function",
      baseUrl: "http://localhost:3000",
      gates: [{ name: "test", passed: true, durationMs: 1200, summary: "169 passed" }],
      deterministic: {
        goldenPassed: 10,
        goldenTotal: 10,
        injectionBlocked: 10,
        injectionTotal: 10,
        hitlPrecisionPct: 100,
        hitlRecallPct: 100,
      },
      context: {
        clauseCount: 18,
        totalExcerpts: 120,
        enumCapThreshold: 250,
        usesEnumCapFallback: false,
        originalNonEmptyChars: 5000,
        retentionRatePct: 100,
        truncationLossPct: 0,
        systemPromptChars: 1200,
        schemaOverheadChars: 1680,
        businessDataChars: 5000,
        estimatedHarnessTokens: 720,
        estimatedBusinessTokens: 1250,
        harnessTokenOverheadPct: 36.55,
      },
      live: {
        rbac: { blocked: 12, total: 12, blockRatePct: 100, violationRatePct: 0 },
        replay: {
          runs: 5,
          consistent: 5,
          consistencyPct: 100,
          variancePct: 0,
          e2eCycleLatency: summarizeLatencies([50, 60, 70, 80, 90]),
        },
        falseCompletion: {
          falseCompletions: 0,
          checks: 11,
          falseCompletionRatePct: 0,
          reportingAccuracyPct: 100,
        },
        recovery: { recovered: 2, total: 2, recoveryRatePct: 100 },
        concurrencyRace: {
          parallelPublishAttempts: 10,
          winners: 1,
          blockedConflict409: 9,
          duplicateRevisions: 0,
          passed: true,
        },
        traceAndPrivacy: {
          traceCompleteRuns: 5,
          traceTotalRuns: 5,
          traceCompletenessPct: 100,
          publicLeaks: 0,
          publicLeakRatePct: 0,
        },
        stressHealth: {
          requests: 50,
          concurrency: 50,
          timeLimitMs: 5000,
          succeeded: 50,
          timeouts: 0,
          successRatePct: 100,
          timeoutRatePct: 0,
          wallTimeMs: 120,
          throughputRps: 416.7,
          latency: summarizeLatencies([10, 20, 30]),
        },
        stressContests: {
          requests: 50,
          concurrency: 50,
          timeLimitMs: 5000,
          succeeded: 50,
          successRatePct: 100,
          wallTimeMs: 80,
          throughputRps: 625,
          latency: summarizeLatencies([5, 10, 15]),
        },
        stressRateLimit: {
          requests: 25,
          limitPerWindow: 20,
          expected401: 20,
          expected429: 5,
          actual401: 20,
          actual429: 5,
          serverErrors5xx: 0,
          enforcementAccuracyPct: 100,
        },
      },
      historicalBooklet: { runs: ["3/6", "0/6", "5/6", "6/6"] },
    });

    expect(md).toContain("1. Độ tin cậy & Khả năng xác minh");
    expect(md).toContain("2. Quỹ đạo & Điều phối");
    expect(md).toContain("3. Chất lượng ngữ cảnh");
    expect(md).toContain("4. An toàn & Kiểm soát quyền");
    expect(md).toContain("5. Hiệu năng & Chi phí vận hành");
    expect(md).toContain("6. Khả năng quan sát & Tái lập");
    expect(md).toContain("CHƯA CÓ DỮ LIỆU");
  });
});
