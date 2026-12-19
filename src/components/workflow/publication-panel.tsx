"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  canRetryDelivery,
  MAX_DELIVERY_ATTEMPTS,
  officialPath,
} from "../../domain/publication";
import type { Actor } from "../../domain/authority";
import type { PublicationData } from "../../server/services/publish";
type Approved = { id: string; content: string };
export function PublicationPanel({
  actor,
  caseId,
  status,
  approved,
  data,
  screen = "all",
  nextPath,
}: {
  actor: Actor;
  caseId: string;
  status: string;
  approved: Approved | null;
  data: PublicationData;
  screen?: "all" | "publication" | "delivery";
  nextPath?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function submit(
    event: FormEvent<HTMLFormElement>,
    url: string,
    body: unknown,
  ) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error);
      setNotice(
        result.notification && result.notification.status !== "SENT"
          ? "Đã phát hành quyết định. Thông báo chưa gửi thành công; xem trạng thái bên dưới."
          : "Đã lưu thao tác. Hồ sơ được cập nhật.",
      );
      if (nextPath) router.push(nextPath);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể lưu thao tác.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h2>Phát hành và thông báo</h2>
      {screen !== "delivery" && status === "APPROVED" && approved && actor.role === "APPROVER" && (
        <form
          onSubmit={(e) => {
            const f = new FormData(e.currentTarget);
            void submit(e, `/api/proposals/${approved.id}/publish`, {
              confirmPublic: f.get("confirmPublic") === "on",
            });
          }}
        >
          <fieldset disabled={busy}>
            <legend>Nội dung sắp công khai</legend>
            <p className="question-text">{approved.content}</p>
            <p>
              Chỉ nội dung trên và điều khoản đã duyệt sẽ được công bố. Bản đã
              phát hành không sửa hoặc xóa.
            </p>
            <label className="checkbox">
              <input name="confirmPublic" type="checkbox" required />
              Tôi xác nhận phát hành công khai nội dung quyết định đã duyệt.
            </label>
            <button>Phát hành quyết định và gửi Discord / Email</button>
          </fieldset>
        </form>
      )}
      {status === "APPROVED" && actor.role === "OPERATOR" && (
        <p>Đang chờ Approver phát hành quyết định đã duyệt.</p>
      )}
      {data.revisions.length > 0 && (
        <>
          <p>
            <Link className="button secondary" href={officialPath(caseId)}>
              Mở bản công bố mới nhất →
            </Link>
          </p>
          {status === "PUBLISHED" && actor.role === "OPERATOR" && (
            <form
              onSubmit={(e) =>
                void submit(e, `/api/cases/${caseId}/correction`, {})
              }
            >
              <button className="secondary" disabled={busy}>
                Mở đính chính và tạo đề xuất mới
              </button>
              <p className="muted">
                Bản hiện tại vẫn công khai trong lúc xác minh và duyệt lại.
              </p>
            </form>
          )}
          {screen !== "publication" && <>
          <h3>Lịch sử revision và điều phối thông báo (Discord / Email)</h3>
          {data.revisions.map((revision) => {
            const revisionDeliveries = data.deliveries.filter(
              (d) => d.revisionId === revision.id,
            );
            const hasEmailDelivery = revisionDeliveries.some(
              (d) => d.channel === "EMAIL",
            );
            return (
              <article className="workflow-card" key={revision.id}>
                <h3>
                  <Link href={officialPath(caseId, revision.revisionNo)}>
                    Revision {revision.revisionNo} →
                  </Link>
                </h3>
                <p className="muted">
                  {new Intl.DateTimeFormat("vi-VN", {
                    dateStyle: "short",
                    timeStyle: "short",
                    timeZone: "Asia/Bangkok",
                  }).format(new Date(revision.publishedAt))}
                </p>
                <p className="question-text">{revision.content}</p>
                {revisionDeliveries.length > 0 ? (
                  <>
                    {revisionDeliveries.map((delivery) => {
                      const channelName =
                        delivery.channel === "EMAIL" ? "Email" : "Discord";
                      return (
                        <div key={delivery.id} className="history-entry">
                          <p>
                            {channelName}: <strong>{delivery.status}</strong> ·
                            Đã thử {delivery.attempts}/{MAX_DELIVERY_ATTEMPTS}{" "}
                            lần
                          </p>
                          {delivery.error && (
                            <p className="notice">
                              Thông báo {channelName} chưa gửi thành công (
                              {delivery.error}). Bản công bố vẫn có hiệu lực
                              trong demo.
                            </p>
                          )}
                          {actor.role === "APPROVER" &&
                            canRetryDelivery(
                              delivery.status,
                              delivery.attempts,
                            ) && (
                              <form
                                onSubmit={(e) =>
                                  void submit(
                                    e,
                                    `/api/deliveries/${delivery.id}/retry`,
                                    {},
                                  )
                                }
                              >
                                <button className="secondary" disabled={busy}>
                                  {delivery.status === "FAILED"
                                    ? `Gửi lại ${channelName}`
                                    : "Gửi thông báo đang chờ"}
                                </button>
                              </form>
                            )}
                          {delivery.status !== "SENT" &&
                            delivery.attempts >= MAX_DELIVERY_ATTEMPTS && (
                              <p className="muted">
                                Đã hết số lần gửi {channelName}. Kiểm tra cấu
                                hình và dùng link công bố để chia sẻ.
                              </p>
                            )}
                        </div>
                      );
                    })}
                    {!hasEmailDelivery && (
                      <p className="muted">
                        Agent điều phối Email: chưa cấu hình `RESEND_API_KEY` và
                        `EMAIL_NOTIFY_TO` khi phát hành bản này.
                      </p>
                    )}
                  </>
                ) : (
                  <p>Chưa tải được trạng thái thông báo.</p>
                )}
              </article>
            );
          })}
          </>}
        </>
      )}
      {!data.revisions.length && (status !== "APPROVED" || screen === "delivery") && (
        <p>Chưa có bản phát hành. Cần duyệt đề xuất trước khi công bố.</p>
      )}
      <div aria-live="polite">
        {busy && <p role="status">Đang xử lý…</p>}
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
    </section>
  );
}
