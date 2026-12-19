import { afterEach, describe, expect, it, vi } from "vitest";
import {
  draftCompetitionWithAi,
  launchCompetitionOrchestration,
  parseEmailList,
  slugifyContestName,
  type OrchestratorPersistence,
} from "../../src/server/services/contest-orchestrator";
import { sendTransactionalEmail } from "../../src/server/services/email";

const OPERATOR = {
  id: "20000000-0000-4000-8000-000000000001",
  role: "OPERATOR" as const,
  name: "Operator BTC",
};

const APPROVER = {
  id: "30000000-0000-4000-8000-000000000001",
  role: "APPROVER" as const,
  name: "Approver BTC",
};

const PARTICIPANT = {
  id: "10000000-0000-4000-8000-000000000001",
  role: "PARTICIPANT" as const,
  name: "Thí sinh",
};

function createMockPersistence(existingSlugs: string[] = []) {
  const state = {
    contests: [] as Array<Record<string, unknown>>,
    rules: [] as Array<{ id: string; code: string; text: string; version: string }>,
    discordChannels: [] as Array<Record<string, unknown>>,
    organizers: [] as Array<Record<string, unknown>>,
    updatedTrace: null as unknown,
  };

  const persistence: OrchestratorPersistence = {
    async ensureActorUser() {},
    async findContestBySlug(slug) {
      return existingSlugs.includes(slug) ? { id: "existing-id" } : null;
    },
    async insertContest(values) {
      const created = {
        id: "50000000-0000-4000-8000-000000000001",
        slug: values.slug,
        name: values.name,
        category: values.category,
        tagline: values.tagline,
        description: values.description,
        deadline: values.deadline,
        teamSize: values.teamSize,
        restrictions: values.restrictions,
        status: values.status ?? "Đang mở",
        createdBy: values.createdBy,
        launchTrace: values.launchTrace ?? [],
        createdAt: new Date("2026-12-19T08:00:00Z"),
      };
      state.contests.push(created);
      return created;
    },
    async updateContestTrace(_id, trace) {
      state.updatedTrace = trace;
    },
    async insertRuleClauses(rows) {
      const saved = rows.map((row) => ({
        id: row.id,
        code: row.code,
        text: row.text,
        version: row.version,
      }));
      state.rules.push(...saved);
      return saved.map(({ id, code }) => ({ id, code }));
    },
    async insertDiscordChannels(rows) {
      const saved = rows.map((row, idx) => ({
        id: `60000000-0000-4000-8000-00000000000${idx + 1}`,
        name: row.name,
        category: row.category ?? "Thông báo",
        description: row.description,
        inviteUrl: row.inviteUrl,
        webhookUrl: row.webhookUrl ?? null,
        autoAnnounce: row.autoAnnounce ?? false,
        active: row.active ?? true,
        lastStatus: row.lastStatus ?? null,
        lastSentAt: null,
        createdAt: new Date("2026-12-19T08:00:00Z"),
      }));
      state.discordChannels.push(...saved);
      return saved;
    },
    async updateDiscordChannelStatus() {},
    async insertOrganizerMembers(rows) {
      const saved = rows.map((row, idx) => ({
        id: `70000000-0000-4000-8000-00000000000${idx + 1}`,
        email: row.email,
        department: row.department ?? "Ban tổ chức",
        roleLabel: row.roleLabel ?? "BTC Member",
        contestSlug: row.contestSlug ?? null,
        status: row.status ?? "ACTIVE",
        addedBy: row.addedBy,
        createdAt: new Date("2026-12-19T08:00:00Z"),
      }));
      state.organizers.push(...saved);
      return saved;
    },
  };

  return { persistence, state };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("BTC Competition Launch Orchestrator Agent", () => {
  it("chặn Thí sinh (PARTICIPANT) với mã 403 trên cả draft và launch", async () => {
    await expect(
      draftCompetitionWithAi(PARTICIPANT, {
        name: "Cuộc thi trái phép",
        brief: "Thí sinh không có quyền tạo cuộc thi mới trong hệ thống.",
      }),
    ).rejects.toMatchObject({ status: 403 });

    const { persistence } = createMockPersistence();
    await expect(
      launchCompetitionOrchestration(
        PARTICIPANT,
        {
          name: "Cuộc thi trái phép",
          tagline: "Tagline test",
          polishedDescription: "Mô tả cuộc thi dài hơn mười ký tự.",
          participantEmailSubject: "Thông báo",
          participantEmailBody: "Nội dung email thử nghiệm dài hơn mười ký tự.",
        },
        { persistence },
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("soạn thảo bản thảo cuộc thi đầy đủ và tiếp thu phản hồi tinh chỉnh từ BTC", async () => {
    const initial = await draftCompetitionWithAi(OPERATOR, {
      name: "Hustly AI Agent Challenge 2026",
      brief:
        "Cuộc thi phát triển AI Agent tự động hóa quy trình hỗ trợ sinh viên và doanh nghiệp vừa và nhỏ.",
      category: "AI & Tự động hóa",
      deadline: "23:59 ngày 20/07/2026",
      teamSize: "2-4 thành viên",
      restrictionsNotes:
        "Cấm dùng dữ liệu cá nhân thật; không được sao chép mã nguồn đã đạt giải trước đây",
    });

    expect(initial.draft.slug).toBe("hustly-ai-agent-challenge-2026");
    expect(initial.draft.ruleClauses.length).toBeGreaterThanOrEqual(5);
    expect(initial.draft.restrictions.some((r) => r.includes("dữ liệu cá nhân thật"))).toBe(
      true,
    );
    expect(initial.draft.discordChannels.length).toBeGreaterThanOrEqual(4);
    expect(initial.draft.participantEmailSubject).toContain("Hustly AI Agent Challenge 2026");
    expect(initial.draft.organizerEmailSubject).toContain("Ban Tổ Chức");

    const refined = await draftCompetitionWithAi(APPROVER, {
      name: initial.draft.name,
      brief:
        "Cuộc thi phát triển AI Agent tự động hóa quy trình hỗ trợ sinh viên và doanh nghiệp vừa và nhỏ.",
      currentDraft: initial.draft,
      refinementFeedback:
        "Bổ sung giải thưởng bảo mật 10 triệu và thêm kênh Discord cho vòng chung kết",
    });

    expect(refined.draft.polishedDescription).toContain("giải thưởng bảo mật 10 triệu");
    expect(refined.draft.ruleClauses.length).toBe(initial.draft.ruleClauses.length + 1);
    expect(refined.draft.restrictions.length).toBe(initial.draft.restrictions.length + 1);
    expect(refined.draft.discordChannels.length).toBe(
      initial.draft.discordChannels.length + 1,
    );
    expect(refined.draft.participantEmailBody).toContain("giải thưởng bảo mật 10 triệu");
  });

  it("tách, lọc trùng lặp email và trích xuất chính xác danh sách Gmail BTC", () => {
    const parsed = parseEmailList(
      "BTC.Lead@gmail.com, invalid-mail, btc.lead@gmail.com;\nops@company.vn\nMember2@googlemail.com  <mentor@gmail.com>",
    );

    expect(parsed.emails).toEqual([
      "btc.lead@gmail.com",
      "ops@company.vn",
      "member2@googlemail.com",
      "mentor@gmail.com",
    ]);
    expect(parsed.gmails).toEqual([
      "btc.lead@gmail.com",
      "member2@googlemail.com",
      "mentor@gmail.com",
    ]);
    expect(parsed.invalid).toEqual(["invalid-mail"]);
    expect(slugifyContestName("Đấu Trường Trí Tuệ Nhân Tạo 2026")).toBe(
      "dau-truong-tri-tue-nhan-tao-2026",
    );
  });

  it("sendTransactionalEmail báo trạng thái trung thực NOT_CONFIGURED, SENT và lỗi HTTP/mạng", async () => {
    const notConfigured = await sendTransactionalEmail(
      {
        to: "student@example.com",
        subject: "Thông báo",
        text: "Nội dung",
        html: "<p>Nội dung</p>",
      },
      { RESEND_API_KEY: "" },
    );
    expect(notConfigured).toEqual({
      to: "student@example.com",
      status: "NOT_CONFIGURED",
      error: "EMAIL_NOT_CONFIGURED",
    });

    const invalidRecipient = await sendTransactionalEmail(
      {
        to: "not-an-email",
        subject: "Thông báo",
        text: "Nội dung",
        html: "<p>Nội dung</p>",
      },
      { RESEND_API_KEY: "re_test" },
    );
    expect(invalidRecipient).toEqual({
      to: "not-an-email",
      status: "FAILED",
      error: "EMAIL_RECIPIENT_INVALID",
    });

    const okFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ id: "em_123" }), { status: 200 }));
    const sent = await sendTransactionalEmail(
      {
        to: "student@example.com",
        subject: "Mở cổng cuộc thi",
        text: "Xin chào",
        html: "<p>Xin chào</p>",
      },
      { RESEND_API_KEY: "re_test", EMAIL_FROM: "Hustly <noreply@hustly.vn>" },
      okFetch,
    );
    expect(sent).toEqual({
      to: "student@example.com",
      status: "SENT",
      error: null,
    });
    expect(okFetch).toHaveBeenCalledTimes(1);

    const errFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("server err", { status: 503 }));
    const failed = await sendTransactionalEmail(
      {
        to: "student@example.com",
        subject: "Mở cổng cuộc thi",
        text: "Xin chào",
        html: "<p>Xin chào</p>",
      },
      { RESEND_API_KEY: "re_test" },
      errFetch,
    );
    expect(failed).toEqual({
      to: "student@example.com",
      status: "FAILED",
      error: "EMAIL_HTTP_503",
    });
  });

  it("điều phối trọn vẹn 5 bước khởi chạy: lưu cuộc thi, nạp luật+giới hạn, mở Discord, thêm Gmail BTC và báo trạng thái email trung thực", async () => {
    const { persistence, state } = createMockPersistence(["ai-sprint-2026"]);
    const drafted = await draftCompetitionWithAi(OPERATOR, {
      name: "AI Sprint 2026",
      brief:
        "Cuộc thi tăng tốc xây dựng ứng dụng AI hỗ trợ học tập và kiểm chứng thông tin cho sinh viên.",
    });

    const result = await launchCompetitionOrchestration(
      OPERATOR,
      {
        ...drafted.draft,
        slug: "ai-sprint-2026",
        organizerEmails: ["lead.btc@gmail.com", "tech.btc@gmail.com", "lead.btc@gmail.com"],
        participantEmails: ["team1@example.com", "team2@example.com"],
        discordInviteBaseUrl: "https://discord.gg/hustly-sprint",
      },
      {
        persistence,
        env: { RESEND_API_KEY: "", NODE_ENV: "test" },
      },
    );

    // 1. Slug collision resolved uniquely
    expect(result.contest.slug).toMatch(/^ai-sprint-2026-[a-f0-9]{6}$/);

    // 2. Both rule clauses AND RESTRICT-... clauses persisted
    expect(result.rulesCreated.some((r) => r.kind === "RULE")).toBe(true);
    expect(
      result.rulesCreated.some(
        (r) => r.kind === "RESTRICTION" && r.code.startsWith("RESTRICT-"),
      ),
    ).toBe(true);
    expect(state.rules.length).toBe(
      drafted.draft.ruleClauses.length + drafted.draft.restrictions.length,
    );

    // 3. Discord channels provisioned
    expect(result.discordChannelsCreated.length).toBe(
      drafted.draft.discordChannels.length,
    );

    // 4. Deduplicated organizer Gmails added to organizer_members
    expect(result.organizersAdded.map((o) => o.email)).toEqual([
      "lead.btc@gmail.com",
      "tech.btc@gmail.com",
    ]);
    expect(result.organizersAdded.every((o) => o.department === "Ban tổ chức")).toBe(
      true,
    );

    // 5. Honest email status (NOT_CONFIGURED when RESEND_API_KEY is empty — NEVER SENT)
    expect(result.emailResults.organizers.every((r) => r.status === "NOT_CONFIGURED")).toBe(
      true,
    );
    expect(
      result.emailResults.participants.every((r) => r.status === "NOT_CONFIGURED"),
    ).toBe(true);
    expect(result.trace.map((t) => t.step)).toEqual([
      "PERSIST_CONTEST",
      "PUBLISH_RULES_AND_RESTRICTIONS",
      "PROVISION_DISCORD_CHANNELS",
      "SYNC_ORGANIZER_GMAILS",
      "DISPATCH_PARTICIPANT_EMAILS",
    ]);
    expect(result.trace[4].status).toBe("SKIPPED");
    expect(state.updatedTrace).toEqual(result.trace);
  });

  it("tự động lấy tài khoản thí sinh trong DB và gửi thẳng về hộp thư mock demo khi không nhập tay email", async () => {
    const { persistence } = createMockPersistence();
    persistence.listParticipantAccounts = async () => [
      { id: "p-1", name: "Thí sinh giả lập", username: "participant" },
      { id: "p-2", name: "Thí sinh Test 2", username: "student.db@example.com" },
    ];

    const drafted = await draftCompetitionWithAi(OPERATOR, {
      name: "Demo Auto Mail Challenge 2026",
      brief:
        "Cuộc thi demo tự động gửi email thông báo cho toàn bộ tài khoản thí sinh trong cơ sở dữ liệu.",
    });

    const sentPayloads: Array<{ to: string; subject: string }> = [];
    const result = await launchCompetitionOrchestration(
      OPERATOR,
      {
        ...drafted.draft,
        organizerEmails: [],
        participantEmails: [],
        notifyDatabaseParticipants: true,
      },
      {
        persistence,
        env: {
          EMAIL_NOTIFY_TO: "mock.participant@example.com",
          NODE_ENV: "test",
        },
        sendEmail: async (payload) => {
          sentPayloads.push({ to: payload.to, subject: payload.subject });
          return { to: payload.to, status: "SENT", error: null };
        },
      },
    );

    expect(sentPayloads.map((p) => p.to).sort()).toEqual([
      "mock.participant@example.com",
      "student.db@example.com",
    ]);
    expect(result.emailResults.participants).toHaveLength(2);
    expect(result.emailResults.participants.every((r) => r.status === "SENT")).toBe(true);
    expect(result.trace[4].status).toBe("DONE");
    expect(result.trace[4].detail).toContain("tài khoản thí sinh DB");
  });
});
