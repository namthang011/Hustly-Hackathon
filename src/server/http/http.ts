export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function requestProtocol(request: Request) {
  const forwarded = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwarded === "http" || forwarded === "https") return `${forwarded}:`;
  return new URL(request.url).protocol;
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const target = new URL(request.url);
  const host = request.headers.get("host") ?? target.host;
  const protocol = requestProtocol(request);
  if (!origin || origin !== `${protocol}//${host}`)
    throw new HttpError(403, "Yêu cầu không hợp lệ. Hãy tải lại trang.");
}
export function errorResponse(error: unknown) {
  if (error instanceof HttpError)
    return Response.json({ error: error.message }, { status: error.status });
  console.error(
    "Request failed",
    error instanceof Error ? error.name : "UnknownError",
  );
  return Response.json(
    { error: "Dịch vụ dữ liệu chưa sẵn sàng. Vui lòng thử lại sau." },
    { status: 503 },
  );
}
