import { currentUser } from "../../../server/auth/auth";
import { sameOrigin, HttpError, errorResponse } from "../../../server/http/http";
import { questionSchema } from "../../../domain/question";
import { createCase, listCases } from "../../../server/services/cases";
import { checkRateLimit, clientAddress } from "../../../server/http/rate-limit";
const CASE_RATE_LIMIT = { limit: 15, windowMs: 5 * 60 * 1000 };
export async function GET() {
  try {
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Vui lòng đăng nhập.");
    return Response.json(
      { cases: await listCases(actor) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Vui lòng đăng nhập.");
    if (actor.role !== "PARTICIPANT")
      throw new HttpError(403, "Chọn vai Thí sinh để gửi câu hỏi.");
    const limit = checkRateLimit(
      `cases:${actor.id}:${clientAddress(request)}`,
      CASE_RATE_LIMIT,
    );
    if (!limit.allowed)
      return Response.json(
        {
          error:
            "Bạn đang gửi quá nhiều câu hỏi liên tiếp. Vui lòng chờ ít phút.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        },
      );
    const text = await request.text();
    if (text.length > 20000) throw new HttpError(413, "Nội dung quá dài.");
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new HttpError(400, "Dữ liệu gửi không hợp lệ.");
    }
    const body = questionSchema.safeParse(raw);
    if (!body.success) throw new HttpError(400, body.error.issues[0].message);
    return Response.json(await createCase(actor, body.data.question), {
      status: 201,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
