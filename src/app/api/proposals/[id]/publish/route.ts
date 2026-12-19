import { workflowMutation } from "../../../../../server/http/workflow-route";
import { publishProposal } from "../../../../../server/services/publish";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return workflowMutation(request, params, "APPROVER", publishProposal);
}
