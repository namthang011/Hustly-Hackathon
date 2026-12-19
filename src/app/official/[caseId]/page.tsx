import { z } from "zod";
import { notFound } from "next/navigation";
import { publicDecision } from "../../../server/services/publish";
import { OfficialDecision } from "../../../components/workflow/official-decision";
export const dynamic = "force-dynamic";
export default async function Official({
  params,
  searchParams,
}: {
  params: Promise<{ caseId: string }>;
  searchParams: Promise<{ revision?: string | string[] }>;
}) {
  const { caseId } = await params;
  const { revision } = await searchParams;
  if (!z.string().uuid().safeParse(caseId).success) notFound();
  if (
    revision !== undefined &&
    (typeof revision !== "string" ||
      !/^[1-9][0-9]*$/.test(revision) ||
      !Number.isSafeInteger(Number(revision)))
  )
    notFound();
  let data: Awaited<ReturnType<typeof publicDecision>>;
  try {
    data = await publicDecision(caseId);
  } catch {
    return (
      <main>
        <h1 className="detail-title">Chưa tải được bản công bố</h1>
        <p>Dịch vụ dữ liệu chưa sẵn sàng. Vui lòng thử lại sau.</p>
      </main>
    );
  }
  if (!data.revisions.length) notFound();
  const selected =
    revision === undefined ? data.revisions[0].revisionNo : Number(revision);
  if (!data.revisions.some((r) => r.revisionNo === selected)) notFound();
  return (
    <OfficialDecision
      caseId={caseId}
      revisions={data.revisions}
      selected={selected}
    />
  );
}
