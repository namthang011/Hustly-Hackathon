"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icon } from "../layout/icon";

export function BtcQuickReplyPanel({
  caseId,
  question,
  initialAiDraft,
  aiError,
  currentStatus,
}: {
  caseId: string;
  question: string;
  initialAiDraft: string | null;
  aiError: string | null;
  currentStatus: string;
}) {
  const router = useRouter();
  const [answer, setAnswer] = useState(initialAiDraft ?? "");
  const [questionPattern, setQuestionPattern] = useState(question);
  const [saveToCache, setSaveToCache] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch(`/api/cases/${caseId}/quick-reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answer,
          saveToCache,
          questionPattern: questionPattern.trim() || question,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Chưa gửi được phản hồi.");
      setSuccess(
        body.cacheEntry
          ? "Đã cập nhật câu trả lời cho thí sinh và lưu vào bộ nhớ AI Cache. Từ nay AI sẽ tự động trả lời các câu hỏi tương tự!"
          : "Đã gửi phản hồi chính thức cho thí sinh.",
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể gửi phản hồi nhanh.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="btc-quick-reply-card">
      <div className="section-title">
        <div className="ai-chat-title-row">
          <span className="ai-robot-avatar small" aria-hidden="true">
            <Icon name="robot" size={16} />
          </span>
          <h2>Phản hồi nhanh cho AI &amp; Lưu bộ nhớ Cache</h2>
        </div>
        <span className="badge verified">1 bước gọn nhẹ</span>
      </div>

      <div className="ai-draft-preview">
        <span className="ai-label">Phản hồi / trạng thái hiện tại của AI</span>
        {initialAiDraft ? (
          <p className="question-text">{initialAiDraft}</p>
        ) : (
          <p className="muted">
            {aiError
              ? `AI chưa trả lời được (${aiError}) nên đã chuyển câu hỏi cho BTC.`
              : "AI chưa có căn cứ chắc chắn trong thể lệ hoặc cache nên đang chờ BTC cung cấp câu trả lời chính thức."}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit}>
        <label htmlFor="btc-quick-answer">
          Câu trả lời BTC (chỉnh sửa trực tiếp từ nháp AI hoặc nhập mới)
        </label>
        <textarea
          id="btc-quick-answer"
          rows={4}
          minLength={5}
          maxLength={4000}
          required
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Ví dụ: Hạn nộp bài chính thức là 23:59 ngày 19/12/2026 (giờ Việt Nam). Đội thi nộp trực tiếp tại tab Rounds & submit trên hustly.space."
        />

        <label className="checkbox">
          <input
            type="checkbox"
            checked={saveToCache}
            onChange={(e) => setSaveToCache(e.target.checked)}
          />
          Lưu vào AI Knowledge Cache — thí sinh sau hỏi câu tương tự, AI tự trả
          lời ngay không cần hỏi lại BTC
        </label>

        {saveToCache && (
          <div className="cache-pattern-box">
            <label htmlFor="cache-pattern">
              Mẫu câu hỏi đại diện lưu trong Cache (có thể rút gọn để AI khớp tốt
              hơn)
            </label>
            <input
              id="cache-pattern"
              value={questionPattern}
              onChange={(e) => setQuestionPattern(e.target.value)}
              maxLength={500}
              placeholder="Ví dụ: Bao lâu đến hạn nộp bài?"
            />
          </div>
        )}

        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {success && <p className="notice">{success}</p>}

        <div className="actions">
          <button type="submit" disabled={busy}>
            {busy
              ? "Đang gửi & cập nhật AI…"
              : currentStatus === "ANSWERED"
                ? "Cập nhật câu trả lời & AI Cache"
                : "Gửi phản hồi & Cập nhật AI →"}
          </button>
        </div>
      </form>
    </section>
  );
}
