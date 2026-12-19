"use client";

import { useMemo, useState, type FormEvent } from "react";
import type {
  CompetitionDraft,
  DraftDiscordChannel,
  DraftRuleClause,
  OrchestratedLaunchResult,
  SafeManagedContest,
  SafeOrganizerMember,
} from "../../server/services/contest-orchestrator";

type Step = 1 | 2 | 3;

function splitEmailsPreview(raw: string): string[] {
  const re = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const cleaned = part.trim().toLowerCase();
    if (cleaned && re.test(cleaned) && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }
  return out;
}

function statusBadgeClass(status: string): string {
  if (status === "DONE" || status === "SENT" || status === "ACTIVE") {
    return "badge verified";
  }
  if (status === "FAILED") {
    return "badge conflicted";
  }
  return "badge unverified";
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function ContestLaunchAgent({
  initialContests,
  initialOrganizers,
  participantDbCount = 1,
  mockInboxConfigured = false,
}: {
  initialContests: SafeManagedContest[];
  initialOrganizers: SafeOrganizerMember[];
  participantDbCount?: number;
  mockInboxConfigured?: boolean;
}) {
  const [step, setStep] = useState<Step>(1);

  // Step 1 inputs
  const [name, setName] = useState("");
  const [category, setCategory] = useState("AI & Hackathon");
  const [deadline, setDeadline] = useState("23:59 ngày 30/06/2026 (GMT+7)");
  const [teamSize, setTeamSize] = useState("2–4 thành viên / đội");
  const [brief, setBrief] = useState("");
  const [restrictionsNotes, setRestrictionsNotes] = useState("");
  const [discordInviteBaseUrl, setDiscordInviteBaseUrl] = useState("");
  const [organizerEmailsText, setOrganizerEmailsText] = useState("");
  const [participantEmailsText, setParticipantEmailsText] = useState("");
  const [notifyDatabaseParticipants, setNotifyDatabaseParticipants] =
    useState(true);

  // Step 2 AI draft & refinement
  const [draft, setDraft] = useState<CompetitionDraft | null>(null);
  const [draftMeta, setDraftMeta] = useState<{
    model: string;
    usedAi: boolean;
  } | null>(null);
  const [refinementFeedback, setRefinementFeedback] = useState("");

  // Step 3 execution trace result
  const [launchResult, setLaunchResult] =
    useState<OrchestratedLaunchResult | null>(null);

  // Persistent overview state
  const [contests, setContests] =
    useState<SafeManagedContest[]>(initialContests);
  const [organizers, setOrganizers] =
    useState<SafeOrganizerMember[]>(initialOrganizers);

  // UI states
  const [drafting, setDrafting] = useState(false);
  const [refining, setRefining] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const organizerEmails = useMemo(
    () => splitEmailsPreview(organizerEmailsText),
    [organizerEmailsText],
  );
  const organizerGmailsCount = useMemo(
    () =>
      organizerEmails.filter(
        (e) => e.endsWith("@gmail.com") || e.endsWith("@googlemail.com"),
      ).length,
    [organizerEmails],
  );
  const participantEmails = useMemo(
    () => splitEmailsPreview(participantEmailsText),
    [participantEmailsText],
  );

  function fillDemoPreset() {
    setName("Hustly AI Agent Challenge 2026");
    setCategory("AI Agent & Tự động hóa");
    setDeadline("23:59 ngày 25/07/2026 (GMT+7)");
    setTeamSize("2–4 sinh viên / đội");
    setBrief(
      "Cuộc thi xây dựng trợ lý AI đa tác tử giúp tự động hóa vận hành doanh nghiệp và giáo dục đại học. Đội thi nộp sản phẩm web chạy trực tiếp kèm video demo 3 phút và mã nguồn công khai để ban giám khảo đánh giá thực tế.",
    );
    setRestrictionsNotes(
      "Không sử dụng dữ liệu cá nhân thật chưa ẩn danh; mỗi đội chỉ dùng tối đa 01 tài khoản API chính thức; nghiêm cấm nộp sản phẩm đã đạt giải nhất/nhì ở cuộc thi khác.",
    );
    setDiscordInviteBaseUrl("https://discord.gg/hustly-liveops");
    setOrganizerEmailsText(
      "btc.truongban@gmail.com\nbtc.kythuat@gmail.com, btc.truyenthong@gmail.com",
    );
    setParticipantEmailsText("");
    setNotifyDatabaseParticipants(true);
    setError("");
    setNotice(
      "Đã điền sẵn kịch bản mẫu. Khi khởi chạy, Agent sẽ tự gửi mail thông báo thẳng tới tài khoản thí sinh mock trong DB!",
    );
  }

  async function handleGenerateDraft(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (drafting) return;
    setDrafting(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/orchestrator/competitions/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          brief,
          category,
          deadline,
          teamSize,
          restrictionsNotes,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error ?? "Không thể soạn đề án cuộc thi.");
      }
      setDraft(body.draft);
      setDraftMeta({ model: body.model, usedAi: Boolean(body.usedAi) });
      setStep(2);
      setNotice(
        body.usedAi
          ? `AI (${body.model}) đã mở rộng mô tả, thể lệ, giới hạn và kế hoạch Discord. BTC có thể sửa trực tiếp hoặc yêu cầu AI tinh chỉnh thêm.`
          : "Đã tạo bản thảo chuẩn hóa bằng bộ sinh cấu trúc offline. BTC có thể chỉnh sửa trực tiếp và tinh chỉnh trước khi khởi chạy.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Lỗi khi AI soạn đề án cuộc thi.",
      );
    } finally {
      setDrafting(false);
    }
  }

  async function handleRefineWithAi() {
    if (!draft || refining) return;
    if (!refinementFeedback.trim()) {
      setError("Hãy nhập yêu cầu sửa đổi/bổ sung để AI tinh chỉnh.");
      return;
    }
    setRefining(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/orchestrator/competitions/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          brief: brief || draft.polishedDescription,
          category: draft.category,
          deadline: draft.deadline,
          teamSize: draft.teamSize,
          restrictionsNotes,
          currentDraft: draft,
          refinementFeedback: refinementFeedback.trim(),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error ?? "Không thể tinh chỉnh bản thảo.");
      }
      setDraft(body.draft);
      setDraftMeta({ model: body.model, usedAi: Boolean(body.usedAi) });
      setRefinementFeedback("");
      setNotice("AI đã cập nhật bản thảo theo phản hồi mới của BTC!");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Lỗi khi yêu cầu AI chỉnh sửa.",
      );
    } finally {
      setRefining(false);
    }
  }

  async function handleLaunchOrchestrator() {
    if (!draft || launching) return;
    setLaunching(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/orchestrator/competitions/launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          slug: draft.slug,
          category: draft.category,
          tagline: draft.tagline,
          polishedDescription: draft.polishedDescription,
          deadline: draft.deadline,
          teamSize: draft.teamSize,
          ruleClauses: draft.ruleClauses,
          restrictions: draft.restrictions,
          discordChannels: draft.discordChannels,
          participantEmailSubject: draft.participantEmailSubject,
          participantEmailBody: draft.participantEmailBody,
          organizerEmailSubject: draft.organizerEmailSubject,
          organizerEmails,
          participantEmails,
          notifyDatabaseParticipants,
          discordInviteBaseUrl: discordInviteBaseUrl.trim() || undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(
          body.error ?? "Agent điều phối gặp lỗi khi khởi chạy cuộc thi.",
        );
      }
      const result = body as OrchestratedLaunchResult;
      setLaunchResult(result);
      setContests((prev) => [
        result.contest,
        ...prev.filter((c) => c.id !== result.contest.id),
      ]);
      if (result.organizersAdded.length > 0) {
        setOrganizers((prev) => [...result.organizersAdded, ...prev]);
      }
      setStep(3);
      setNotice(
        `Agent đã hoàn tất điều phối khởi chạy "${result.contest.name}" qua 5 bước tự động!`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Lỗi khi kích hoạt Agent điều phối.",
      );
    } finally {
      setLaunching(false);
    }
  }

  function updateRuleClause(index: number, patch: Partial<DraftRuleClause>) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = [...prev.ruleClauses];
      next[index] = { ...next[index], ...patch };
      return { ...prev, ruleClauses: next };
    });
  }

  function addRuleClause() {
    setDraft((prev) => {
      if (!prev) return prev;
      const idx = prev.ruleClauses.length + 1;
      return {
        ...prev,
        ruleClauses: [
          ...prev.ruleClauses,
          {
            code: `RULE-${String(idx).padStart(2, "0")}`,
            text: "Nội dung điều khoản bổ sung của Ban Tổ Chức.",
          },
        ],
      };
    });
  }

  function removeRuleClause(index: number) {
    setDraft((prev) => {
      if (!prev || prev.ruleClauses.length <= 1) return prev;
      return {
        ...prev,
        ruleClauses: prev.ruleClauses.filter((_, i) => i !== index),
      };
    });
  }

  function updateRestriction(index: number, value: string) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = [...prev.restrictions];
      next[index] = value;
      return { ...prev, restrictions: next };
    });
  }

  function addRestriction() {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        restrictions: [
          ...prev.restrictions,
          "Giới hạn mới do Ban Tổ Chức quy định.",
        ],
      };
    });
  }

  function removeRestriction(index: number) {
    setDraft((prev) => {
      if (!prev || prev.restrictions.length <= 1) return prev;
      return {
        ...prev,
        restrictions: prev.restrictions.filter((_, i) => i !== index),
      };
    });
  }

  function updateDiscordChannel(
    index: number,
    patch: Partial<DraftDiscordChannel>,
  ) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = [...prev.discordChannels];
      next[index] = { ...next[index], ...patch };
      return { ...prev, discordChannels: next };
    });
  }

  function addDiscordChannel() {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        discordChannels: [
          ...prev.discordChannels,
          {
            name: `#kenh-moi-${prev.discordChannels.length + 1}`,
            category: "Cộng đồng",
            description: "Kênh trao đổi và hỗ trợ thí sinh trong cuộc thi.",
            inviteUrl:
              discordInviteBaseUrl.trim() || "https://discord.com/channels/@me",
          },
        ],
      };
    });
  }

  function removeDiscordChannel(index: number) {
    setDraft((prev) => {
      if (!prev || prev.discordChannels.length <= 1) return prev;
      return {
        ...prev,
        discordChannels: prev.discordChannels.filter((_, i) => i !== index),
      };
    });
  }

  function resetWizard() {
    setStep(1);
    setDraft(null);
    setDraftMeta(null);
    setLaunchResult(null);
    setRefinementFeedback("");
    setError("");
    setNotice("");
  }

  const allEmailResults = useMemo(() => {
    if (!launchResult) return [];
    return [
      ...launchResult.emailResults.organizers,
      ...launchResult.emailResults.participants,
    ];
  }, [launchResult]);

  return (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      {/* 3-step Navigation Bar */}
      <section>
        <div
          className="inline-actions"
          style={{ justifyContent: "space-between", flexWrap: "wrap" }}
        >
          <div className="inline-actions">
            <button
              type="button"
              className={`button small-button ${step === 1 ? "" : "secondary"}`}
              onClick={() => setStep(1)}
            >
              1. Mô tả sơ bộ &amp; Email
            </button>
            <button
              type="button"
              className={`button small-button ${step === 2 ? "" : "secondary"}`}
              disabled={!draft}
              onClick={() => draft && setStep(2)}
            >
              2. AI tinh chỉnh cùng BTC
            </button>
            <button
              type="button"
              className={`button small-button ${step === 3 ? "" : "secondary"}`}
              disabled={!launchResult}
              onClick={() => launchResult && setStep(3)}
            >
              3. Nhật ký Agent Điều Phối
            </button>
          </div>
          {step === 1 && (
            <button
              type="button"
              className="button secondary small-button"
              onClick={fillDemoPreset}
            >
              Điền nhanh kịch bản demo
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="error" style={{ marginTop: "var(--space-4)" }}>
            {error}
          </p>
        )}
        {notice && (
          <p className="notice" style={{ marginTop: "var(--space-4)" }}>
            {notice}
          </p>
        )}
      </section>

      {/* STEP 1 */}
      {step === 1 && (
        <section>
          <div className="section-title">
            <h2>Bước 1: Mô tả sơ bộ &amp; Danh sách Email</h2>
            <span className="badge">AI Competition Brief</span>
          </div>
          <p className="muted">
            BTC chỉ cần nhập ý tưởng sơ bộ. AI sẽ chuẩn hóa mô tả, tạo bộ thể lệ
            &amp; giới hạn cho AI hỗ trợ thực thi, lên kế hoạch kênh Discord và
            soạn sẵn email thông báo.
          </p>
          <form onSubmit={handleGenerateDraft}>
            <div className="form-grid-2">
              <div>
                <label htmlFor="orch-name">Tên cuộc thi *</label>
                <input
                  id="orch-name"
                  required
                  minLength={2}
                  maxLength={160}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ví dụ: Hustly AI Agent Hackathon 2026"
                />
              </div>
              <div>
                <label htmlFor="orch-category">Thể loại</label>
                <input
                  id="orch-category"
                  maxLength={80}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="AI & Hackathon, An toàn thông tin, Khởi nghiệp..."
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div>
                <label htmlFor="orch-deadline">Hạn nộp bài</label>
                <input
                  id="orch-deadline"
                  maxLength={120}
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  placeholder="23:59 ngày 30/06/2026 (GMT+7)"
                />
              </div>
              <div>
                <label htmlFor="orch-team-size">Quy mô đội thi</label>
                <input
                  id="orch-team-size"
                  maxLength={80}
                  value={teamSize}
                  onChange={(e) => setTeamSize(e.target.value)}
                  placeholder="2–4 thành viên / đội"
                />
              </div>
            </div>

            <label htmlFor="orch-brief">Mô tả sơ qua về cuộc thi *</label>
            <textarea
              id="orch-brief"
              rows={4}
              required
              minLength={10}
              maxLength={4000}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Mô tả chủ đề, mục tiêu, đối tượng thí sinh, sản phẩm đầu ra mong muốn..."
            />

            <div className="form-grid-2">
              <div>
                <label htmlFor="orch-restrictions">
                  Yêu cầu giới hạn &amp; ràng buộc (tùy chọn)
                </label>
                <textarea
                  id="orch-restrictions"
                  rows={3}
                  maxLength={2000}
                  value={restrictionsNotes}
                  onChange={(e) => setRestrictionsNotes(e.target.value)}
                  placeholder="Mỗi giới hạn 1 dòng hoặc cách nhau dấu chấm phẩy. VD: Cấm dùng dữ liệu thật chưa ẩn danh; chỉ nộp repo công khai..."
                />
              </div>
              <div>
                <label htmlFor="orch-discord-base">
                  Link mời server Discord chung (tùy chọn)
                </label>
                <input
                  id="orch-discord-base"
                  type="url"
                  value={discordInviteBaseUrl}
                  onChange={(e) => setDiscordInviteBaseUrl(e.target.value)}
                  placeholder="https://discord.gg/your-server"
                />
                <p className="muted" style={{ fontSize: "0.78rem", marginTop: "6px" }}>
                  Nếu để trống, Agent tự gắn link mặc định hợp lệ của Discord và
                  BTC có thể cập nhật sau ở mục Quản lý Discord.
                </p>
              </div>
            </div>

            <div className="form-grid-2">
              <div>
                <label htmlFor="orch-org-emails">
                  Danh sách Gmail bộ phận tổ chức BTC (mỗi dòng hoặc dấu phẩy 1 mail)
                </label>
                <textarea
                  id="orch-org-emails"
                  rows={3}
                  value={organizerEmailsText}
                  onChange={(e) => setOrganizerEmailsText(e.target.value)}
                  placeholder={"truongban@gmail.com\nkythuat.btc@gmail.com"}
                />
                <p className="muted" style={{ fontSize: "0.78rem", marginTop: "4px" }}>
                  Nhận diện: <strong>{organizerEmails.length}</strong> email hợp lệ (
                  <strong>{organizerGmailsCount}</strong> Gmail) — Agent sẽ tự thêm
                  vào Ban tổ chức &amp; gửi email onboarding.
                </p>
              </div>
              <div>
                <label htmlFor="orch-part-emails">
                  Email thí sinh bổ sung (tùy chọn — để trống sẽ tự gửi cho thí sinh mock trong DB)
                </label>
                <textarea
                  id="orch-part-emails"
                  rows={3}
                  value={participantEmailsText}
                  onChange={(e) => setParticipantEmailsText(e.target.value)}
                  placeholder="Để trống khi demo để Agent tự gửi tới tài khoản thí sinh mock trong DB, hoặc nhập thêm email..."
                />
                <label
                  className="checkbox"
                  style={{ marginTop: "8px", fontSize: "0.82rem" }}
                >
                  <input
                    type="checkbox"
                    checked={notifyDatabaseParticipants}
                    onChange={(e) =>
                      setNotifyDatabaseParticipants(e.target.checked)
                    }
                  />
                  Tự động gửi mail cho {participantDbCount} tài khoản thí sinh
                  trong DB (gửi thẳng vào hộp thư mock demo{" "}
                  {mockInboxConfigured ? "đã cấu hình" : "EMAIL_NOTIFY_TO"})
                </label>
                <p className="muted" style={{ fontSize: "0.78rem", marginTop: "4px" }}>
                  Email nhập tay thêm: <strong>{participantEmails.length}</strong>{" "}
                  · Tự động DB mock:{" "}
                  <strong>{notifyDatabaseParticipants ? "Bật" : "Tắt"}</strong>
                </p>
              </div>
            </div>

            <div className="actions" style={{ marginTop: "var(--space-5)" }}>
              <button type="submit" disabled={drafting}>
                {drafting
                  ? "AI đang mở rộng đề án, thể lệ & kênh Discord…"
                  : "AI soạn đề án, thể lệ & kênh Discord →"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* STEP 2 */}
      {step === 2 && draft && (
        <section style={{ display: "grid", gap: "var(--space-5)" }}>
          <div className="section-title">
            <h2>Bước 2: AI tinh chỉnh cùng BTC</h2>
            <div className="badges">
              <span
                className={`badge ${draftMeta?.usedAi ? "verified" : "unverified"}`}
              >
                {draftMeta?.usedAi
                  ? `Gemini AI · ${draftMeta.model}`
                  : "Structured Fallback"}
              </span>
              <span className="badge">
                {draft.ruleClauses.length} thể lệ + {draft.restrictions.length}{" "}
                giới hạn
              </span>
              <span className="badge">{draft.discordChannels.length} kênh Discord</span>
            </div>
          </div>

          {/* Core Contest Metadata */}
          <div className="ai-draft-preview">
            <strong>Thông tin đề án đã chuẩn hóa</strong>
            <div className="form-grid-2">
              <div>
                <label htmlFor="draft-name">Tên cuộc thi</label>
                <input
                  id="draft-name"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="draft-slug">Slug định danh</label>
                <input
                  id="draft-slug"
                  value={draft.slug}
                  onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                />
              </div>
            </div>
            <div className="form-grid-2">
              <div>
                <label htmlFor="draft-category">Thể loại</label>
                <input
                  id="draft-category"
                  value={draft.category}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value })
                  }
                />
              </div>
              <div>
                <label htmlFor="draft-deadline">Hạn nộp</label>
                <input
                  id="draft-deadline"
                  value={draft.deadline}
                  onChange={(e) =>
                    setDraft({ ...draft, deadline: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="form-grid-2">
              <div>
                <label htmlFor="draft-team">Quy mô đội</label>
                <input
                  id="draft-team"
                  value={draft.teamSize}
                  onChange={(e) =>
                    setDraft({ ...draft, teamSize: e.target.value })
                  }
                />
              </div>
              <div>
                <label htmlFor="draft-tagline">Tagline nổi bật</label>
                <input
                  id="draft-tagline"
                  value={draft.tagline}
                  onChange={(e) =>
                    setDraft({ ...draft, tagline: e.target.value })
                  }
                />
              </div>
            </div>
            <label htmlFor="draft-desc">Mô tả cuộc thi đã chuẩn hóa</label>
            <textarea
              id="draft-desc"
              rows={6}
              value={draft.polishedDescription}
              onChange={(e) =>
                setDraft({ ...draft, polishedDescription: e.target.value })
              }
            />
          </div>

          {/* Rule Clauses */}
          <div className="ai-draft-preview">
            <div className="section-title" style={{ marginBottom: "var(--space-2)" }}>
              <strong>Điều khoản thể lệ (sẽ nạp trực tiếp vào rule_clauses)</strong>
              <button
                type="button"
                className="button secondary small-button"
                onClick={addRuleClause}
              >
                + Thêm điều khoản
              </button>
            </div>
            {draft.ruleClauses.map((clause, idx) => (
              <div
                key={`clause-${idx}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(120px, 180px) minmax(0, 1fr) auto",
                  gap: "var(--space-2)",
                  alignItems: "start",
                }}
              >
                <input
                  aria-label={`Mã điều khoản ${idx + 1}`}
                  value={clause.code}
                  onChange={(e) =>
                    updateRuleClause(idx, { code: e.target.value })
                  }
                />
                <textarea
                  aria-label={`Nội dung điều khoản ${idx + 1}`}
                  rows={2}
                  value={clause.text}
                  onChange={(e) =>
                    updateRuleClause(idx, { text: e.target.value })
                  }
                />
                <button
                  type="button"
                  className="button secondary small-button"
                  disabled={draft.ruleClauses.length <= 1}
                  onClick={() => removeRuleClause(idx)}
                  style={{ marginTop: "var(--space-2)" }}
                >
                  Xóa
                </button>
              </div>
            ))}
          </div>

          {/* Restrictions */}
          <div className="ai-draft-preview">
            <div className="section-title" style={{ marginBottom: "var(--space-2)" }}>
              <strong>
                Giới hạn bắt buộc (nạp mã RESTRICT-... để AI hỗ trợ thực thi)
              </strong>
              <button
                type="button"
                className="button secondary small-button"
                onClick={addRestriction}
              >
                + Thêm giới hạn
              </button>
            </div>
            {draft.restrictions.map((item, idx) => (
              <div
                key={`restrict-${idx}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) auto",
                  gap: "var(--space-2)",
                  alignItems: "center",
                }}
              >
                <input
                  aria-label={`Giới hạn ${idx + 1}`}
                  value={item}
                  onChange={(e) => updateRestriction(idx, e.target.value)}
                />
                <button
                  type="button"
                  className="button secondary small-button"
                  disabled={draft.restrictions.length <= 1}
                  onClick={() => removeRestriction(idx)}
                >
                  Xóa
                </button>
              </div>
            ))}
          </div>

          {/* Discord Channels Plan */}
          <div className="ai-draft-preview">
            <div className="section-title" style={{ marginBottom: "var(--space-2)" }}>
              <strong>Kế hoạch kênh Discord tự động khởi tạo</strong>
              <button
                type="button"
                className="button secondary small-button"
                onClick={addDiscordChannel}
              >
                + Thêm kênh Discord
              </button>
            </div>
            <div className="discord-channel-grid">
              {draft.discordChannels.map((ch, idx) => (
                <div key={`dc-${idx}`} className="discord-channel-card">
                  <div className="discord-channel-head">
                    <span className="badge">Kênh #{idx + 1}</span>
                    <button
                      type="button"
                      className="button secondary small-button"
                      disabled={draft.discordChannels.length <= 1}
                      onClick={() => removeDiscordChannel(idx)}
                    >
                      Xóa
                    </button>
                  </div>
                  <input
                    aria-label={`Tên kênh Discord ${idx + 1}`}
                    value={ch.name}
                    onChange={(e) =>
                      updateDiscordChannel(idx, { name: e.target.value })
                    }
                    placeholder="#thong-bao"
                  />
                  <input
                    aria-label={`Phân loại kênh ${idx + 1}`}
                    value={ch.category}
                    onChange={(e) =>
                      updateDiscordChannel(idx, { category: e.target.value })
                    }
                    placeholder="Thông báo BTC"
                  />
                  <textarea
                    aria-label={`Mô tả kênh ${idx + 1}`}
                    rows={2}
                    value={ch.description}
                    onChange={(e) =>
                      updateDiscordChannel(idx, { description: e.target.value })
                    }
                  />
                  <input
                    aria-label={`Link mời kênh ${idx + 1}`}
                    value={ch.inviteUrl}
                    onChange={(e) =>
                      updateDiscordChannel(idx, { inviteUrl: e.target.value })
                    }
                    placeholder="https://discord.gg/..."
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Emails Preview & Recipient Lists */}
          <div className="ai-draft-preview">
            <strong>Mẫu email &amp; danh sách người nhận</strong>
            <div className="form-grid-2">
              <div>
                <label htmlFor="draft-org-subj">
                  Tiêu đề email mời thành viên BTC
                </label>
                <input
                  id="draft-org-subj"
                  value={draft.organizerEmailSubject}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      organizerEmailSubject: e.target.value,
                    })
                  }
                />
                <label htmlFor="draft-org-list">
                  Danh sách Gmail BTC ({organizerEmails.length} email ·{" "}
                  {organizerGmailsCount} Gmail)
                </label>
                <textarea
                  id="draft-org-list"
                  rows={3}
                  value={organizerEmailsText}
                  onChange={(e) => setOrganizerEmailsText(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="draft-part-subj">
                  Tiêu đề email thông báo thí sinh
                </label>
                <input
                  id="draft-part-subj"
                  value={draft.participantEmailSubject}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      participantEmailSubject: e.target.value,
                    })
                  }
                />
                <label htmlFor="draft-part-list">
                  Danh sách Email thí sinh ({participantEmails.length} email)
                </label>
                <textarea
                  id="draft-part-list"
                  rows={3}
                  value={participantEmailsText}
                  onChange={(e) => setParticipantEmailsText(e.target.value)}
                />
              </div>
            </div>
            <label htmlFor="draft-part-body">
              Nội dung email gửi tới thí sinh
            </label>
            <textarea
              id="draft-part-body"
              rows={6}
              value={draft.participantEmailBody}
              onChange={(e) =>
                setDraft({ ...draft, participantEmailBody: e.target.value })
              }
            />
          </div>

          {/* Interactive AI Feedback Loop */}
          <div className="cache-pattern-box">
            <label htmlFor="ai-refinement-feedback" style={{ marginTop: 0 }}>
              Yêu cầu AI sửa đổi/bổ sung thêm
            </label>
            <textarea
              id="ai-refinement-feedback"
              rows={3}
              value={refinementFeedback}
              onChange={(e) => setRefinementFeedback(e.target.value)}
              placeholder="Ví dụ: Bổ sung giải thưởng phụ 10 triệu cho đội có kiến trúc bảo mật tốt nhất, và thêm kênh Discord cho vòng chung kết..."
            />
            <div className="inline-actions" style={{ marginTop: "var(--space-3)" }}>
              <button
                type="button"
                className="button secondary"
                disabled={refining || launching}
                onClick={handleRefineWithAi}
              >
                {refining ? "AI đang chỉnh sửa lại…" : "AI chỉnh sửa lại"}
              </button>
            </div>
          </div>

          {/* Launch Action */}
          <div
            className="inline-actions"
            style={{ justifyContent: "space-between", marginTop: "var(--space-2)" }}
          >
            <button
              type="button"
              className="button secondary"
              onClick={() => setStep(1)}
              disabled={launching}
            >
              ← Quay lại Bước 1
            </button>
            <button
              type="button"
              disabled={launching || refining}
              onClick={handleLaunchOrchestrator}
            >
              {launching
                ? "Agent đang điều phối 5 bước khởi chạy…"
                : "Kích hoạt Agent điều phối & Khởi chạy tất cả →"}
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: EXECUTION TRACE */}
      {step === 3 && launchResult && (
        <section style={{ display: "grid", gap: "var(--space-5)" }}>
          <div className="section-title">
            <h2>Bước 3: Nhật ký Agent Điều Phối (Execution Trace)</h2>
            <div className="inline-actions">
              <span className="badge verified">
                {launchResult.contest.slug}
              </span>
              <button
                type="button"
                className="button secondary small-button"
                onClick={resetWizard}
              >
                + Tạo cuộc thi mới
              </button>
            </div>
          </div>

          <div
            className="stats-strip monitor-stats"
            style={{ margin: 0 }}
          >
            <div className="stat-card">
              <span className="stat-label">Thể lệ &amp; giới hạn đã nạp AI</span>
              <strong className="stat-value">
                {launchResult.rulesCreated.length}
              </strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Kênh Discord đã tạo</span>
              <strong className="stat-value">
                {launchResult.discordChannelsCreated.length}
              </strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Thành viên BTC đã thêm</span>
              <strong className="stat-value">
                {launchResult.organizersAdded.length}
              </strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Email đã gửi (SENT)</span>
              <strong className="stat-value">
                {allEmailResults.filter((r) => r.status === "SENT").length}
                <small> / {allEmailResults.length}</small>
              </strong>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Bước</th>
                  <th>Tác vụ điều phối</th>
                  <th>Trạng thái</th>
                  <th>Thời gian</th>
                  <th>Chi tiết thực thi</th>
                </tr>
              </thead>
              <tbody>
                {launchResult.trace.map((item, idx) => (
                  <tr key={item.step}>
                    <td>
                      <strong>#{idx + 1}</strong>
                    </td>
                    <td>
                      <strong>{item.title}</strong>
                      <div className="muted" style={{ fontSize: "0.75rem" }}>
                        {item.step}
                      </div>
                    </td>
                    <td>
                      <span className={statusBadgeClass(item.status)}>
                        {item.status}
                      </span>
                    </td>
                    <td>{item.durationMs} ms</td>
                    <td>{item.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {allEmailResults.length > 0 && (
            <div>
              <div className="section-title" style={{ marginBottom: "var(--space-3)" }}>
                <h3>Trạng thái gửi email thực tế từng người nhận (Resend)</h3>
                <span className="badge">{allEmailResults.length} người nhận</span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Nhóm nhận</th>
                      <th>Trạng thái</th>
                      <th>Ghi chú / Mã lỗi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allEmailResults.map((item, idx) => (
                      <tr key={`${item.audience}-${item.to}-${idx}`}>
                        <td>
                          <strong>{item.to}</strong>
                        </td>
                        <td>
                          {item.audience === "ORGANIZER"
                            ? "Ban tổ chức (Onboarding)"
                            : "Thí sinh (Thông báo khởi chạy)"}
                        </td>
                        <td>
                          <span className={statusBadgeClass(item.status)}>
                            {item.status}
                          </span>
                        </td>
                        <td className="muted">
                          {item.error ?? "Đã chuyển thành công qua Resend API"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* PERSISTENT TABLES: CREATED CONTESTS & ORGANIZER MEMBERS */}
      <section>
        <div className="section-title">
          <h2>Cuộc thi đã điều phối khởi chạy</h2>
          <span className="badge verified">{contests.length} cuộc thi</span>
        </div>
        {contests.length === 0 ? (
          <div className="empty">
            Chưa có cuộc thi nào được tạo qua Agent điều phối. Hãy bắt đầu ở
            Bước 1 phía trên!
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cuộc thi</th>
                  <th>Thể loại</th>
                  <th>Hạn nộp &amp; Quy mô</th>
                  <th>Giới hạn AI</th>
                  <th>Trạng thái</th>
                  <th>Ngày tạo</th>
                </tr>
              </thead>
              <tbody>
                {contests.map((contest) => (
                  <tr key={contest.id}>
                    <td>
                      <strong>{contest.name}</strong>
                      <div className="muted" style={{ fontSize: "0.78rem" }}>
                        /{contest.slug}
                      </div>
                    </td>
                    <td>{contest.category}</td>
                    <td>
                      <div>{contest.deadline}</div>
                      <div className="muted" style={{ fontSize: "0.78rem" }}>
                        {contest.teamSize}
                      </div>
                    </td>
                    <td>{contest.restrictions.length} giới hạn</td>
                    <td>
                      <span className="badge verified">{contest.status}</span>
                    </td>
                    <td className="muted">{formatDate(contest.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <div className="section-title">
          <h2>Danh sách thành viên Ban Tổ Chức (Gmail)</h2>
          <span className="badge">{organizers.length} thành viên</span>
        </div>
        {organizers.length === 0 ? (
          <div className="empty">
            Chưa có thành viên BTC nào được tự động thêm. Nhập danh sách Gmail ở
            Bước 1 để Agent tự động phân bổ vào Ban tổ chức.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Email thành viên</th>
                  <th>Bộ phận</th>
                  <th>Vai trò</th>
                  <th>Cuộc thi phụ trách</th>
                  <th>Trạng thái</th>
                  <th>Ngày thêm</th>
                </tr>
              </thead>
              <tbody>
                {organizers.map((org) => (
                  <tr key={org.id}>
                    <td>
                      <strong>{org.email}</strong>
                    </td>
                    <td>{org.department}</td>
                    <td>{org.roleLabel}</td>
                    <td className="muted">{org.contestSlug ?? "Chung"}</td>
                    <td>
                      <span className={statusBadgeClass(org.status)}>
                        {org.status}
                      </span>
                    </td>
                    <td className="muted">{formatDate(org.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
