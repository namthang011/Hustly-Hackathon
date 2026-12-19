import { currentUser } from "../../../../server/auth/auth";
import { errorResponse, HttpError, sameOrigin } from "../../../../server/http/http";
import {
  checkRateLimit,
  clientAddress,
} from "../../../../server/http/rate-limit";
import {
  requireBtcMonitorRole,
  sendBtcDigestEmail,
} from "../../../../server/services/monitor";

const DIGEST_RATE_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 };

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Vui lòng đăng nhập.");
    requireBtcMonitorRole(actor);

    const limit = checkRateLimit(
      `btc-digest:${actor.id}:${clientAddress(request)}`,
      DIGEST_RATE_LIMIT,
    );
    if (!limit.allowed) {
      return Response.json(
        {
          error:
            "Bạn vừa gửi báo cáo thống kê BTC liên tiếp. Vui lòng chờ ít phút trước khi gửi lại.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        },
      );
    }

    const result = await sendBtcDigestEmail(actor);
    const status = result.delivery.status === "SENT" ? 200 : 502;
    return Response.json(result, {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
