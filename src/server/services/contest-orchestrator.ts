import { randomUUID } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Actor } from "../../domain/authority";
import { getDb } from "../db/client";
import {
  discordChannels,
  managedContests,
  organizerMembers,
  ruleClauses,
  testAccounts,
  users,
  type LaunchTraceStep,
} from "../db/schema";
import { HttpError } from "../http/http";
import {
  escapeHtml,
  sendTransactionalEmail,
  type TransactionalEmailResult,
} from "./email";
import {
  isDiscordBotConfigured,
  provisionContestDiscordChannelsWithBot,
} from "./discord-bot";

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const DEFAULT_DISCORD_INVITE = "https://discord.com/channels/@me";
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export type DraftRuleClause = {
  code: string;
  text: string;
};

export type DraftDiscordChannel = {
  name: string;
  category: string;
  description: string;
  inviteUrl: string;
};

export type CompetitionDraft = {
  slug: string;
  name: string;
  category: string;
  tagline: string;
  polishedDescription: string;
  deadline: string;
  teamSize: string;
  ruleClauses: DraftRuleClause[];
  restrictions: string[];
  discordChannels: DraftDiscordChannel[];
  participantEmailSubject: string;
  participantEmailBody: string;
  organizerEmailSubject: string;
};

export type SafeManagedContest = {
  id: string;
  slug: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  deadline: string;
  teamSize: string;
  restrictions: string[];
  status: string;
  createdBy: string;
  launchTrace: LaunchTraceStep[];
  createdAt: string;
};

export type SafeOrganizerMember = {
  id: string;
  email: string;
  department: string;
  roleLabel: string;
  contestSlug: string | null;
  status: string;
  addedBy: string;
  createdAt: string;
};

export type OrchestratorEmailResult = TransactionalEmailResult & {
  audience: "ORGANIZER" | "PARTICIPANT";
};

export type OrchestratedLaunchResult = {
  contest: SafeManagedContest;
  rulesCreated: Array<{ id: string; code: string; kind: "RULE" | "RESTRICTION" }>;
  discordChannelsCreated: Array<{
    id: string;
    name: string;
    category: string;
    inviteUrl: string;
    lastStatus: string | null;
  }>;
  organizersAdded: SafeOrganizerMember[];
  emailResults: {
    organizers: OrchestratorEmailResult[];
    participants: OrchestratorEmailResult[];
  };
  trace: LaunchTraceStep[];
};

export const draftRuleClauseSchema = z.object({
  code: z.string().trim().min(2).max(80),
  text: z.string().trim().min(5).max(8000),
});

export const draftDiscordChannelSchema = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().min(5).max(300),
  inviteUrl: z.string().trim().optional().default(DEFAULT_DISCORD_INVITE),
});

export const competitionDraftSchema = z.object({
  slug: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(80),
  tagline: z.string().trim().min(5).max(240),
  polishedDescription: z.string().trim().min(10).max(6000),
  deadline: z.string().trim().min(2).max(120),
  teamSize: z.string().trim().min(1).max(80),
  ruleClauses: z.array(draftRuleClauseSchema).min(1).max(40),
  restrictions: z.array(z.string().trim().min(3).max(500)).min(1).max(30),
  discordChannels: z.array(draftDiscordChannelSchema).min(1).max(12),
  participantEmailSubject: z.string().trim().min(3).max(200),
  participantEmailBody: z.string().trim().min(10).max(5000),
  organizerEmailSubject: z.string().trim().min(3).max(200),
});

export const draftCompetitionInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Tên cuộc thi cần ít nhất 2 ký tự.")
    .max(160),
  brief: z
    .string()
    .trim()
    .min(10, "Mô tả sơ bộ cần ít nhất 10 ký tự.")
    .max(4000),
  category: z.string().trim().max(80).optional(),
  deadline: z.string().trim().max(120).optional(),
  teamSize: z.string().trim().max(80).optional(),
  restrictionsNotes: z.string().trim().max(2000).optional(),
  currentDraft: competitionDraftSchema.optional(),
  refinementFeedback: z.string().trim().max(2000).optional(),
});

export const launchCompetitionInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Tên cuộc thi cần ít nhất 2 ký tự.")
    .max(160),
  slug: z.string().trim().max(80).optional(),
  category: z.string().trim().min(2).max(80).default("AI & Hackathon"),
  tagline: z.string().trim().min(3).max(240),
  polishedDescription: z.string().trim().min(10).max(6000),
  deadline: z.string().trim().min(2).max(120).default("Đang cập nhật"),
  teamSize: z.string().trim().min(1).max(80).default("2-4 thành viên"),
  ruleClauses: z.array(draftRuleClauseSchema).default([]),
  restrictions: z.array(z.string().trim().min(2).max(500)).default([]),
  discordChannels: z.array(draftDiscordChannelSchema).default([]),
  participantEmailSubject: z.string().trim().min(3).max(200),
  participantEmailBody: z.string().trim().min(10).max(5000),
  organizerEmailSubject: z.string().trim().max(200).optional(),
  organizerEmails: z.union([z.array(z.string()), z.string()]).default([]),
  participantEmails: z.union([z.array(z.string()), z.string()]).default([]),
  notifyDatabaseParticipants: z.boolean().default(true),
  discordInviteBaseUrl: z.string().trim().optional(),
});

export function assertBtcOrchestratorRole(actor: Actor) {
  if (actor.role !== "OPERATOR" && actor.role !== "APPROVER") {
    throw new HttpError(
      403,
      "Chỉ Ban tổ chức (Operator hoặc Approver) mới được dùng Agent tạo & điều phối cuộc thi.",
    );
  }
}

export function slugifyContestName(raw: string): string {
  const normalized = raw
    .replaceAll("đ", "d")
    .replaceAll("Đ", "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return normalized || "cuoc-thi-moi";
}

export function isValidDiscordInviteUrl(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value.trim());
    return (
      url.protocol === "https:" &&
      (url.hostname === "discord.gg" ||
        url.hostname === "discord.com" ||
        url.hostname === "www.discord.com" ||
        url.hostname === "discordapp.com")
    );
  } catch {
    return false;
  }
}

