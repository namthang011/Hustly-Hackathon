"use client";
import { useState, type FormEvent } from "react";
import type { SafeDiscordChannel } from "../../server/services/discord-channels";

export function DiscordChannelManager({
  initialChannels,
}: {
  initialChannels: SafeDiscordChannel[];
}) {
  const [channels, setChannels] = useState<SafeDiscordChannel[]>(initialChannels);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Thông báo BTC");
  const [description, setDescription] = useState("");
  const [inviteUrl, setInviteUrl] = useState("https://discord.gg/");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [autoAnnounce, setAutoAnnounce] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [broadcastTarget, setBroadcastTarget] = useState<string>(
    initialChannels[0]?.id ?? "",
  );
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/discord/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          category,
          description,
          inviteUrl,
          webhookUrl: webhookUrl.trim() || null,
          autoAnnounce,
          active: true,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Chưa tạo được kênh Discord.");
      setChannels((prev) => [body.channel, ...prev]);
      if (!broadcastTarget) setBroadcastTarget(body.channel.id);
      setName("");
      setDescription("");
      setWebhookUrl("");
      setNotice(`Đã thêm kênh ${body.channel.name} cho thí sinh và BTC.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi thêm kênh Discord.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(
    channel: SafeDiscordChannel,
    field: "active" | "autoAnnounce",
  ) {
    const res = await fetch(`/api/discord/channels/${channel.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: !channel[field] }),
    });
    if (res.ok) {
      const body = await res.json();
      setChannels((prev) =>
        prev.map((c) => (c.id === channel.id ? body.channel : c)),
      );
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/discord/channels/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setChannels((prev) => prev.filter((c) => c.id !== id));
    }
  }

  async function handleBroadcast(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!broadcastTarget || sendingBroadcast) return;
    setSendingBroadcast(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/discord/channels/${broadcastTarget}/broadcast`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: broadcastMessage }),
        },
      );
      const body = await res.json();
      if (body.sent) {
        setNotice("Đã gửi thông báo thành công tới kênh Discord!");
        setBroadcastMessage("");
      } else {
        setError(body.error ?? `Trạng thái gửi: ${body.status}`);
      }
      setChannels((prev) =>
        prev.map((c) =>
          c.id === broadcastTarget
            ? {
                ...c,
                lastStatus: body.status ?? c.lastStatus,
                lastSentAt: new Date().toISOString(),
              }
            : c,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi gửi thông báo.");
    } finally {
      setSendingBroadcast(false);
    }
  }

  return (
    <>
      <section>
        <div className="section-title">
          <h2>Danh sách kênh Discord đang quản lý</h2>
          <span className="badge verified">{channels.length} kênh</span>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {notice && <p className="notice">{notice}</p>}
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Kênh</th>
                <th>Mô tả hiển thị cho thí sinh</th>
                <th>Webhook</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {channels.map((ch) => (
                <tr key={ch.id}>
                  <td>
                    <strong>{ch.name}</strong>
                    <div className="muted">{ch.category}</div>
                  </td>
                  <td>
                    <p className="cache-answer-cell">{ch.description}</p>
                    <a
                      className="contest-link"
                      href={ch.inviteUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Link mời thí sinh ↗
                    </a>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        ch.hasWebhook ? "verified" : "unverified"
                      }`}
                    >
                      {ch.hasWebhook ? "Đã kết nối" : "Chỉ link mời"}
                    </span>
                    {ch.lastStatus && (
                      <div className="muted">Gần nhất: {ch.lastStatus}</div>
                    )}
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        ch.active ? "verified" : "unverified"
                      }`}
                    >
                      {ch.active ? "Đang hiện" : "Đang ẩn"}
                    </span>
                  </td>
                  <td>
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="button secondary small-button"
                        onClick={() => handleToggle(ch, "active")}
                      >
                        {ch.active ? "Ẩn" : "Hiện"}
                      </button>
                      <button
                        type="button"
                        className="button secondary small-button"
                        onClick={() => handleToggle(ch, "autoAnnounce")}
                      >
                        {ch.autoAnnounce ? "Tắt auto" : "Bật auto"}
                      </button>
                      <button
                        type="button"
                        className="button secondary small-button"
                        onClick={() => handleDelete(ch.id)}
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
      </section>

      <section>
        <div className="section-title">
          <h2>Gửi thông báo nhanh tới kênh Discord</h2>
        </div>
        <form onSubmit={handleBroadcast}>
          <label htmlFor="broadcast-channel">Chọn kênh nhận thông báo</label>
          <select
            id="broadcast-channel"
            value={broadcastTarget}
            onChange={(e) => setBroadcastTarget(e.target.value)}
          >
            {channels.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.name} ({ch.category})
              </option>
            ))}
          </select>
          <label htmlFor="broadcast-msg">Nội dung thông báo</label>
          <textarea
            id="broadcast-msg"
            rows={3}
            minLength={5}
            maxLength={1500}
            required
            value={broadcastMessage}
            onChange={(e) => setBroadcastMessage(e.target.value)}
            placeholder="Ví dụ: Nhắc lịch hạn nộp bài vòng loại còn 2 giờ nữa! Thí sinh kiểm tra mục Rounds & submit."
          />
          <div className="actions">
            <button type="submit" disabled={sendingBroadcast || !broadcastTarget}>
              {sendingBroadcast ? "Đang gửi tới Discord…" : "Gửi thông báo Discord →"}
            </button>
          </div>
        </form>
      </section>

      <section>
        <div className="section-title">
          <h2>Thêm kênh Discord mới</h2>
        </div>
        <form onSubmit={handleCreate}>
          <div className="form-grid-2">
            <div>
              <label htmlFor="dc-name">Tên kênh</label>
              <input
                id="dc-name"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="#thong-bao-vong-chung-ket"
              />
            </div>
            <div>
              <label htmlFor="dc-category">Phân loại</label>
              <input
                id="dc-category"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Thông báo BTC"
              />
            </div>
          </div>
          <label htmlFor="dc-desc">Mô tả ngắn hiển thị cho thí sinh</label>
          <input
            id="dc-desc"
            required
            minLength={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Kênh nhận lịch pitching, kết quả và thông báo chính thức."
          />
          <div className="form-grid-2">
            <div>
              <label htmlFor="dc-invite">Link mời kênh Discord (công khai)</label>
              <input
                id="dc-invite"
                type="url"
                required
                value={inviteUrl}
                onChange={(e) => setInviteUrl(e.target.value)}
                placeholder="https://discord.gg/your-invite"
              />
            </div>
            <div>
              <label htmlFor="dc-webhook">
                Discord Webhook URL (tùy chọn · chỉ lưu trên server)
              </label>
              <input
                id="dc-webhook"
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://discord.com/api/webhooks/..."
              />
            </div>
          </div>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={autoAnnounce}
              onChange={(e) => setAutoAnnounce(e.target.checked)}
            />
            Đánh dấu là kênh tự động phát thông báo chính thức
          </label>
          <div className="actions">
            <button type="submit" disabled={busy}>
              {busy ? "Đang thêm…" : "+ Thêm kênh Discord"}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
