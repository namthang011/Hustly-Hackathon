"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MAX_RULE_FILE } from "../../domain/rules";
type Rule = { id: string; code: string; text: string; version: string; effectiveFrom: string; effectiveTo: string | null };
type Preview = { filename: string; text: string; clauses: { code: string; text: string }[] };
const initialDate = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export function RuleManager({ rules }: { rules: Rule[] }) {
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [version, setVersion] = useState("");
  const [from, setFrom] = useState(initialDate);
  const [to, setTo] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now] = useState(Date.now);
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const file = form.get("file");
    setError(""); setNotice("");
    if (!(file instanceof File) || !file.size || file.size > MAX_RULE_FILE) {
      setError("Chọn file có nội dung, tối đa 3 MB."); return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/rules/preview", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPreview(data); setConfirmed(false);
    } catch (error) { setError(error instanceof Error ? error.message : "Không thể đọc file."); }
    finally { setBusy(false); }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !preview) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/rules", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: confirmed, version, effectiveFrom: new Date(from).toISOString(), effectiveTo: to ? new Date(to).toISOString() : null, clauses: preview.clauses }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setNotice(`Đã lưu ${result.count} điều khoản. AI sẽ tra cứu các điều đang hiệu lực cho câu hỏi mới.`);
      setPreview(null); setConfirmed(false); setVersion("");
      router.refresh();
    } catch (error) { setError(error instanceof Error ? error.message : "Không thể lưu thể lệ."); }
    finally { setBusy(false); }
  }
  function edit(index: number, field: "code" | "text", value: string) {
    setConfirmed(false);
    setPreview(current => current && ({ ...current, clauses: current.clauses.map((clause, i) => i === index ? { ...clause, [field]: value } : clause) }));
  }
  return <>
    <nav aria-label="Tiến trình nạp thể lệ" className="case-progress"><ol>
      <li className={!preview ? "selected" : ""} aria-current={!preview ? "step" : undefined}>1. Tải file</li>
      <li className={preview ? "selected" : ""} aria-current={preview ? "step" : undefined}>2. Kiểm tra và lưu</li>
    </ol></nav>
    {!preview ? <section>
      <h2>Tải file thể lệ</h2>
      <form onSubmit={upload}>
        <fieldset disabled={busy}>
          <label htmlFor="rule-file">File TXT, MD, PDF có lớp chữ hoặc DOCX · tối đa 3 MB</label>
          <input id="rule-file" name="file" type="file" accept=".txt,.md,.pdf,.docx" required />
          <p className="muted">Chỉ tải dữ liệu công khai hoặc giả lập. PDF scan cần OCR trước. File gốc không được lưu.</p>
          <button>{busy ? "Đang đọc file…" : "Đọc và xem điều khoản"}</button>
        </fieldset>
      </form>
    </section> : <section>
      <div className="section-title"><h2>Xem lại điều khoản</h2><span className="badge">{preview.clauses.length} điều</span></div>
      <p className="muted">{preview.filename} · Chưa lưu vào DB. Kiểm tra nội dung trước khi cho AI sử dụng.</p>
      <details><summary>Nội dung trích xuất từ file</summary><pre className="rule-source">{preview.text}</pre></details>
      <form onSubmit={save}>
        <fieldset disabled={busy}>
          <label>Phiên bản<input name="version" value={version} onChange={event => { setVersion(event.target.value); setConfirmed(false); }} maxLength={80} placeholder="Ví dụ: contest-2026-v1" required /></label>
          <div className="rule-date-grid">
            <label>Có hiệu lực từ<input name="effectiveFrom" type="datetime-local" value={from} onChange={event => { setFrom(event.target.value); setConfirmed(false); }} required /></label>
            <label>Hết hiệu lực (tùy chọn)<input name="effectiveTo" type="datetime-local" value={to} onChange={event => { setTo(event.target.value); setConfirmed(false); }} /></label>
          </div>
          <p className="muted">Thời gian theo múi giờ trình duyệt. Mã cùng phiên bản hoặc trùng khoảng hiệu lực sẽ bị chặn; không ghi đè bản cũ.</p>
          {preview.clauses.map((clause, index) => <article className="workflow-card" key={index}>
            <label>Mã điều khoản {index + 1}<input name={`code-${index}`} value={clause.code} maxLength={80} pattern="[A-Za-z0-9][A-Za-z0-9._\-]{0,79}" required onChange={event => edit(index, "code", event.target.value)} /></label>
            <label>Nội dung điều khoản {index + 1}<textarea name={`text-${index}`} value={clause.text} rows={5} maxLength={8000} required onChange={event => edit(index, "text", event.target.value)} /></label>
            <button type="button" className="secondary" disabled={preview.clauses.length === 1} onClick={() => { setConfirmed(false); setPreview({ ...preview, clauses: preview.clauses.filter((_, i) => i !== index) }); }}>Bỏ điều khoản {index + 1}</button>
          </article>)}
          <button type="button" className="secondary" disabled={preview.clauses.length >= 100} onClick={() => { setConfirmed(false); setPreview({ ...preview, clauses: [...preview.clauses, { code: "", text: "" }] }); }}>Thêm điều khoản</button>
          <label className="checkbox"><input name="confirm" type="checkbox" checked={confirmed} required onChange={event => setConfirmed(event.target.checked)} />Tôi đã kiểm tra nội dung, phiên bản và hiệu lực; đồng ý lưu để AI tra cứu và trích dẫn.</label>
          <div className="step-navigation"><button type="button" className="secondary" onClick={() => { setPreview(null); setError(""); }}>Chọn file khác</button><button disabled={!confirmed}>{busy ? "Đang lưu…" : "Lưu điều khoản vào DB"}</button></div>
        </fieldset>
      </form>
    </section>}
    <div aria-live="polite">{error && <p className="error" role="alert">{error}</p>}{notice && <p className="notice" role="status">{notice}</p>}</div>
    <section><div className="section-title"><h2>Thể lệ đã lưu</h2><span className="badge">{rules.length} điều</span></div>
      {rules.length ? rules.map(rule => {
        const state = new Date(rule.effectiveFrom).getTime() > now ? "Chưa hiệu lực" : rule.effectiveTo && new Date(rule.effectiveTo).getTime() <= now ? "Hết hiệu lực" : "Đang hiệu lực";
        return <details className="workflow-card" key={rule.id}><summary>{rule.code} · {rule.version} · {state}</summary><p className="question-text">{rule.text}</p><p className="muted">Từ {new Date(rule.effectiveFrom).toLocaleString("vi-VN", { timeZone: "Asia/Bangkok" })}{rule.effectiveTo ? ` đến ${new Date(rule.effectiveTo).toLocaleString("vi-VN", { timeZone: "Asia/Bangkok" })}` : " · Không có ngày hết hiệu lực"} (UTC+7)</p></details>;
      }) : <p>Chưa có điều khoản.</p>}
    </section>
  </>;
}