export function parseEmailList(raw: string | string[] | undefined): {
  emails: string[];
  gmails: string[];
  invalid: string[];
} {
  const tokens: string[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      for (const piece of entry.split(/[\s,;]+/)) {
        if (piece.trim()) tokens.push(piece.trim());
      }
    }
  } else if (typeof raw === "string") {
    for (const piece of raw.split(/[\s,;]+/)) {
      if (piece.trim()) tokens.push(piece.trim());
    }
  }

  const seen = new Set<string>();
  const emails: string[] = [];
  const gmails: string[] = [];
  const invalid: string[] = [];

  for (const token of tokens) {
    const cleaned = token.replace(/^[<("']+|[>)"']+$/g, "").trim();
    if (!cleaned) continue;
    const lowered = cleaned.toLowerCase();
    if (!EMAIL_RE.test(lowered)) {
      invalid.push(cleaned);
      continue;
    }
    if (seen.has(lowered)) continue;
    seen.add(lowered);
    emails.push(lowered);
    if (lowered.endsWith("@gmail.com") || lowered.endsWith("@googlemail.com")) {
      gmails.push(lowered);
    }
  }

  return { emails, gmails, invalid };
}

function normalizeRuleCode(
  contestPrefix: string,
  rawCode: string,
  fallbackIndex: number,
  isRestriction = false,
): string {
  const cleanPrefix = contestPrefix
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "CONTEST";

  if (isRestriction) {
    return `RESTRICT-${cleanPrefix}-${String(fallbackIndex + 1).padStart(2, "0")}`;
  }

  const cleaned = rawCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]+/g, "-")
    .replace(/^[^A-Z0-9]+|-+$/g, "");

  if (!cleaned) {
    return `${cleanPrefix}-RULE-${String(fallbackIndex + 1).padStart(2, "0")}`;
  }
  const prefixed = cleaned.startsWith(`${cleanPrefix}-`)
    ? cleaned
    : `${cleanPrefix}-${cleaned}`;
  return prefixed.slice(0, 78);
}

function normalizeChannelName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "#thong-bao-cuoc-thi";
  const withoutHash = trimmed.replace(/^#+/, "").trim();
  const slug = slugifyContestName(withoutHash);
  return `#${slug}`;
}

function parseNoteLines(notes: string | undefined): string[] {
  if (!notes?.trim()) return [];
  return notes
    .split(/\n|;+/)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter((line) => line.length >= 4);
}

