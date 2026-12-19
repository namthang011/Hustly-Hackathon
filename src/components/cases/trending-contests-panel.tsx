"use client";
import { useState } from "react";
import type { Role } from "../../domain/authority";
import type { TrendingSnapshot } from "../../server/services/trending";
import { BarChart, LineChart } from "../charts/analytics-charts";

type TopN = 5 | 8 | 10;
type ChartMode = "bar" | "line";

function formatViDateTime(iso: string) {
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
    });
  } catch {
    return iso;
  }
}

function compactContestLabel(name: string, rank: number): string {
  const cleaned = name
    .replace(/\b202\d(?:[–-]202\d)?\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const short = cleaned.length > 14 ? `${cleaned.slice(0, 13).trimEnd()}…` : cleaned;
  return `#${rank} ${short}`;
}

export function TrendingContestsPanel({
  initialData,
  role,
}: {
  initialData: TrendingSnapshot;
  role: Role;
}) {
  const [data, setData] = useState<TrendingSnapshot>(initialData);
  const [topN, setTopN] = useState<TopN>(8);
  const [chartMode, setChartMode] = useState<ChartMode>("bar");
  const [showTable, setShowTable] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const canRefresh = role === "OPERATOR" || role === "APPROVER";

  async function handleRefresh() {
    if (!canRefresh || refreshing) return;
    setRefreshing(true);
    setError("");
    try {
      const res = await fetch("/api/contests/trending", { method: "POST" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Không thể đồng bộ lại.");
      setData(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa đồng bộ được.");
    } finally {
      setRefreshing(false);
    }
  }

  const visibleItems = data.items.slice(0, topN);
  const barData = visibleItems.map((item) => ({
    label: `#${item.rank} ${item.name}`,
    shortLabel: compactContestLabel(item.name, item.rank),
    value: item.registrations,
    secondaryValue: item.views,
    hint: `${item.views.toLocaleString("vi-VN")} lượt xem · +${item.trendDeltaPct}% · ${item.category}`,
  }));
  const lineData = visibleItems.map((item) => ({
    label: compactContestLabel(item.name, item.rank),
    value: item.registrations,
    hint: `${item.name} · ${item.views.toLocaleString("vi-VN")} lượt xem · +${item.trendDeltaPct}%`,
  }));

  const topOptions: TopN[] = [5, 8, 10];

  return (
    <section id="trending" className="trending-section">
      <div className="section-title">
        <div>
          <h2>Bảng thống kê cuộc thi đang nổi</h2>
          <p className="muted">
            {data.sourceLabel} · Cập nhật lúc{" "}
            <strong>{formatViDateTime(data.lastSyncedAt)}</strong> · Lần tiếp
            theo: <strong>{formatViDateTime(data.nextSyncAt)}</strong>
          </p>
        </div>
        <div className="trending-header-actions">
          <span
            className={`badge ${
              data.dataSource === "LIVE_CRAWL" ? "verified" : "unverified"
            }`}
          >
            {data.dataSource === "LIVE_CRAWL"
              ? "Live Crawl · 3h/lần"
              : "Mock Crawl · 3h/lần"}
          </span>
          {canRefresh && (
            <button
              type="button"
              className="button secondary small-button"
              onClick={handleRefresh}
              disabled={refreshing}
            >
              {refreshing ? "Đang đồng bộ…" : "Đồng bộ ngay"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <div className="stats-strip trending-kpi-strip">
        <div className="stat-card">
          <span className="stat-label">Cuộc thi đã quét</span>
          <strong className="stat-value">
            {data.totalCompetitionsScanned.toLocaleString("vi-VN")}
          </strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Tổng lượt đăng ký</span>
          <strong className="stat-value">
            {data.totalRegistrations.toLocaleString("vi-VN")}
          </strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Tổng lượt xem</span>
          <strong className="stat-value">
            {data.totalViews.toLocaleString("vi-VN")}
          </strong>
        </div>
      </div>

      <div className="chart-controls" aria-label="Tùy chọn biểu đồ cuộc thi đang nổi">
        <div className="chart-control-group" role="group" aria-label="Chọn số lượng Top cuộc thi">
          <span className="chart-control-label">Phạm vi:</span>
          {topOptions.map((n) => (
            <button
              key={n}
              type="button"
              className={`chart-pill ${topN === n ? "is-active" : ""}`}
              aria-pressed={topN === n}
              onClick={() => setTopN(n)}
            >
              Top {n}
            </button>
          ))}
        </div>

        <div className="chart-control-group" role="group" aria-label="Chọn loại biểu đồ">
          <span className="chart-control-label">Hiển thị:</span>
          <button
            type="button"
            className={`chart-pill ${chartMode === "bar" ? "is-active" : ""}`}
            aria-pressed={chartMode === "bar"}
            onClick={() => setChartMode("bar")}
          >
            Biểu đồ cột
          </button>
          <button
            type="button"
            className={`chart-pill ${chartMode === "line" ? "is-active" : ""}`}
            aria-pressed={chartMode === "line"}
            onClick={() => setChartMode("line")}
          >
            Biểu đồ đường
          </button>
        </div>
      </div>

      {chartMode === "bar" ? (
        <BarChart
          title={`Lượt đăng ký Top ${visibleItems.length} cuộc thi nổi bật`}
          subtitle={`Hiển thị ${visibleItems.length}/${data.items.length} cuộc thi có độ nóng cao nhất trên hustly.space (di chuột vào cột để xem chi tiết lượt xem & tăng trưởng).`}
          data={barData}
          valueUnit=" đk"
          height={290}
        />
      ) : (
        <LineChart
          title={`Đường xu hướng đăng ký Top ${visibleItems.length} cuộc thi nổi bật`}
          subtitle={`So sánh độ chênh lệch lượt đăng ký giữa Top 1 đến Top ${visibleItems.length} cuộc thi trên hustly.space.`}
          data={lineData}
          valueUnit=" đk"
          height={290}
        />
      )}

      <div className="trending-table-header">
        <span className="muted">
          Bảng xếp hạng chi tiết ({visibleItems.length} cuộc thi)
        </span>
        <button
          type="button"
          className="chart-pill"
          aria-expanded={showTable}
          onClick={() => setShowTable((prev) => !prev)}
        >
          {showTable ? "Thu gọn bảng" : "Mở bảng xếp hạng"}
        </button>
      </div>

      {showTable && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Top</th>
                <th>Cuộc thi</th>
                <th>Đăng ký</th>
                <th>Lượt xem</th>
                <th>Xu hướng</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((item) => (
                <tr key={item.id}>
                  <td>
                    <span className={`rank-pill rank-${item.rank}`}>
                      #{item.rank}
                    </span>
                  </td>
                  <td>
                    <div className="trending-contest-cell">
                      <strong>{item.name}</strong>
                      <span className="muted">
                        {item.category} · {item.status}
                      </span>
                    </div>
                  </td>
                  <td>
                    <strong>{item.registrations.toLocaleString("vi-VN")}</strong>
                  </td>
                  <td>{item.views.toLocaleString("vi-VN")}</td>
                  <td>
                    <span className="badge verified">+{item.trendDeltaPct}%</span>
                  </td>
                  <td>
                    <a
                      className="contest-link"
                      href={item.poolUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Mở Pool ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
