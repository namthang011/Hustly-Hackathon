"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
export function QuestionForm({ available }: { available: boolean }) {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, consent }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      router.push(`/participant/cases/${data.id}`);
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Không thể gửi câu hỏi. Nội dung vẫn được giữ trong form.",
      );
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <label htmlFor="question">Câu hỏi hoặc sự cố cần BTC hỗ trợ</label>
      <textarea
        id="question"
        name="question"
        rows={6}
        minLength={10}
        maxLength={4000}
        required
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder="Ví dụ: Em nộp muộn 2 phút do lỗi hệ thống, có được tính không?"
      />
      <p className="muted">
        {question.length}/4.000 ký tự · Không nhập thông tin cá nhân hoặc dữ
        liệu nhạy cảm.
      </p>
      <label className="checkbox">
        <input
          type="checkbox"
          required
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        Tôi xác nhận nội dung là dữ liệu công khai hoặc giả lập và có thể gửi
        cho dịch vụ AI để phân tích.
      </label>
      {!available && (
        <p className="notice">
          Chưa kết nối cơ sở dữ liệu. Bạn có thể soạn câu hỏi; chức năng gửi sẽ
          mở khi cấu hình xong.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button disabled={busy || !available}>
        {busy ? "Đang gửi và phân tích…" : "Gửi câu hỏi"}
      </button>
      <p className="muted">
        AI chỉ hỗ trợ tra cứu. Ngoại lệ và sự cố sẽ do BTC xác minh.
      </p>
    </form>
  );
}