function buildStructuredFallbackDraft(
  input: z.infer<typeof draftCompetitionInputSchema>,
): CompetitionDraft {
  const base = input.currentDraft;
  const name = input.name.trim();
  const slug = base?.slug ? slugifyContestName(base.slug) : slugifyContestName(name);
  const codePrefix = slug.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 18) || "HUSTLY";
  const category =
    input.category?.trim() || base?.category || "AI & Đổi mới sáng tạo";
  const deadline =
    input.deadline?.trim() || base?.deadline || "23:59 ngày 30/06/2026 (GMT+7)";
  const teamSize =
    input.teamSize?.trim() || base?.teamSize || "2–4 thành viên / đội";
  const feedback = input.refinementFeedback?.trim() || "";

  const noteRestrictions = parseNoteLines(input.restrictionsNotes);

  if (base && feedback) {
    const updatedDescription = [
      base.polishedDescription.trim(),
      "",
      `Cập nhật theo yêu cầu tinh chỉnh của BTC: ${feedback}`,
    ].join("\n");

    const nextClauseIndex = base.ruleClauses.length + 1;
    const updatedClauses: DraftRuleClause[] = [
      ...base.ruleClauses,
      {
        code: `${codePrefix}-R${String(nextClauseIndex).padStart(2, "0")}`,
        text: `Điều chỉnh bổ sung theo yêu cầu BTC: ${feedback}`,
      },
    ];

    const updatedRestrictions = [
      ...base.restrictions,
      `Yêu cầu tuân thủ bổ sung: ${feedback}`,
    ];

    const updatedChannels = [...base.discordChannels];
    if (
      /discord|kênh|channel|chung kết|mentor/i.test(feedback) &&
      updatedChannels.length < 10
    ) {
      updatedChannels.push({
        name: `#bo-sung-${slug.slice(0, 20)}`,
        category: "Điều phối BTC",
        description: `Kênh mở rộng theo yêu cầu BTC: ${feedback.slice(0, 180)}`,
        inviteUrl: DEFAULT_DISCORD_INVITE,
      });
    }

    const updatedEmailBody = [
      base.participantEmailBody.trim(),
      "",
      `Lưu ý cập nhật mới từ Ban Tổ Chức: ${feedback}`,
    ].join("\n");

    return {
      ...base,
      name,
      slug,
      category,
      deadline,
      teamSize,
      polishedDescription: updatedDescription,
      ruleClauses: updatedClauses,
      restrictions: updatedRestrictions,
      discordChannels: updatedChannels,
      participantEmailBody: updatedEmailBody,
    };
  }

  const tagline = `${name} — Sân chơi ${category} dành cho các đội thi bứt phá ý tưởng và xây dựng sản phẩm thực tế.`;
  const polishedDescription = [
    `${name} (${category}) được tổ chức nhằm tạo môi trường thi đấu công bằng, minh bạch và ứng dụng thực tiễn cao.`,
    "",
    `Mục tiêu & đề bài cốt lõi: ${input.brief.trim()}`,
    "",
    `Thông tin vận hành chính:`,
    `- Quy mô đội thi: ${teamSize}.`,
    `- Hạn nộp bài chính thức: ${deadline}.`,
    `- Hỗ trợ trực tuyến: Trợ lý AI LiveOps sẽ tự động giải đáp thắc mắc dựa đúng trên thể lệ và giới hạn do Ban Tổ Chức ban hành; mọi ngoại lệ đều được chuyển tới BTC xác minh và phê duyệt.`,
    ...(feedback ? ["", `Điểm nhấn theo chỉ đạo BTC: ${feedback}`] : []),
  ].join("\n");

  const restrictions: string[] = [
    ...noteRestrictions,
    `Mỗi đội thi chỉ được đăng ký tối đa đúng quy mô ${teamSize} và không được thay đổi thành viên sau hạn khóa danh sách nếu chưa có phê duyệt của BTC.`,
    "Nghiêm cấm sao chép mã nguồn, đạo văn, hoặc nộp sản phẩm đã đạt giải tại các cuộc thi khác mà không khai báo phần phát triển mới.",
    "Bài nộp quá hạn sau mốc thời gian chính thức chỉ được xem xét khi có bằng chứng sự cố hệ thống và được BTC phê duyệt qua cổng khiếu nại.",
  ];
  if (feedback) {
    restrictions.push(`Giới hạn bổ sung theo chỉ đạo BTC: ${feedback}`);
  }

  const ruleClauses: DraftRuleClause[] = [
    {
      code: `${codePrefix}-R01`,
      text: `Phạm vi & mục tiêu cuộc thi ${name}: ${input.brief.trim()}`,
    },
    {
      code: `${codePrefix}-R02`,
      text: `Quy mô đội thi áp dụng cho ${name} là ${teamSize}. Mỗi thí sinh chỉ được tham gia duy nhất 01 đội trong suốt thời gian diễn ra cuộc thi.`,
    },
    {
      code: `${codePrefix}-R03`,
      text: `Hạn nộp bài chính thức là ${deadline}. Sản phẩm nộp phải bao gồm mô tả giải pháp, đường dẫn demo hoặc mã nguồn hợp lệ theo đúng hướng dẫn của BTC.`,
    },
    {
      code: `${codePrefix}-R04`,
      text: `Tiêu chí đánh giá gồm: Tính đổi mới & giải quyết đúng bài toán (30%), Khả năng triển khai kỹ thuật (30%), Tác động thực tiễn & trải nghiệm người dùng (25%), Trình bày & phản biện (15%).`,
    },
    {
      code: `${codePrefix}-R05`,
      text: `Mọi thắc mắc về thể lệ được AI hỗ trợ trích dẫn trực tiếp. Các trường hợp ngoại lệ, sự cố kỹ thuật hoặc khiếu nại điểm số phải gửi kèm minh chứng để BTC xác minh và công bố quyết định chính thức.`,
    },
  ];
  if (feedback) {
    ruleClauses.push({
      code: `${codePrefix}-R06`,
      text: `Quy định bổ sung từ Ban Tổ Chức: ${feedback}`,
    });
  }

  const shortSlug = slug.slice(0, 26);
  const discordChannels: DraftDiscordChannel[] = [
    {
      name: `#thong-bao-${shortSlug}`,
      category: "Thông báo BTC",
      description: `Kênh phát thông báo chính thức, lịch thi đấu và quyết định từ BTC cho ${name}.`,
      inviteUrl: DEFAULT_DISCORD_INVITE,
    },
    {
      name: `#hoi-dap-the-le-${shortSlug}`,
      category: "Hỗ trợ & Thể lệ",
      description: `Giải đáp thắc mắc thể lệ, tiêu chí chấm điểm và hướng dẫn nộp bài cho ${name}.`,
      inviteUrl: DEFAULT_DISCORD_INVITE,
    },
    {
      name: `#tim-doi-mentor-${shortSlug}`,
      category: "Cộng đồng",
      description: `Kết nối ghép đội (${teamSize}) và đặt lịch trao đổi cùng Mentor chuyên môn.`,
      inviteUrl: DEFAULT_DISCORD_INVITE,
    },
    {
      name: `#ho-tro-ky-thuat-${shortSlug}`,
      category: "Kỹ thuật",
      description: `Tiếp nhận báo lỗi hệ thống, môi trường triển khai và hướng dẫn tài nguyên kỹ thuật.`,
      inviteUrl: DEFAULT_DISCORD_INVITE,
    },
  ];

  const participantEmailSubject = `[Chính thức mở cổng] ${name} — Thể lệ, hạn nộp & kênh Discord cộng đồng`;
  const participantEmailBody = [
    `Xin chào bạn,`,
    "",
    `Ban Tổ Chức trân trọng thông báo cuộc thi ${name} (${category}) đã chính thức khởi chạy!`,
    "",
    `Tóm tắt cuộc thi:`,
    `${input.brief.trim()}`,
    "",
    `Thông tin quan trọng:`,
    `- Quy mô đội thi: ${teamSize}`,
    `- Hạn nộp bài: ${deadline}`,
    "",
    `Một số quy định & giới hạn cần lưu ý:`,
    ...restrictions.slice(0, 4).map((r, i) => `${i + 1}. ${r}`),
    "",
    `Hãy tham gia các kênh Discord chính thức của cuộc thi để nhận thông báo mới nhất và đặt câu hỏi trực tiếp với Trợ lý AI / BTC bất cứ lúc nào.`,
    "",
    `Chúc bạn và đội thi có một mùa giải thật bùng nổ!`,
    `Trân trọng,`,
    `Ban Tổ Chức ${name}`,
  ].join("\n");

  const organizerEmailSubject = `[Ban Tổ Chức · ${name}] Chào mừng bạn gia nhập bộ phận điều phối cuộc thi`;

  return {
    slug,
    name,
    category,
    tagline,
    polishedDescription,
    deadline,
    teamSize,
    ruleClauses,
    restrictions,
    discordChannels,
    participantEmailSubject,
    participantEmailBody,
    organizerEmailSubject,
  };
}

function sanitizeDraft(draft: CompetitionDraft): CompetitionDraft {
  const slug = slugifyContestName(draft.slug || draft.name);
  return {
    ...draft,
    slug,
    discordChannels: draft.discordChannels.map((ch) => ({
      name: normalizeChannelName(ch.name),
      category: ch.category.trim() || "Thông báo BTC",
      description: ch.description.trim(),
      inviteUrl: isValidDiscordInviteUrl(ch.inviteUrl)
        ? ch.inviteUrl.trim()
        : DEFAULT_DISCORD_INVITE,
    })),
  };
}

