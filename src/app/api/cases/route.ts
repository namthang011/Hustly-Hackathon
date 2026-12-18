import { currentUser } from "../../../server/auth";
import { sameOrigin, HttpError, errorResponse } from "../../../server/http";
import { questionSchema } from "../../../domain/question";
import { createCase, listCases } from "../../../server/cases";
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
