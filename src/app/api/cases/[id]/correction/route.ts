import { workflowMutation } from "../../../../../server/workflow-route";
import { startCorrection } from "../../../../../server/publish";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return workflowMutation(request, params, "OPERATOR", startCorrection);
}