export async function draftCompetitionWithAi(
  actor: Actor,
  rawInput: unknown,
): Promise<{ model: string; usedAi: boolean; draft: CompetitionDraft }> {
  assertBtcOrchestratorRole(actor);
  const input = draftCompetitionInputSchema.parse(rawInput);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  if (apiKey && process.env.NODE_ENV !== "test") {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const promptPayload = {
        task: input.currentDraft
          ? "Tinh chỉnh bản thảo cuộc thi hiện tại theo phản hồi mới của Ban Tổ Chức."
          : "Mở rộng mô tả sơ bộ của Ban Tổ Chức thành bộ đề án cuộc thi đầy đủ.",
        name: input.name,
        brief: input.brief,
        category: input.category || "AI & Công nghệ",
        deadline: input.deadline || "23:59 ngày 30/06/2026 (GMT+7)",
        teamSize: input.teamSize || "2-4 thành viên",
        restrictionsNotes: input.restrictionsNotes || "",
        currentDraft: input.currentDraft ?? null,
        refinementFeedback: input.refinementFeedback || "",
      };

      const response = await ai.models.generateContent({
        model,
        contents: JSON.stringify(promptPayload),
        config: {
          httpOptions: { timeout: 25000 },
          systemInstruction:
            "Bạn là Agent cố vấn tổ chức cuộc thi (BTC Competition Launch Orchestrator) cho nền tảng Hustly LiveOps. Trả lời 100% bằng tiếng Việt chuyên nghiệp, rõ ràng, sát thực tế. Tạo JSON đúng schema: slug không dấu gạch ngang, tagline ấn tượng, polishedDescription mạch lạc, ít nhất 4 ruleClauses rõ ràng (mã code ngắn bằng chữ in hoa/số/gạch ngang để AI hỗ trợ trích dẫn), ít nhất 3 restrictions chặt chẽ (nếu BTC nêu restrictionsNotes hoặc refinementFeedback thì bắt buộc phản ánh đầy đủ), 3-5 discordChannels thiết thực (inviteUrl để 'https://discord.com/channels/@me' nếu không có link cụ thể), participantEmailSubject, participantEmailBody và organizerEmailSubject. Nếu có currentDraft và refinementFeedback, giữ những phần tốt của currentDraft và cập nhật triệt để theo refinementFeedback.",
          responseMimeType: "application/json",
          responseJsonSchema: z.toJSONSchema(competitionDraftSchema),
        },
      });

      const parsed = competitionDraftSchema.parse(
        JSON.parse(response.text ?? ""),
      );
      return {
        model,
        usedAi: true,
        draft: sanitizeDraft(parsed),
      };
    } catch (error) {
      console.error(
        "Competition AI draft fallback triggered",
        error instanceof Error ? error.name : "UnknownError",
      );
    }
  }

  return {
    model: "structured-fallback",
    usedAi: false,
    draft: buildStructuredFallbackDraft(input),
  };
}

function buildParticipantEmailHtml(params: {
  contestName: string;
  tagline: string;
  deadline: string;
  teamSize: string;
  body: string;
  discordChannels: Array<{ name: string; description: string; inviteUrl: string }>;
}): string {
  const channelItems = params.discordChannels
    .map(
      (ch) =>
        `<li style="margin:0 0 6px"><strong>${escapeHtml(ch.name)}</strong>: ${escapeHtml(ch.description)} — <a href="${escapeHtml(ch.inviteUrl)}">Tham gia kênh</a></li>`,
    )
    .join("");

  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:0 auto;color:#111827;line-height:1.6">
      <p style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#0e4bbd;margin:0 0 8px;font-weight:700">
        Hustly LiveOps · Thông báo khởi chạy cuộc thi
      </p>
      <h2 style="margin:0 0 8px;color:#071645">${escapeHtml(params.contestName)}</h2>
      <p style="margin:0 0 16px;color:#425482">${escapeHtml(params.tagline)}</p>
      <div style="padding:12px 16px;background:#f2f5ff;border-radius:10px;margin:0 0 16px">
        <p style="margin:0 0 4px"><strong>Hạn nộp bài:</strong> ${escapeHtml(params.deadline)}</p>
        <p style="margin:0"><strong>Quy mô đội thi:</strong> ${escapeHtml(params.teamSize)}</p>
      </div>
      <div style="white-space:pre-wrap;margin:0 0 18px">${escapeHtml(params.body)}</div>
      ${
        channelItems
          ? `<h3 style="margin:0 0 8px;font-size:15px">Kênh Discord chính thức</h3><ul style="padding-left:20px;margin:0 0 18px">${channelItems}</ul>`
          : ""
      }
      <p style="font-size:12px;color:#6477a6;margin:0">
        Email được điều phối tự động bởi Hustly BTC Launch Orchestrator Agent.
      </p>
    </div>
  `.trim();
}

function buildOrganizerEmailHtml(params: {
  contestName: string;
  contestSlug: string;
  deadline: string;
  rulesCount: number;
  channelsCount: number;
  recipientEmail: string;
}): string {
  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:620px;margin:0 auto;color:#111827;line-height:1.6">
      <p style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#0e4bbd;margin:0 0 8px;font-weight:700">
        Hustly LiveOps · Ban Tổ Chức
      </p>
      <h2 style="margin:0 0 12px;color:#071645">Bạn đã được thêm vào Ban Tổ Chức cuộc thi ${escapeHtml(params.contestName)}</h2>
      <p style="margin:0 0 12px">Xin chào <strong>${escapeHtml(params.recipientEmail)}</strong>,</p>
      <p style="margin:0 0 14px">
        Agent điều phối đã tự động ghi nhận địa chỉ email của bạn vào bộ phận <strong>Ban tổ chức</strong> cho cuộc thi <strong>${escapeHtml(params.contestName)}</strong> (mã: <code>${escapeHtml(params.contestSlug)}</code>).
      </p>
      <ul style="padding-left:20px;margin:0 0 16px">
        <li>Hạn nộp bài cuộc thi: <strong>${escapeHtml(params.deadline)}</strong></li>
        <li>Thể lệ & giới hạn đã nạp cho AI hỗ trợ: <strong>${params.rulesCount} điều khoản</strong></li>
        <li>Kênh Discord đã khởi tạo: <strong>${params.channelsCount} kênh</strong></li>
      </ul>
      <p style="font-size:12px;color:#6477a6;margin:0">
        Vui lòng đăng nhập cổng BTC (Operator / Approver) trên Hustly LiveOps để theo dõi hàng chờ ca ngoại lệ và vận hành cuộc thi.
      </p>
    </div>
  `.trim();
}

