import { loadEnvConfig } from "@next/env";
import { connectDb } from "../../src/server/db/client";
import {
  aiDrafts,
  aiKnowledgeCache,
  approvals,
  cases,
  citations,
  claims,
  deliveries,
  discordChannels,
  proposals,
  publishedRevisions,
  ruleClauses,
  users,
  verifications,
} from "../../src/server/db/schema";
import data from "../../data/rules.sample.json";
loadEnvConfig(process.cwd());

const PARTICIPANT_ID = "10000000-0000-4000-8000-000000000001";
const OPERATOR_ID = "10000000-0000-4000-8000-000000000002";
const APPROVER_ID = "10000000-0000-4000-8000-000000000003";

const DEADLINE_CLAUSE = data.clauses[0];
const TEAM_CLAUSE = data.clauses[1];
const EXCEPTION_CLAUSE = data.clauses[2];

async function main() {
  const { db, sql } = connectDb();
  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(users)
        .values([
          { id: PARTICIPANT_ID, name: "Thí sinh giả lập", role: "PARTICIPANT" },
          { id: OPERATOR_ID, name: "Operator giả lập", role: "OPERATOR" },
          { id: APPROVER_ID, name: "Approver giả lập", role: "APPROVER" },
        ])
        .onConflictDoNothing();

      await tx
        .insert(ruleClauses)
        .values(
          data.clauses.map((c) => ({
            ...c,
            effectiveFrom: new Date(c.effectiveFrom),
            effectiveTo: c.effectiveTo ? new Date(c.effectiveTo) : null,
          })),
        )
        .onConflictDoNothing();

      // Seed 4 clearly labeled [GIẢ LẬP] demo cases across all workflow stages
      const caseFaqId = "30000000-0000-4000-8000-000000000001";
      const caseVerifyId = "30000000-0000-4000-8000-000000000002";
      const caseApprovalId = "30000000-0000-4000-8000-000000000003";
      const casePublishedId = "30000000-0000-4000-8000-000000000004";

      await tx
        .insert(cases)
        .values([
          {
            id: caseFaqId,
            createdBy: PARTICIPANT_ID,
            question:
              "[GIẢ LẬP — HACK@HUSTLY 2026] Hạn nộp bài chính thức và số lượng thành viên tối đa mỗi đội là bao nhiêu?",
            category: "FAQ",
            status: "ANSWERED",
            evidenceStatus: "VERIFIED",
          },
          {
            id: caseVerifyId,
            createdBy: PARTICIPANT_ID,
            question:
              "[GIẢ LẬP — HACK@HUSTLY 2026] Em nộp muộn 2 phút do hệ thống lỗi lúc 23:58 ngày 19/12/2026, có được tính không?",
            category: "EXCEPTION",
            status: "PENDING_VERIFICATION",
            evidenceStatus: "UNVERIFIED",
          },
          {
            id: caseApprovalId,
            createdBy: PARTICIPANT_ID,
            question:
              "[GIẢ LẬP — A.I Thực Chiến] Đội em gặp sự cố gián đoạn cổng nộp bài trong khung bảo trì mẫu và đã gửi log xác minh cho BTC.",
            category: "EXCEPTION",
            status: "PENDING_APPROVAL",
            evidenceStatus: "VERIFIED",
          },
          {
            id: casePublishedId,
            createdBy: PARTICIPANT_ID,
            question:
              "[GIẢ LẬP — Vietnam AI Innovation] Xin xác nhận ngoại lệ nộp bổ sung link bài thuyết trình do sự cố đường truyền giả lập.",
            category: "EXCEPTION",
            status: "PUBLISHED",
            evidenceStatus: "VERIFIED",
          },
        ])
        .onConflictDoNothing();

      await tx
        .insert(citations)
        .values([
          {
            id: "31000000-0000-4000-8000-000000000001",
            caseId: caseFaqId,
            clauseId: DEADLINE_CLAUSE.id,
            quote: DEADLINE_CLAUSE.text,
          },
          {
            id: "31000000-0000-4000-8000-000000000002",
            caseId: caseFaqId,
            clauseId: TEAM_CLAUSE.id,
            quote: TEAM_CLAUSE.text,
          },
          {
            id: "31000000-0000-4000-8000-000000000003",
            caseId: caseVerifyId,
            clauseId: EXCEPTION_CLAUSE.id,
            quote: EXCEPTION_CLAUSE.text,
          },
          {
            id: "31000000-0000-4000-8000-000000000004",
            caseId: caseApprovalId,
            clauseId: EXCEPTION_CLAUSE.id,
            quote: EXCEPTION_CLAUSE.text,
          },
        ])
        .onConflictDoNothing();

      await tx
        .insert(aiDrafts)
        .values([
          {
            id: "32000000-0000-4000-8000-000000000001",
            caseId: caseFaqId,
            content:
              "[GIẢ LẬP] Theo điều khoản mẫu hiệu lực: hạn nộp bài chính thức là 23:59 ngày 19/12/2026 (Asia/Bangkok), và mỗi đội có từ 2 đến 3 thành viên.",
            model: "seed-demo",
            promptVersion: "liveops-v4",
            error: null,
          },
        ])
        .onConflictDoNothing();

      const claimVerifyId = "33000000-0000-4000-8000-000000000001";
      const claimApprovalId = "33000000-0000-4000-8000-000000000002";
      const claimPublishedId = "33000000-0000-4000-8000-000000000003";

      await tx
        .insert(claims)
        .values([
          {
            id: claimVerifyId,
            caseId: caseVerifyId,
            text: "Thí sinh báo hệ thống lỗi từ 23:58 ngày 19/12/2026 khiến bài nộp bị muộn 2 phút.",
            evidenceStatus: "UNVERIFIED",
          },
          {
            id: claimApprovalId,
            caseId: caseApprovalId,
            text: "Cổng nộp bài gián đoạn trong khung 23:58–00:02 theo log giả lập.",
            evidenceStatus: "VERIFIED",
          },
          {
            id: claimPublishedId,
            caseId: casePublishedId,
            text: "Sự cố đường truyền giả lập xảy ra ngay trước hạn nộp 2 phút.",
            evidenceStatus: "VERIFIED",
          },
        ])
        .onConflictDoNothing();

      const verifyApprovalId = "34000000-0000-4000-8000-000000000001";
      const verifyPublishedId = "34000000-0000-4000-8000-000000000002";

      await tx
        .insert(verifications)
        .values([
          {
            id: verifyApprovalId,
            caseId: caseApprovalId,
            claimId: claimApprovalId,
            operatorId: OPERATOR_ID,
            source: "data/system-log.sample.json — GIẢ LẬP",
            finding:
              "Đã đối chiếu log giả lập ghi nhận SUBMISSION_UNAVAILABLE lúc 23:58 và khôi phục lúc 00:02.",
            conclusion: "VERIFIED",
          },
          {
            id: verifyPublishedId,
            caseId: casePublishedId,
            claimId: claimPublishedId,
            operatorId: OPERATOR_ID,
            source: "data/system-log.sample.json — GIẢ LẬP",
            finding:
              "Đã đối chiếu mốc sự cố giả lập khớp với thời điểm thí sinh báo cáo.",
            conclusion: "VERIFIED",
          },
        ])
        .onConflictDoNothing();

      const proposalApprovalId = "35000000-0000-4000-8000-000000000001";
      const proposalPublishedId = "35000000-0000-4000-8000-000000000002";

      await tx
        .insert(proposals)
        .values([
          {
            id: proposalApprovalId,
            caseId: caseApprovalId,
            createdBy: OPERATOR_ID,
            outcome: "GRANT",
            content:
              "[GIẢ LẬP] Chấp thuận gia hạn 5 phút cho ca demo A.I Thực Chiến do đã xác minh log gián đoạn hệ thống.",
            rationale:
              "Bằng chứng log giả lập đã được xác minh VERIFIED, áp dụng điều khoản EXCEPTION.",
            clauseSnapshot: {
              clauses: [
                {
                  id: EXCEPTION_CLAUSE.id,
                  code: EXCEPTION_CLAUSE.code,
                  text: EXCEPTION_CLAUSE.text,
                  version: EXCEPTION_CLAUSE.version,
                },
              ],
              verificationIds: [verifyApprovalId],
              evidenceStatus: "VERIFIED",
              conflictResolution: "",
            },
          },
          {
            id: proposalPublishedId,
            caseId: casePublishedId,
            createdBy: OPERATOR_ID,
            outcome: "GRANT",
            content:
              "[GIẢ LẬP] Chấp thuận bổ sung link bài thuyết trình trong vòng 10 phút cho ca demo Vietnam AI Innovation; chỉ áp dụng trong phạm vi ca mẫu này.",
            rationale:
              "Log giả lập đã xác minh, đủ điều kiện áp dụng ngoại lệ theo điều khoản EXCEPTION.",
            clauseSnapshot: {
              clauses: [
                {
                  id: EXCEPTION_CLAUSE.id,
                  code: EXCEPTION_CLAUSE.code,
                  text: EXCEPTION_CLAUSE.text,
                  version: EXCEPTION_CLAUSE.version,
                },
              ],
              verificationIds: [verifyPublishedId],
              evidenceStatus: "VERIFIED",
              conflictResolution: "",
            },
          },
        ])
        .onConflictDoNothing();

      const approvalPublishedId = "36000000-0000-4000-8000-000000000001";
      await tx
        .insert(approvals)
        .values([
          {
            id: approvalPublishedId,
            proposalId: proposalPublishedId,
            approverId: APPROVER_ID,
            decision: "APPROVE",
            reason:
              "[GIẢ LẬP] Đề xuất phù hợp với điều khoản EXCEPTION và bản ghi xác minh mẫu.",
          },
        ])
        .onConflictDoNothing();

      const revisionPublishedId = "37000000-0000-4000-8000-000000000001";
      await tx
        .insert(publishedRevisions)
        .values([
          {
            id: revisionPublishedId,
            caseId: casePublishedId,
            approvalId: approvalPublishedId,
            revisionNo: 1,
            content:
              "[GIẢ LẬP] Chấp thuận bổ sung link bài thuyết trình trong vòng 10 phút cho ca demo Vietnam AI Innovation; chỉ áp dụng trong phạm vi ca mẫu này.",
            clauseSnapshot: {
              outcome: "GRANT",
              clauses: [
                {
                  code: EXCEPTION_CLAUSE.code,
                  text: EXCEPTION_CLAUSE.text,
                  version: EXCEPTION_CLAUSE.version,
                },
              ],
            },
            supersedesId: null,
          },
        ])
        .onConflictDoNothing();

      await tx
        .insert(deliveries)
        .values([
          {
            id: "38000000-0000-4000-8000-000000000001",
            revisionId: revisionPublishedId,
            channel: "DISCORD",
            status: "FAILED",
            error: "DISCORD_NOT_CONFIGURED",
            attempts: 1,
            sentAt: null,
          },
        ])
        .onConflictDoNothing();

      await tx
        .insert(aiKnowledgeCache)
        .values([
          {
            id: "39000000-0000-4000-8000-000000000001",
            contestSlug: null,
            questionPattern: "Bao lâu đến hạn nộp bài và hạn nộp chính thức là khi nào?",
            normalizedQuestion: "bao lau den han nop bai va han nop chinh thuc la khi nao",
            keywords: ["han", "nop", "bai", "deadline", "bao", "lau", "thoi", "gian"],
            answer:
              "[BTC đã xác nhận] Hạn nộp bài chính thức là 23:59 ngày 19/12/2026 (giờ Việt Nam / Asia/Bangkok). Đội thi nên nộp sớm ít nhất 15 phút để tránh nghẽn cổng.",
            sourceCaseId: caseFaqId,
            approvedById: OPERATOR_ID,
            approvedByName: "Operator giả lập",
            hitCount: 3,
            active: true,
          },
          {
            id: "39000000-0000-4000-8000-000000000002",
            contestSlug: null,
            questionPattern: "Tham gia kênh Discord cuộc thi ở đâu để nhận thông báo mới?",
            normalizedQuestion: "tham gia kenh discord cuoc thi o dau de nhan thong bao moi",
            keywords: ["discord", "kenh", "thong", "bao", "cong", "dong", "tham", "gia"],
            answer:
              "[BTC đã xác nhận] Thí sinh có thể vào trực tiếp khu vực Kênh Discord cộng đồng ngay trên cổng Thí sinh (#thong-bao-chinh-thuc và #hoi-dap-thi-sinh) để nhận cập nhật và trao đổi cùng mentor.",
            sourceCaseId: null,
            approvedById: OPERATOR_ID,
            approvedByName: "Operator giả lập",
            hitCount: 2,
            active: true,
          },
        ])
        .onConflictDoNothing();

      await tx
        .insert(discordChannels)
        .values([
          {
            id: "40000000-0000-4000-8000-000000000001",
            name: "#thong-bao-chinh-thuc",
            category: "Thông báo BTC",
            description:
              "Kênh nhận thông báo chính thức, cập nhật deadline, lịch pitching và quyết định công bố từ BTC.",
            inviteUrl: "https://discord.com/channels/@me",
            webhookUrl: null,
            autoAnnounce: true,
            active: true,
            lastStatus: "READY",
            lastSentAt: null,
          },
          {
            id: "40000000-0000-4000-8000-000000000002",
            name: "#hoi-dap-thi-sinh",
            category: "Hỏi đáp & Mentor",
            description:
              "Kênh trao đổi nhanh cùng mentor, cộng đồng thí sinh và nhận phản hồi mở rộng ngoài AI support.",
            inviteUrl: "https://discord.com/channels/@me",
            webhookUrl: null,
            autoAnnounce: false,
            active: true,
            lastStatus: "READY",
            lastSentAt: null,
          },
          {
            id: "40000000-0000-4000-8000-000000000003",
            name: "#ho-tro-ky-thuat",
            category: "Kỹ thuật & Nộp bài",
            description:
              "Hỗ trợ sự cố cổng nộp bài, tài khoản đội thi, API/sandbox và hướng dẫn kỹ thuật.",
            inviteUrl: "https://discord.com/channels/@me",
            webhookUrl: null,
            autoAnnounce: false,
            active: true,
            lastStatus: "READY",
            lastSentAt: null,
          },
        ])
        .onConflictDoNothing();
    });
    console.log("Seed dữ liệu giả lập (tài khoản, điều khoản, 4 ca mẫu, AI Cache và kênh Discord) hoàn tất");
  } finally {
    await sql.end();
  }
}
main().catch(() => {
  console.error("Seed failed; kiểm tra DB và chạy migrate trước.");
  process.exitCode = 1;
});
