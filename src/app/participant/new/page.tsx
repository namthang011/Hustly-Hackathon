import Link from "next/link";
import { requirePortal } from "../../../server/auth/auth";
import { QuestionForm } from "../../../components/cases/question-form";
export default async function NewQuestion() {
 await requirePortal("PARTICIPANT");
 return <main><Link href="/participant">← Câu hỏi của bạn</Link><h1>Gửi câu hỏi</h1><nav aria-label="Tiến trình gửi câu hỏi" className="case-progress"><ol><li className="selected" aria-current="step">1. Gửi câu hỏi</li><li>2. Theo dõi xử lý</li><li>3. Xem quyết định</li></ol></nav><section><QuestionForm available={true} /></section></main>;
}