export function toSafeManagedContest(
  row: typeof managedContests.$inferSelect,
): SafeManagedContest {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    tagline: row.tagline,
    description: row.description,
    deadline: row.deadline,
    teamSize: row.teamSize,
    restrictions: Array.isArray(row.restrictions) ? row.restrictions : [],
    status: row.status,
    createdBy: row.createdBy,
    launchTrace: Array.isArray(row.launchTrace) ? row.launchTrace : [],
    createdAt: row.createdAt.toISOString(),
  };
}

export function toSafeOrganizerMember(
  row: typeof organizerMembers.$inferSelect,
): SafeOrganizerMember {
  return {
    id: row.id,
    email: row.email,
    department: row.department,
    roleLabel: row.roleLabel,
    contestSlug: row.contestSlug ?? null,
    status: row.status,
    addedBy: row.addedBy,
    createdAt: row.createdAt.toISOString(),
  };
}

export interface OrchestratorPersistence {
  ensureActorUser(actor: Actor & { name?: string }): Promise<void>;
  findContestBySlug(slug: string): Promise<{ id: string } | null>;
  insertContest(
    values: typeof managedContests.$inferInsert,
  ): Promise<typeof managedContests.$inferSelect>;
  updateContestTrace(id: string, trace: LaunchTraceStep[]): Promise<void>;
  insertRuleClauses(
    rows: Array<typeof ruleClauses.$inferInsert>,
  ): Promise<Array<{ id: string; code: string }>>;
  insertDiscordChannels(
    rows: Array<typeof discordChannels.$inferInsert>,
  ): Promise<Array<typeof discordChannels.$inferSelect>>;
  updateDiscordChannelStatus(
    id: string,
    status: string,
    sentAt: Date,
  ): Promise<void>;
  insertOrganizerMembers(
    rows: Array<typeof organizerMembers.$inferInsert>,
  ): Promise<Array<typeof organizerMembers.$inferSelect>>;
  listParticipantAccounts?(): Promise<
    Array<{ id: string; name: string; username: string | null }>
  >;
}

function createDrizzlePersistence(): OrchestratorPersistence {
  const db = getDb();
  return {
    async ensureActorUser(actor) {
      await db
        .insert(users)
        .values({
          id: actor.id,
          role: actor.role,
          name: actor.name?.trim() || "Ban tổ chức",
        })
        .onConflictDoNothing();
    },
    async findContestBySlug(slug) {
      const [row] = await db
        .select({ id: managedContests.id })
        .from(managedContests)
        .where(eq(managedContests.slug, slug))
        .limit(1);
      return row ?? null;
    },
    async insertContest(values) {
      const [created] = await db
        .insert(managedContests)
        .values(values)
        .returning();
      return created;
    },
    async updateContestTrace(id, trace) {
      await db
        .update(managedContests)
        .set({ launchTrace: trace })
        .where(eq(managedContests.id, id));
    },
    async insertRuleClauses(rows) {
      if (!rows.length) return [];
      return db
        .insert(ruleClauses)
        .values(rows)
        .returning({ id: ruleClauses.id, code: ruleClauses.code });
    },
    async insertDiscordChannels(rows) {
      if (!rows.length) return [];
      return db.insert(discordChannels).values(rows).returning();
    },
    async updateDiscordChannelStatus(id, status, sentAt) {
      await db
        .update(discordChannels)
        .set({ lastStatus: status, lastSentAt: sentAt })
        .where(eq(discordChannels.id, id));
    },
    async insertOrganizerMembers(rows) {
      if (!rows.length) return [];
      return db.insert(organizerMembers).values(rows).returning();
    },
    async listParticipantAccounts() {
      const rows = await db
        .select({
          id: users.id,
          name: users.name,
          username: testAccounts.username,
        })
        .from(users)
        .leftJoin(testAccounts, eq(testAccounts.userId, users.id))
        .where(eq(users.role, "PARTICIPANT"))
        .limit(100);
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        username: r.username ?? null,
      }));
    },
  };
}

