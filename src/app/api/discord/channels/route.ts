import { z } from "zod";
import { currentUser } from "../../../../server/auth/auth";
import {
  errorResponse,
  HttpError,
  sameOrigin,
} from "../../../../server/http/http";
import {
  createDiscordChannel,
  listDiscordChannels,
} from "../../../../server/services/discord-channels";

export async function GET() {
  try {
    const actor = await currentUser();
    const includeInactive =
      actor?.role === "OPERATOR" || actor?.role === "APPROVER";
    const channels = await listDiscordChannels({ includeInactive });
    return Response.json(
      { channels },
      { headers: { "Cache-Control": "no-store" } },
    );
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
    const channel = await createDiscordChannel(actor, body);
    return Response.json({ channel }, { status: 201 });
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
