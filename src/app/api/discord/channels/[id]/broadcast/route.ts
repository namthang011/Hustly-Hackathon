import { z } from "zod";
import { currentUser } from "../../../../../../server/auth/auth";
import {
  errorResponse,
  HttpError,
  sameOrigin,
} from "../../../../../../server/http/http";
import { broadcastToDiscordChannel } from "../../../../../../server/services/discord-channels";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    sameOrigin(request);
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Cần đăng nhập.");
    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      throw new HttpError(400, "Mã kênh không hợp lệ.");
    }
    const body = await request.json();
    const result = await broadcastToDiscordChannel(actor, id, body);
    return Response.json(result, { status: result.sent ? 200 : 202 });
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