export async function launchCompetitionOrchestration(
  actor: Actor & { name?: string },
  rawInput: unknown,
  deps?: {
    persistence?: OrchestratorPersistence;
    sendEmail?: typeof sendTransactionalEmail;
    fetchFn?: typeof fetch;
    env?: Partial<NodeJS.ProcessEnv>;
  },
): Promise<OrchestratedLaunchResult> {
  assertBtcOrchestratorRole(actor);
  const input = launchCompetitionInputSchema.parse(rawInput);

  const env = deps?.env ?? process.env;
  const fetchFn = deps?.fetchFn ?? fetch;
  const sendEmail = deps?.sendEmail ?? sendTransactionalEmail;
  const store = deps?.persistence ?? createDrizzlePersistence();

  const trace: LaunchTraceStep[] = [];
  const organizerEmailList = parseEmailList(input.organizerEmails);
  const participantEmailList = parseEmailList(input.participantEmails);
  const baseInviteUrl = isValidDiscordInviteUrl(input.discordInviteBaseUrl)
    ? input.discordInviteBaseUrl!.trim()
    : DEFAULT_DISCORD_INVITE;

  // Step 1: PERSIST_CONTEST
  const step1Start = Date.now();
  await store.ensureActorUser(actor);
  const baseSlug = slugifyContestName(input.slug || input.name);
  const existing = await store.findContestBySlug(baseSlug);
  const finalSlug = existing
    ? `${baseSlug}-${randomUUID().slice(0, 6)}`
    : baseSlug;

  const contestRow = await store.insertContest({
    slug: finalSlug,
    name: input.name,
    category: input.category,
    tagline: input.tagline,
    description: input.polishedDescription,
    deadline: input.deadline,
    teamSize: input.teamSize,
    restrictions: input.restrictions,
    status: "Đang mở",
    createdBy: actor.id,
    launchTrace: [],
  });

  trace.push({
    step: "PERSIST_CONTEST",
    title: "Lưu hồ sơ cuộc thi vào hệ thống",
    status: "DONE",
    detail: `Đã tạo cuộc thi "${contestRow.name}" (slug: ${contestRow.slug}, trạng thái: ${contestRow.status}).`,
    durationMs: Date.now() - step1Start,
  });

  // Step 2: PUBLISH_RULES_AND_RESTRICTIONS
  const step2Start = Date.now();
  const rulesCreated: Array<{
    id: string;
    code: string;
    kind: "RULE" | "RESTRICTION";
  }> = [];
  const now = new Date();
  const ruleVersion = `contest-${contestRow.slug}-v1`;
  const usedCodes = new Set<string>();

  const clauseRowsToInsert: Array<
    typeof ruleClauses.$inferInsert & { _kind: "RULE" | "RESTRICTION" }
  > = [];

  input.ruleClauses.forEach((clause, idx) => {
    let code = normalizeRuleCode(contestRow.slug, clause.code, idx, false);
    if (usedCodes.has(code)) {
      code = `${code}-${idx + 1}`.slice(0, 78);
    }
    usedCodes.add(code);
    clauseRowsToInsert.push({
      id: randomUUID(),
      code,
      text: `[${contestRow.name}] ${clause.text}`,
      version: ruleVersion,
      effectiveFrom: now,
      effectiveTo: null,
      _kind: "RULE",
    });
  });

  input.restrictions.forEach((restriction, idx) => {
    let code = normalizeRuleCode(contestRow.slug, "", idx, true);
    if (usedCodes.has(code)) {
      code = `${code}-${idx + 1}`.slice(0, 78);
    }
    usedCodes.add(code);
    clauseRowsToInsert.push({
      id: randomUUID(),
      code,
      text: `[Giới hạn cuộc thi ${contestRow.name}] ${restriction}`,
      version: ruleVersion,
      effectiveFrom: now,
      effectiveTo: null,
      _kind: "RESTRICTION",
    });
  });

  if (clauseRowsToInsert.length === 0) {
    trace.push({
      step: "PUBLISH_RULES_AND_RESTRICTIONS",
      title: "Nạp thể lệ & giới hạn cho AI hỗ trợ",
      status: "SKIPPED",
      detail: "Không có điều khoản thể lệ hay giới hạn nào để nạp.",
      durationMs: Date.now() - step2Start,
    });
  } else {
    try {
      const inserted = await store.insertRuleClauses(
        clauseRowsToInsert.map(({ _kind: _ignored, ...row }) => row),
      );
      inserted.forEach((row, index) => {
        rulesCreated.push({
          id: row.id,
          code: row.code,
          kind: clauseRowsToInsert[index]?._kind ?? "RULE",
        });
      });
      const ruleCount = rulesCreated.filter((r) => r.kind === "RULE").length;
      const restrictCount = rulesCreated.filter(
        (r) => r.kind === "RESTRICTION",
      ).length;
      trace.push({
        step: "PUBLISH_RULES_AND_RESTRICTIONS",
        title: "Nạp thể lệ & giới hạn cho AI hỗ trợ",
        status: "DONE",
        detail: `Đã xuất bản ${ruleCount} điều khoản thể lệ + ${restrictCount} giới hạn (mã RESTRICT-...) vào bảng rule_clauses (phiên bản ${ruleVersion}). AI hỗ trợ áp dụng ngay lập tức.`,
        durationMs: Date.now() - step2Start,
      });
    } catch (error) {
      trace.push({
        step: "PUBLISH_RULES_AND_RESTRICTIONS",
        title: "Nạp thể lệ & giới hạn cho AI hỗ trợ",
        status: "FAILED",
        detail: `Lỗi nạp thể lệ: ${error instanceof Error ? error.message : "DB_ERROR"}`,
        durationMs: Date.now() - step2Start,
      });
    }
  }

  // Step 3: PROVISION_DISCORD_CHANNELS (Real Discord Bot API if configured, else Webhook/DB)
  const step3Start = Date.now();
  const discordChannelsCreated: OrchestratedLaunchResult["discordChannelsCreated"] =
    [];
  const webhookUrl = env.DISCORD_WEBHOOK_URL?.trim() || null;

  if (input.discordChannels.length === 0) {
    trace.push({
      step: "PROVISION_DISCORD_CHANNELS",
      title: "Khởi tạo các kênh Discord cuộc thi",
      status: "SKIPPED",
      detail: "Không có kênh Discord nào trong kế hoạch khởi chạy.",
      durationMs: Date.now() - step3Start,
    });
  } else {
    try {
      const announcementText = `**[Hustly LiveOps · Khởi chạy cuộc thi mới]**\n**${contestRow.name}** (${contestRow.category})\n${contestRow.tagline}\n• Hạn nộp: ${contestRow.deadline}\n• Đội thi: ${contestRow.teamSize}\n• Kênh cộng đồng: ${input.discordChannels.map((c) => normalizeChannelName(c.name)).join(", ")}`;

      let botResult: Awaited<
        ReturnType<typeof provisionContestDiscordChannelsWithBot>
      > | null = null;
      if (isDiscordBotConfigured(env) && env.NODE_ENV !== "test") {
        botResult = await provisionContestDiscordChannelsWithBot(
          {
            contestName: contestRow.name,
            channels: input.discordChannels.map((c) => ({
              name: normalizeChannelName(c.name),
              description: c.description.trim(),
            })),
            announcementText,
          },
          env,
          fetchFn,
        );
      }

      const insertedChannels = await store.insertDiscordChannels(
        input.discordChannels.map((ch, idx) => {
          const provisioned = botResult?.channels[idx];
          const resolvedInvite =
            provisioned?.inviteUrl ??
            (isValidDiscordInviteUrl(ch.inviteUrl)
              ? ch.inviteUrl.trim()
              : baseInviteUrl);
          const resolvedWebhook = provisioned?.webhookUrl ?? null;
          const resolvedStatus = provisioned?.createdByBot
            ? "BOT_CREATED"
            : resolvedWebhook || webhookUrl
              ? "CONFIGURED"
              : "INVITE_ONLY";
          return {
            name: provisioned?.name ?? normalizeChannelName(ch.name),
            category: ch.category.trim() || "Thông báo BTC",
            description: ch.description.trim(),
            inviteUrl: resolvedInvite,
            webhookUrl: resolvedWebhook,
            autoAnnounce: idx === 0,
            active: true,
            lastStatus: resolvedStatus,
          };
        }),
      );

      const botCreatedCount =
        botResult?.channels.filter((c) => c.createdByBot).length ?? 0;

      let webhookSummary =
        botCreatedCount > 0
          ? `Discord Bot đã tự tạo ${botCreatedCount}/${input.discordChannels.length} kênh thật trên Server kèm Invite & Webhook`
          : "Chỉ link mời (chưa cấu hình DISCORD_BOT_TOKEN/DISCORD_WEBHOOK_URL)";

      if (
        botCreatedCount === 0 &&
        webhookUrl &&
        env.NODE_ENV !== "test" &&
        insertedChannels[0]
      ) {
        try {
          const res = await fetchFn(webhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content: announcementText }),
            signal: AbortSignal.timeout(5000),
          });
          const status = res.ok ? "SENT" : `HTTP_${res.status}`;
          await store.updateDiscordChannelStatus(
            insertedChannels[0].id,
            status,
            new Date(),
          );
          insertedChannels[0] = { ...insertedChannels[0], lastStatus: status };
          webhookSummary = res.ok
            ? "Đã phát thông báo khởi chạy qua Discord Webhook (SENT)"
            : `Webhook phản hồi ${status}`;
        } catch {
          await store.updateDiscordChannelStatus(
            insertedChannels[0].id,
            "NETWORK_ERROR",
            new Date(),
          );
          insertedChannels[0] = {
            ...insertedChannels[0],
            lastStatus: "NETWORK_ERROR",
          };
          webhookSummary = "Không kết nối được Discord Webhook (NETWORK_ERROR)";
        }
      }

      for (const ch of insertedChannels) {
        discordChannelsCreated.push({
          id: ch.id,
          name: ch.name,
          category: ch.category,
          inviteUrl: ch.inviteUrl,
          lastStatus: ch.lastStatus ?? null,
        });
      }

      trace.push({
        step: "PROVISION_DISCORD_CHANNELS",
        title: "Khởi tạo các kênh Discord cuộc thi",
        status: "DONE",
        detail: `Đã tạo ${discordChannelsCreated.length} kênh Discord (${discordChannelsCreated.map((c) => c.name).join(", ")}). ${webhookSummary}.`,
        durationMs: Date.now() - step3Start,
      });
    } catch (error) {
      trace.push({
        step: "PROVISION_DISCORD_CHANNELS",
        title: "Khởi tạo các kênh Discord cuộc thi",
        status: "FAILED",
        detail: `Lỗi khởi tạo kênh Discord: ${error instanceof Error ? error.message : "DB_ERROR"}`,
        durationMs: Date.now() - step3Start,
      });
    }
  }

  // Step 4: SYNC_ORGANIZER_GMAILS
  const step4Start = Date.now();
  const organizersAdded: SafeOrganizerMember[] = [];
  const organizerEmailResults: OrchestratorEmailResult[] = [];

  if (organizerEmailList.emails.length === 0) {
    trace.push({
      step: "SYNC_ORGANIZER_GMAILS",
      title: "Thêm thành viên BTC (Gmail) vào bộ phận tổ chức",
      status: "SKIPPED",
      detail:
        organizerEmailList.invalid.length > 0
          ? `Không có email hợp lệ nào (bỏ qua ${organizerEmailList.invalid.length} địa chỉ sai định dạng).`
          : "Không có địa chỉ Gmail thành viên BTC nào được nhập.",
      durationMs: Date.now() - step4Start,
    });
  } else {
    try {
      const insertedOrganizers = await store.insertOrganizerMembers(
        organizerEmailList.emails.map((email) => ({
          email,
          department: "Ban tổ chức",
          roleLabel: "BTC Member",
          contestSlug: contestRow.slug,
          status: "ACTIVE",
          addedBy: actor.id,
        })),
      );
      for (const member of insertedOrganizers) {
        organizersAdded.push(toSafeOrganizerMember(member));
      }

      const organizerSubject =
        input.organizerEmailSubject?.trim() ||
        `[Ban Tổ Chức · ${contestRow.name}] Bạn đã được thêm vào bộ phận tổ chức`;

      for (const member of organizersAdded) {
        const text = [
          `Xin chào ${member.email},`,
          "",
          `Bạn vừa được thêm tự động vào bộ phận ${member.department} (${member.roleLabel}) của cuộc thi ${contestRow.name} (${contestRow.slug}).`,
          `- Hạn nộp bài: ${contestRow.deadline}`,
          `- Điều khoản & giới hạn đã nạp AI: ${rulesCreated.length}`,
          `- Kênh Discord đã khởi tạo: ${discordChannelsCreated.length}`,
          "",
          `Vui lòng truy cập cổng BTC trên Hustly LiveOps để phối hợp vận hành.`,
        ].join("\n");

        const html = buildOrganizerEmailHtml({
          contestName: contestRow.name,
          contestSlug: contestRow.slug,
          deadline: contestRow.deadline,
          rulesCount: rulesCreated.length,
          channelsCount: discordChannelsCreated.length,
          recipientEmail: member.email,
        });

        const res = await sendEmail(
          { to: member.email, subject: organizerSubject, text, html },
          env,
          fetchFn,
        );
        organizerEmailResults.push({ ...res, audience: "ORGANIZER" });
      }

      const sentCount = organizerEmailResults.filter(
        (r) => r.status === "SENT",
      ).length;
      const notCfgCount = organizerEmailResults.filter(
        (r) => r.status === "NOT_CONFIGURED",
      ).length;
      const failedCount = organizerEmailResults.filter(
        (r) => r.status === "FAILED",
      ).length;

      trace.push({
        step: "SYNC_ORGANIZER_GMAILS",
        title: "Thêm thành viên BTC (Gmail) vào bộ phận tổ chức",
        status: "DONE",
        detail: `Đã thêm ${organizersAdded.length} thành viên (${organizerEmailList.gmails.length} Gmail) vào Ban tổ chức. Email onboarding: ${sentCount} SENT, ${notCfgCount} NOT_CONFIGURED, ${failedCount} FAILED.`,
        durationMs: Date.now() - step4Start,
      });
    } catch (error) {
      trace.push({
        step: "SYNC_ORGANIZER_GMAILS",
        title: "Thêm thành viên BTC (Gmail) vào bộ phận tổ chức",
        status: "FAILED",
        detail: `Lỗi đồng bộ danh sách BTC: ${error instanceof Error ? error.message : "DB_ERROR"}`,
        durationMs: Date.now() - step4Start,
      });
    }
  }

  // Step 5: DISPATCH_PARTICIPANT_EMAILS (auto-includes DB/mock participant accounts when enabled)
  const step5Start = Date.now();
  const participantEmailResults: OrchestratorEmailResult[] = [];
  const mergedParticipantEmails = new Set<string>(participantEmailList.emails);
  let dbParticipantsMatched = 0;
  let mockFallbackUsed = false;

  if (input.notifyDatabaseParticipants) {
    try {
      const dbAccounts = (await store.listParticipantAccounts?.()) ?? [];
      dbParticipantsMatched = dbAccounts.length;
      const mockDemoEmail = env.EMAIL_NOTIFY_TO?.trim().toLowerCase() || "";

      for (const acc of dbAccounts) {
        if (acc.username && EMAIL_RE.test(acc.username.trim().toLowerCase())) {
          mergedParticipantEmails.add(acc.username.trim().toLowerCase());
        } else if (mockDemoEmail && EMAIL_RE.test(mockDemoEmail)) {
          mergedParticipantEmails.add(mockDemoEmail);
          mockFallbackUsed = true;
        }
      }
      // Even if DB has no seeded row yet in demo mode, fall back to mock inbox if configured
      if (
        mergedParticipantEmails.size === 0 &&
        mockDemoEmail &&
        EMAIL_RE.test(mockDemoEmail)
      ) {
        mergedParticipantEmails.add(mockDemoEmail);
        mockFallbackUsed = true;
      }
    } catch {
      // Keep any manually entered emails intact
    }
  }

  const targetParticipantEmails = [...mergedParticipantEmails];

  if (targetParticipantEmails.length === 0) {
    trace.push({
      step: "DISPATCH_PARTICIPANT_EMAILS",
      title: "Gửi email thông báo khởi chạy tới thí sinh",
      status: "SKIPPED",
      detail:
        participantEmailList.invalid.length > 0
          ? `Không có email thí sinh hợp lệ nào (bỏ qua ${participantEmailList.invalid.length} địa chỉ sai định dạng).`
          : "Không có email thí sinh nhập tay hoặc hộp thư mock demo (EMAIL_NOTIFY_TO) được cấu hình.",
      durationMs: Date.now() - step5Start,
    });
  } else {
    const channelSummaryText = discordChannelsCreated.length
      ? [
          "",
          "Các kênh Discord chính thức:",
          ...discordChannelsCreated.map((ch) => `- ${ch.name}: ${ch.inviteUrl}`),
        ].join("\n")
      : "";

    const htmlBody = buildParticipantEmailHtml({
      contestName: contestRow.name,
      tagline: contestRow.tagline,
      deadline: contestRow.deadline,
      teamSize: contestRow.teamSize,
      body: input.participantEmailBody,
      discordChannels: discordChannelsCreated.map((ch) => ({
        name: ch.name,
        description: ch.category,
        inviteUrl: ch.inviteUrl,
      })),
    });

    for (const email of targetParticipantEmails) {
      const textBody = `${input.participantEmailBody}${channelSummaryText}`;
      const res = await sendEmail(
        {
          to: email,
          subject: input.participantEmailSubject,
          text: textBody,
          html: htmlBody,
        },
        env,
        fetchFn,
      );
      participantEmailResults.push({ ...res, audience: "PARTICIPANT" });
    }

    const sentCount = participantEmailResults.filter(
      (r) => r.status === "SENT",
    ).length;
    const notCfgCount = participantEmailResults.filter(
      (r) => r.status === "NOT_CONFIGURED",
    ).length;
    const failedCount = participantEmailResults.filter(
      (r) => r.status === "FAILED",
    ).length;
    const total = participantEmailResults.length;

    let stepStatus: LaunchTraceStep["status"] = "DONE";
    if (sentCount === 0 && notCfgCount === total) {
      stepStatus = "SKIPPED";
    } else if (sentCount === 0 && failedCount > 0) {
      stepStatus = "FAILED";
    }

    const dbSourceNote = mockFallbackUsed
      ? ` (tự động lấy ${dbParticipantsMatched} tài khoản thí sinh DB → gửi tới hộp thư mock demo)`
      : dbParticipantsMatched > 0 && input.notifyDatabaseParticipants
        ? ` (đồng bộ từ ${dbParticipantsMatched} tài khoản thí sinh DB)`
        : "";

    trace.push({
      step: "DISPATCH_PARTICIPANT_EMAILS",
      title: "Gửi email thông báo khởi chạy tới thí sinh",
      status: stepStatus,
      detail:
        notCfgCount === total
          ? `Chưa cấu hình RESEND_API_KEY nên 0/${total} email được gửi${dbSourceNote}.`
          : `Kết quả gửi tới ${total} thí sinh qua Resend${dbSourceNote}: ${sentCount} SENT, ${notCfgCount} NOT_CONFIGURED, ${failedCount} FAILED.`,
      durationMs: Date.now() - step5Start,
    });
  }

  try {
    await store.updateContestTrace(contestRow.id, trace);
  } catch (error) {
    console.error(
      "Failed to persist launch trace",
      error instanceof Error ? error.name : "UnknownError",
    );
  }

  return {
    contest: toSafeManagedContest({ ...contestRow, launchTrace: trace }),
    rulesCreated,
    discordChannelsCreated,
    organizersAdded,
    emailResults: {
      organizers: organizerEmailResults,
      participants: participantEmailResults,
    },
    trace,
  };
}

export async function listOrchestratedOverview(): Promise<{
  contests: SafeManagedContest[];
  organizers: SafeOrganizerMember[];
  participantDbCount: number;
  mockInboxConfigured: boolean;
}> {
  const mockInboxConfigured = Boolean(process.env.EMAIL_NOTIFY_TO?.trim());
  try {
    const db = getDb();
    const [contestRows, organizerRows, participantRows] = await Promise.all([
      db
        .select()
        .from(managedContests)
        .orderBy(desc(managedContests.createdAt))
        .limit(50),
      db
        .select()
        .from(organizerMembers)
        .orderBy(desc(organizerMembers.createdAt))
        .limit(100),
      db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, "PARTICIPANT"))
        .limit(200),
    ]);

    return {
      contests: contestRows.map(toSafeManagedContest),
      organizers: organizerRows.map(toSafeOrganizerMember),
      participantDbCount: participantRows.length,
      mockInboxConfigured,
    };
  } catch {
    return {
      contests: [],
      organizers: [],
      participantDbCount: 0,
      mockInboxConfigured,
    };
  }
}
