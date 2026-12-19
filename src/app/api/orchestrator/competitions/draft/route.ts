import { z } from "zod";
import { currentUser } from "../../../../../server/auth/auth";
import {
  errorResponse,
  HttpError,
  sameOrigin,
} from "../../../../../server/http/http";
import { draftCompetitionWithAi } from "../../../../../server/services/contest-orchestrator";

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Cần đăng nhập.");
    const body = await request.json();
    const result = await draftCompetitionWithAi(actor, body);
    return Response.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: error.issues[0]?.message ?? "Dữ liệu soạn thảo không hợp lệ." },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
