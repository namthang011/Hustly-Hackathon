import type { SafeDiscordChannel } from "../../server/services/discord-channels";

export function DiscordCommunityCard({
  channels,
}: {
  channels: SafeDiscordChannel[];
}) {
  if (!channels.length) return null;

  return (
    <section id="discord-community" className="discord-hub-section">
      <div className="section-title">
        <div>
          <h2>Kênh Discord cộng đồng &amp; Thông báo trực tiếp</h2>
          <p className="muted">
            Tham gia các kênh Discord chính thức của BTC để cập nhật deadline,
            tìm đồng đội và nhận hỗ trợ trực tiếp từ mentor.
          </p>
        </div>
        <span className="badge verified">{channels.length} kênh đang mở</span>
      </div>

      <div className="discord-channel-grid">
        {channels.map((ch) => (
          <article className="discord-channel-card" key={ch.id}>
            <div className="discord-channel-head">
              <strong>{ch.name}</strong>
              <span className="badge">{ch.category}</span>
            </div>
            <p className="muted">{ch.description}</p>
            <div className="discord-channel-foot">
              {ch.autoAnnounce && (
                <span className="badge verified">Tự động nhận thông báo</span>
              )}
              <a
                className="button secondary small-button"
                href={ch.inviteUrl}
                target="_blank"
                rel="noreferrer"
              >
                Vào kênh Discord ↗
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
