"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { DemoContest } from "../../domain/contests";
import { Icon } from "../layout/icon";

type ChatCitation = { quote: string; code: string; version: string };
type ChatClaim = { id: string; text: string; evidenceStatus: string };

type ChatMessage =
  | { id: string; sender: "user"; text: string }
  | {
      id: string;
      sender: "ai";
      kind: "welcome" | "answered" | "escalated" | "error";
      text: string;
      caseId?: string;
      evidenceStatus?: string;
      fromCache?: boolean;
      citations?: ChatCitation[];
      claims?: ChatClaim[];
      aiError?: string | null;
    };

export function QuestionForm({
  available,
  contests = [],
  initialContestSlug,
}: {
  available: boolean;
  contests?: DemoContest[];
  initialContestSlug?: string;
}) {
  const initialContest =
    contests.find((c) => c.slug === initialContestSlug) ?? contests[0];
  const [contestSlug, setContestSlug] = useState(initialContest?.slug ?? "");
  const [question, setQuestion] = useState("");
  const [consent, setConsent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "ai",
      kind: "welcome",
      text: initialContest
        ? `Xin chào! Tôi là AI support hỗ trợ tra cứu thể lệ cho ${initialContest.name}. Hỏi các câu FAQ để nhận câu trả lời có trích dẫn ngay, hoặc gửi yêu cầu ngoại lệ để tôi chuyển BTC xác minh.`
        : "Xin chào! Tôi là AI support của Hustly LiveOps. Đặt câu hỏi thể lệ để nhận câu trả lời có trích dẫn ngay, hoặc gửi yêu cầu ngoại lệ để chuyển BTC xác minh.",
    },
  ]);

  const endRef = useRef<HTMLDivElement | null>(null);
  const activeContest = contests.find((c) => c.slug === contestSlug);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, busy]);

  async function sendQuestion(rawText: string) {
    const trimmed = rawText.trim();
    if (busy || !available) return;
    if (trimmed.length < 10) {
      setError("Nhập ít nhất 10 ký tự để AI support phân tích.");
      return;
    }
    if (!consent) {
      setError(
        "Cần tích xác nhận nội dung công khai hoặc giả lập trước khi gửi.",
      );
      return;
    }

    const userMsgId = `u-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, sender: "user", text: trimmed },
    ]);
    setQuestion("");
    setError("");
    setBusy(true);

    try {
      const createRes = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, consent }),
      });
      const created = await createRes.json();
      if (!createRes.ok) throw new Error(created.error);

      const detailRes = await fetch(`/api/cases/${created.id}`, {
        cache: "no-store",
      });
      const detail = await detailRes.json();
      if (!detailRes.ok) throw new Error(detail.error);

      if (detail.answer) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${created.id}`,
            sender: "ai",
            kind: "answered",
            text: detail.answer,
            caseId: created.id,
            evidenceStatus: detail.item.evidenceStatus,
            fromCache: Boolean(detail.fromCache),
            citations: detail.citations ?? [],
          },
        ]);
      } else {
        const reason = detail.aiError
          ? "Dịch vụ AI tạm gián đoạn nên câu hỏi đã được chuyển tới BTC. Sau khi BTC trả lời, hệ thống sẽ lưu vào bộ nhớ Cache để trả lời ngay lần sau."
          : detail.item.evidenceStatus === "CONFLICTED"
            ? "Phát hiện mâu thuẫn giữa các điều khoản liên quan (CONFLICTED). AI đã chuyển BTC xác nhận câu trả lời chính thức."
            : "AI chưa có đủ căn cứ chắc chắn trong thể lệ/Cache cho câu hỏi này nên đã gửi yêu cầu tới BTC phản hồi. Sau khi BTC trả lời, AI sẽ tự ghi nhớ vào Cache.";
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${created.id}`,
            sender: "ai",
            kind: "escalated",
            text: reason,
            caseId: created.id,
            evidenceStatus: detail.item.evidenceStatus,
            citations: detail.citations ?? [],
            claims: detail.claims ?? [],
            aiError: detail.aiError,
          },
        ]);
      }
    } catch (e) {
      const msg =
        e instanceof Error
          ? e.message
          : "Không thể gửi câu hỏi. Vui lòng thử lại.";
      setError(msg);
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, sender: "ai", kind: "error", text: msg },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void sendQuestion(question);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendQuestion(question);
    }
  }

  return (
    <div className="ai-chat-shell">
      <header className="ai-chat-header">
        <div className="ai-chat-identity">
          <span className="ai-robot-avatar" aria-hidden="true">
            <Icon name="robot" size={22} />
          </span>
          <div>
            <div className="ai-chat-title-row">
              <strong>AI support</strong>
              <span className="ai-online-pill">
                <i /> Trực tuyến
              </span>
            </div>
            <p className="muted">
              Tra cứu thể lệ có trích dẫn nguyên văn · Chuyển BTC khi gặp ngoại
              lệ
            </p>
          </div>
        </div>
        {contests.length > 0 && (
          <div className="ai-chat-contest-bar">
            <label htmlFor="contest-select" className="sr-only">
              Chọn cuộc thi
            </label>
            <select
              id="contest-select"
              value={contestSlug}
              onChange={(e) => setContestSlug(e.target.value)}
            >
              {contests.map((contest) => (
                <option key={contest.slug} value={contest.slug}>
                  {contest.name}
                </option>
              ))}
            </select>
            {activeContest && (
              <a
                className="contest-link"
                href={activeContest.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                Xem cuộc thi ↗
              </a>
            )}
          </div>
        )}
      </header>

      <div className="ai-chat-messages" role="log" aria-live="polite">
        {messages.map((msg) =>
          msg.sender === "user" ? (
            <div className="chat-row chat-row-user" key={msg.id}>
              <div className="chat-bubble chat-bubble-user">
                <p>{msg.text}</p>
              </div>
            </div>
          ) : (
            <div className="chat-row chat-row-ai" key={msg.id}>
              <span className="ai-robot-avatar small" aria-hidden="true">
                <Icon name="robot" size={16} />
              </span>
              <div className={`chat-bubble chat-bubble-ai kind-${msg.kind}`}>
                <div className="chat-bubble-head">
                  <span className="ai-label">AI support</span>
                  {msg.fromCache && (
                    <span className="badge verified">Bộ nhớ BTC · Cache Hit</span>
                  )}
                  {msg.evidenceStatus && !msg.fromCache && (
                    <span
                      className={`badge ${msg.evidenceStatus.toLowerCase()}`}
                    >
                      {msg.evidenceStatus}
                    </span>
                  )}
                </div>
                <p className="question-text">{msg.text}</p>

                {msg.citations && msg.citations.length > 0 && (
                  <div className="chat-citations">
                    {msg.citations.map((c, idx) => (
                      <blockquote key={idx}>
                        <p>{c.quote}</p>
                        <cite>
                          {c.code} · Phiên bản {c.version}
                        </cite>
                      </blockquote>
                    ))}
                  </div>
                )}

                {msg.claims && msg.claims.length > 0 && (
                  <ul className="claim-summary-list">
                    {msg.claims.map((claim) => (
                      <li key={claim.id}>
                        <strong>{claim.evidenceStatus}:</strong> {claim.text}
                      </li>
                    ))}
                  </ul>
                )}

                {msg.caseId && (
                  <div className="chat-bubble-footer">
                    <Link
                      className="button secondary small-button"
                      href={`/participant/cases/${msg.caseId}`}
                    >
                      {msg.kind === "answered"
                        ? "Xem chi tiết ca →"
                        : "Theo dõi BTC xử lý →"}
                    </Link>
                  </div>
                )}
              </div>
            </div>
          ),
        )}

        {busy && (
          <div className="chat-row chat-row-ai">
            <span className="ai-robot-avatar small" aria-hidden="true">
              <Icon name="robot" size={16} />
            </span>
            <div className="chat-bubble chat-bubble-ai chat-typing">
              <span className="ai-label">AI support</span>
              <p>Đang tra cứu điều khoản hiệu lực và kiểm định trích dẫn…</p>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {activeContest && (
        <div className="chat-suggestions" aria-label="Gợi ý câu hỏi nhanh">
          <button
            type="button"
            className="suggestion-chip"
            disabled={busy || !available}
            onClick={() => void sendQuestion(activeContest.faqQuestion)}
          >
            <strong>FAQ:</strong> {activeContest.faqQuestion}
          </button>
          <button
            type="button"
            className="suggestion-chip"
            disabled={busy || !available}
            onClick={() => void sendQuestion(activeContest.sampleQuestion)}
          >
            <strong>Ngoại lệ:</strong> {activeContest.sampleQuestion}
          </button>
        </div>
      )}

      <form className="ai-chat-composer" onSubmit={handleSubmit}>
        {!available && (
          <p className="notice">
            Chưa kết nối cơ sở dữ liệu. Chức năng chat sẽ mở khi cấu hình xong.
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="composer-input-row">
          <label htmlFor="question" className="sr-only">
            Nhập câu hỏi cho AI support
          </label>
          <textarea
            id="question"
            name="question"
            rows={2}
            minLength={10}
            maxLength={4000}
            required
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Nhập câu hỏi thể lệ hoặc yêu cầu ngoại lệ… (Enter để gửi, Shift+Enter xuống dòng)"
          />
          <button
            type="submit"
            className="chat-send-btn"
            disabled={busy || !available}
          >
            {busy ? "Đang gửi…" : "Gửi →"}
          </button>
        </div>
        <div className="composer-footer">
          <label className="checkbox compact-checkbox">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            Xác nhận nội dung công khai/giả lập để gửi cho AI phân tích
          </label>
          <span className="muted">{question.length}/4.000</span>
        </div>
      </form>
    </div>
  );
}
