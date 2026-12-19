import { cookies } from "next/headers";
import {
  demoQuickLoginSchema,
  isDemoQuickLoginEnabled,
} from "../../../../domain/account";
import { demoUsers } from "../../../../domain/demo-users";
import { portalHome } from "../../../../domain/portals";
import {
  SESSION_COOKIE,
  SESSION_TTL,
  sessionSecret,
  signSession,
} from "../../../../server/auth/session";
import {
  errorResponse,
  HttpError,
  requestProtocol,
  sameOrigin,
} from "../../../../server/http/http";
import {
  checkRateLimit,
  clientAddress,
} from "../../../../server/http/rate-limit";

const DEMO_LOGIN_RATE_LIMIT = { limit: 30, windowMs: 5 * 60 * 1000 };

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const limit = checkRateLimit(
      `demo-login:${clientAddress(request)}`,
      DEMO_LOGIN_RATE_LIMIT,
    );
    if (!limit.allowed) {
      return Response.json(
        { error: "Bạn đang đổi phiên demo quá nhanh. Vui lòng chờ giây lát." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        },
      );
    }
    if (!isDemoQuickLoginEnabled()) {
      throw new HttpError(
        403,
        "Chế độ vào nhanh demo đang tắt trên môi trường này. Vui lòng đăng nhập bằng mật khẩu.",
      );
    }
    const text = await request.text();
    if (text.length > 1000) throw new HttpError(413, "Nội dung quá dài.");
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new HttpError(400, "Dữ liệu chọn vai không hợp lệ.");
    }
    const parsed = demoQuickLoginSchema.safeParse(raw);
    if (!parsed.success) {
      throw new HttpError(400, "Vai trò demo không hợp lệ.");
    }
    const user = demoUsers.find((u) => u.role === parsed.data.role);
    if (!user) throw new HttpError(400, "Không tìm thấy tài khoản demo.");

    let secret: string;
    try {
      secret = sessionSecret();
    } catch {
      throw new HttpError(503, "Đăng nhập chưa được cấu hình trên server.");
    }
    (await cookies()).set(
      SESSION_COOKIE,
      signSession(user.id, secret, Date.now(), {
        role: user.role,
        name: user.name,
      }),
      {
        httpOnly: true,
        sameSite: "lax",
        secure: requestProtocol(request) === "https:",
        path: "/",
        maxAge: SESSION_TTL,
      },
    );
    return Response.json({ redirect: portalHome(user.role), user });
  } catch (error) {
    return errorResponse(error);
  }
}
