import { z } from "zod";
import { currentUser } from "../../../../server/auth/auth";
import { caseDetail } from "../../../../server/services/cases";
import { errorResponse, HttpError } from "../../../../server/http/http";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Vui lòng đăng nhập.");
    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success)
      throw new HttpError(404, "Không tìm thấy ca.");
    return Response.json(await caseDetail(actor, id), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
