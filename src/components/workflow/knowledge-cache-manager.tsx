"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type CacheItem = {
  id: string;
  contestSlug: string | null;
  questionPattern: string;
  keywords: string[];
  answer: string;
  approvedByName: string;
  hitCount: number;
  active: boolean;
  updatedAt: string | Date;
};

export function KnowledgeCacheManager({
  initialEntries,
  totalHits,
}: {
  initialEntries: CacheItem[];
  totalHits: number;
}) {
  const router = useRouter();
  const [entries, setEntries] = useState<CacheItem[]>(initialEntries);
  const [questionPattern, setQuestionPattern] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/knowledge-cache", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionPattern, answer }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Chưa thêm được mục cache.");
      setEntries((prev) => [body.entry, ...prev]);
      setQuestionPattern("");
      setAnswer("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi thêm AI Cache.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(item: CacheItem) {
    const res = await fetch(`/api/knowledge-cache/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !item.active }),
    });
    if (res.ok) {
      const body = await res.json();
      setEntries((prev) =>
        prev.map((e) => (e.id === item.id ? body.entry : e)),
      );
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/knowledge-cache/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setEntries((prev) => prev.filter((e) => e.id !== id));
    }
  }

  const hitsSum = entries.reduce((sum, e) => sum + e.hitCount, 0) || totalHits;

  return (
    <section id="ai-cache">
      <div className="section-title">
        <div>
          <h2>Bộ nhớ AI Knowledge Cache (BTC đã phản hồi)</h2>
          <p className="muted">
            Mọi câu trả lời BTC lưu tại đây sẽ được AI support tự động dùng lại
            cho thí sinh hỏi câu tương tự, không phải làm phiền BTC lần 2.
          </p>
        </div>
        <div className="badges">
          <span className="badge verified">{entries.length} mục đã dạy AI</span>
          <span className="badge">{hitsSum} lượt AI tự trả lời</span>
        </div>
      </div>

      <details className="history-drawer compact-drawer">
        <summary>
          + Thêm nhanh câu trả lời mẫu vào AI Cache
        </summary>
        <form className="history-drawer-body" onSubmit={handleAdd}>
          <label htmlFor="new-cache-q">Mẫu câu hỏi thí sinh hay hỏi</label>
          <input
            id="new-cache-q"
            required
            minLength={5}
            value={questionPattern}
            onChange={(e) => setQuestionPattern(e.target.value)}
            placeholder="Ví dụ: Bao lâu nữa đến hạn nộp bài vòng loại?"
          />
          <label htmlFor="new-cache-a">Câu trả lời chính thức để AI dùng lại</label>
          <textarea
            id="new-cache-a"
            rows={3}
            required
            minLength={5}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Nhập câu trả lời BTC xác nhận..."
          />
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="actions">
            <button type="submit" className="small-button" disabled={busy}>
              {busy ? "Đang lưu…" : "Lưu vào AI Cache"}
            </button>
          </div>
        </form>
      </details>

      {entries.length === 0 ? (
        <p className="muted">
          Chưa có mục nào trong AI Cache. Khi BTC trả lời câu hỏi đầu tiên của
          thí sinh, hệ thống sẽ tự lưu tại đây.
        </p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Mẫu câu hỏi</th>
                <th>Câu trả lời AI sẽ phản hồi</th>
                <th>Lượt tự trả lời</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.questionPattern}</strong>
                    <div className="muted">BTC: {item.approvedByName}</div>
                  </td>
                  <td>
                    <p className="cache-answer-cell">{item.answer}</p>
                  </td>
                  <td>
                    <span className="badge verified">{item.hitCount} lần</span>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        item.active ? "verified" : "unverified"
                      }`}
                    >
                      {item.active ? "Đang bật" : "Tạm tắt"}
                    </span>
                  </td>
                  <td>
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="button secondary small-button"
                        onClick={() => handleToggle(item)}
                      >
                        {item.active ? "Tắt" : "Bật"}
                      </button>
                      <button
                        type="button"
                        className="button secondary small-button"
                        onClick={() => handleDelete(item.id)}
                      >
                        Xóa
                      </button>
                    </div>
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
