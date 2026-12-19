import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "../../../server/auth/auth";
import { listDiscordChannels } from "../../../server/services/discord-channels";
import { DiscordChannelManager } from "../../../components/workflow/discord-channel-manager";
import { portalHome } from "../../../domain/portals";

export default async function OperatorDiscordPage() {
  const actor = await currentUser();
  if (!actor) redirect("/operator/login");
  if (actor.role !== "OPERATOR" && actor.role !== "APPROVER") {
    redirect(portalHome(actor.role));
  }

  const channels = await listDiscordChannels({ includeInactive: true });

  return (
    <main>
      <div className="page-heading">
        <div>
          <Link href={portalHome(actor.role)}>← Quay lại bảng điều khiển</Link>
          <h1 className="detail-title">Quản lý kênh Discord cộng đồng</h1>
          <p className="muted">
            Cấu hình các kênh Discord hiển thị cho thí sinh và gửi thông báo
            trực tiếp từ BTC.
          </p>
        </div>
      </div>
      <DiscordChannelManager initialChannels={channels} />
    </main>
  );
}
