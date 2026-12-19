import { CaseDetailPage } from "../../../../../components/cases/case-detail-page";
export default async function Step({ params }: { params: Promise<{ id: string; step: string }> }) {
 const { id, step } = await params;
 return <CaseDetailPage id={id} step={step} role="PARTICIPANT" />;
}
