import { z } from "zod";
import { currentUser } from "../../../server/auth/auth";
import {
  errorResponse,
  HttpError,
  sameOrigin,
} from "../../../server/http/http";
import {
  createKnowledgeCacheEntry,
  listKnowledgeCache,
} from "../../../server/services/knowledge-cache";

export async function GET() {
  try {
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Cần đăng nhập.");
    const data = await listKnowledgeCache();
    return Response.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Cần đăng nhập.");
    const body = await request.json();
    const entry = await createKnowledgeCacheEntry(actor, body);
    return Response.json({ entry }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: error.issues[0]?.message ?? "Dữ liệu không hợp lệ." },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
