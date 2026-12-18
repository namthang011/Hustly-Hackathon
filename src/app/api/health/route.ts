export function GET() {
  return Response.json({
    status: "ok",
    stage: "foundation",
    integrationsVerified: false,
  });
}
