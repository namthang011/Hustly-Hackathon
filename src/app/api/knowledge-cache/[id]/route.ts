import { z } from "zod";
import { currentUser } from "../../../../server/auth/auth";
import {
  errorResponse,
  HttpError,
  sameOrigin,
} from "../../../../server/http/http";
import {
  deleteKnowledgeCacheEntry,
  updateKnowledgeCacheEntry,
} from "../../../../server/services/knowledge-cache";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    sameOrigin(request);
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Cần đăng nhập.");
    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      throw new HttpError(400, "Mã cache không hợp lệ.");
    }
    const body = await request.json();
    const entry = await updateKnowledgeCacheEntry(actor, id, body);
    return Response.json({ entry });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    sameOrigin(request);
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Cần đăng nhập.");
    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      throw new HttpError(400, "Mã cache không hợp lệ.");
    }
    await deleteKnowledgeCacheEntry(actor, id);
    return Response.json({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
