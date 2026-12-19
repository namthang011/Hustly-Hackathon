import { cookies } from "next/headers";
import { portalHome } from "../../../../domain/portals";
import { registerTestAccount } from "../../../../server/auth/credentials";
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

const REGISTER_RATE_LIMIT = { limit: 10, windowMs: 15 * 60 * 1000 };

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const limit = checkRateLimit(
      `register:${clientAddress(request)}`,
      REGISTER_RATE_LIMIT,
    );
    if (!limit.allowed) {
      return Response.json(
        { error: "Bạn đang tạo quá nhiều tài khoản test. Vui lòng thử lại sau." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        },
      );
    }
    const text = await request.text();
    if (text.length > 4000) throw new HttpError(413, "Nội dung quá dài.");
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new HttpError(400, "Dữ liệu đăng ký không hợp lệ.");
    }
    let secret: string;
    try {
      secret = sessionSecret();
    } catch {
      throw new HttpError(503, "Đăng nhập chưa được cấu hình trên server.");
    }
    const user = await registerTestAccount(raw);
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
    return Response.json(
      { redirect: portalHome(user.role), user },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
