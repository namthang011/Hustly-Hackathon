import { cookies } from "next/headers";
import { z } from "zod";
import { authenticate } from "../../../../server/credentials";
import { portalHome } from "../../../../domain/portals";
import {
  signSession,
  sessionSecret,
  SESSION_COOKIE,
  SESSION_TTL,
} from "../../../../server/session";
import { sameOrigin, errorResponse, HttpError } from "../../../../server/http";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const text = await request.text();
    if (text.length > 4000) throw new HttpError(413, "Nội dung quá dài.");
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new HttpError(400, "Dữ liệu đăng nhập không hợp lệ.");
    }
    const body = z
      .object({
        username: z.string().trim().min(1).max(80),
        password: z.string().min(1).max(200),
        portalRole: z.enum(["PARTICIPANT", "OPERATOR", "APPROVER"]).optional(),
      })
      .safeParse(raw);
    if (!body.success)
      throw new HttpError(400, "Nhập tên đăng nhập và mật khẩu hợp lệ.");
    if (
      !["PARTICIPANT", "OPERATOR", "APPROVER"].every(
        (role) => process.env[`DEMO_${role}_PASSWORD_HASH`],
      )
    )
      throw new HttpError(
        503,
        "Chưa tạo tài khoản test. Chạy npm run demo:accounts trên server.",
      );
    const user = await authenticate(body.data.username, body.data.password);
    if (!user)
      throw new HttpError(401, "Tên đăng nhập hoặc mật khẩu không đúng.");
    if (body.data.portalRole && body.data.portalRole !== user.role)
      throw new HttpError(
        403,
        "Tài khoản không thuộc khu vực này. Hãy mở trang đăng nhập đúng vai trò.",
      );
    let secret: string;
    try {
      secret = sessionSecret();
    } catch {
      throw new HttpError(503, "Đăng nhập chưa được cấu hình trên server.");
    }
    (await cookies()).set(SESSION_COOKIE, signSession(user.id, secret), {
      httpOnly: true,
      sameSite: "lax",
      secure: new URL(request.url).protocol === "https:",
      path: "/",
      maxAge: SESSION_TTL,
    });
    return Response.json({ redirect: portalHome(user.role) });
  } catch (e) {
    return errorResponse(e);
  }
}
