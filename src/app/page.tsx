import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "../server/auth/auth";
import { portals, portalHome } from "../domain/portals";
import { Icon } from "../components/layout/icon";
export default async function Home() {
  const actor = await currentUser();
  if (actor) redirect(portalHome(actor.role));
  return (
    <main className="landing compact-landing">
      <h1 className="detail-title">Chọn vai trò</h1>
      <div className="role-grid">
        {Object.entries(portals).map(([role, p]) => (
          <Link className="role-card" key={p.path} href={`${p.path}/login`}>
            <div className="role-card-top">
              <span className="portal-icon">
                <Icon
                  name={
                    role === "PARTICIPANT"
                      ? "message"
                      : role === "OPERATOR"
                        ? "file"
                        : "shield"
                  }
                  size={23}
                />
              </span>
            </div>
            <strong>{p.label}</strong>
            <p>{p.description}</p>
            <span className="card-action">
              Đăng nhập <Icon name="arrow" size={17} />
            </span>
          </Link>
        ))}
      </div>
      <p className="muted">
        Chưa có mật khẩu demo?{" "}
        <Link href="/register">Tự tạo tài khoản test mới →</Link>
      </p>
    </main>
  );
}
