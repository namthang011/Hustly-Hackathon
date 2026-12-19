import Link from "next/link";
import { requirePortal } from "../../../server/auth/auth";
import {
  findContestBySlug,
  getContestsCatalog,
} from "../../../server/services/contests";
import { QuestionForm } from "../../../components/cases/question-form";

export default async function NewQuestion({
  searchParams,
}: {
  searchParams: Promise<{ contest?: string }>;
}) {
  await requirePortal("PARTICIPANT");
  const { contest: slug } = await searchParams;
  const [catalog, selected] = await Promise.all([
    getContestsCatalog(),
    findContestBySlug(slug),
  ]);

  return (
    <main className="chat-page-main">
      <Link className="back-link" href="/participant">
        ← Quay lại danh sách cuộc thi
      </Link>
      <QuestionForm
        available={true}
        contests={catalog.contests}
        initialContestSlug={selected?.slug ?? catalog.contests[0]?.slug}
      />
    </main>
  );
}
