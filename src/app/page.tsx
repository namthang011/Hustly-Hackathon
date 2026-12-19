import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "../server/auth/auth";
import { portalHome } from "../domain/portals";
import { isDemoQuickLoginEnabled } from "../domain/account";
import { DemoRoleCards } from "../components/auth/demo-role-cards";

export const dynamic = "force-dynamic";

export default async function Home() {
  const actor = await currentUser();
  if (actor) redirect(portalHome(actor.role));
  const quickLoginEnabled = isDemoQuickLoginEnabled();
  return (
    <main className="landing compact-landing">
      <h1 className="detail-title">Chọn vai trò</h1>
      <p className="muted">
        {quickLoginEnabled
          ? "Nhấn trực tiếp vào vai trò bên dưới để vào thẳng bản demo không cần nhập mật khẩu."
          : "Chọn vai trò để mở màn hình đăng nhập tương ứng."}
      </p>
      <DemoRoleCards quickLoginEnabled={quickLoginEnabled} />
      <p className="muted">
        Hoặc <Link href="/login">đăng nhập bằng mật khẩu</Link> ·{" "}
        <Link href="/register">tự tạo tài khoản test mới →</Link>
      </p>
    </main>
  );
}
