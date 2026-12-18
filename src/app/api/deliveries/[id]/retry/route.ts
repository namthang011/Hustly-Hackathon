import { workflowMutation } from "../../../../../server/workflow-route";
import { deliverRevision } from "../../../../../server/publish";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return workflowMutation(request, params, "APPROVER", deliverRevision);
}
