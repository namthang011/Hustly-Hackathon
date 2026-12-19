import { currentUser } from "../../../../server/auth/auth";
import { sameOrigin, HttpError, errorResponse } from "../../../../server/http/http";
import { requireRuleOperator } from "../../../../server/services/rules";
import { previewRuleFile } from "../../../../server/services/rule-files";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Vui lòng đăng nhập.");
    requireRuleOperator(actor);
    const length = Number(request.headers.get("content-length"));
    if (length > 3 * 1024 * 1024 + 65536) throw new HttpError(413, "File tối đa 3 MB.");
    let data: FormData;
    try { data = await request.formData(); } catch { throw new HttpError(400, "Không đọc được file tải lên."); }
    const file = data.get("file");
    if (!(file instanceof File)) throw new HttpError(400, "Vui lòng chọn file thể lệ.");
    return Response.json(await previewRuleFile(file), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
