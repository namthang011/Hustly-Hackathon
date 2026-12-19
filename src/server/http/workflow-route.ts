import { z } from "zod";
import { currentUser } from "../auth/auth";
import { sameOrigin, HttpError, errorResponse } from "./http";
import type { Actor } from "../../domain/authority";
export async function workflowMutation(
  request: Request,
  params: Promise<{ id: string }>,
  role: "OPERATOR" | "APPROVER",
  action: (actor: Actor, id: string, body: unknown) => Promise<unknown>,
) {
  try {
    sameOrigin(request);
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Vui lòng đăng nhập.");
    if (actor.role !== role)
      throw new HttpError(403, "Bạn không có quyền thực hiện thao tác này.");
    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success)
      throw new HttpError(404, "Không tìm thấy hồ sơ.");
    const text = await request.text();
    if (text.length > 30000) throw new HttpError(413, "Nội dung quá dài.");
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new HttpError(400, "Dữ liệu gửi không hợp lệ.");
    }
    return Response.json(await action(actor, id, body), { status: 201 });
  } catch (e) {
    if (e instanceof z.ZodError)
      return Response.json({ error: e.issues[0].message }, { status: 400 });
    return errorResponse(e);
  }
}
