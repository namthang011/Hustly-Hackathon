import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  uniqueIndex,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";
export const role = pgEnum("role", ["PARTICIPANT", "OPERATOR", "APPROVER"]);
export const evidence = pgEnum("evidence_status", [
  "VERIFIED",
  "UNVERIFIED",
  "CONFLICTED",
]);
export const status = pgEnum("case_status", [
  "NEW",
  "ANSWERED",
  "PENDING_VERIFICATION",
  "PENDING_APPROVAL",
  "APPROVED",
  "PUBLISHED",
]);
const id = () => uuid("id").primaryKey().defaultRandom();
const created = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
export const users = pgTable("users", {
  id: id(),
  name: text().notNull(),
  role: role().notNull(),
});
export const testAccounts = pgTable(
  "test_accounts",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id),
    username: text().notNull(),
    passwordHash: text("password_hash").notNull(),
    createdAt: created(),
  },
  (t) => [uniqueIndex("test_accounts_username_unique").on(t.username)],
);
export const ruleClauses = pgTable("rule_clauses", {
  id: uuid().primaryKey(),
  code: text().notNull(),
  text: text().notNull(),
  version: text().notNull(),
  effectiveFrom: timestamp("effective_from", { withTimezone: true }).notNull(),
  effectiveTo: timestamp("effective_to", { withTimezone: true }),
});
export const cases = pgTable("cases", {
  id: id(),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => users.id),
  question: text().notNull(),
  category: text().notNull(),
  status: status().notNull().default("NEW"),
  evidenceStatus: evidence("evidence_status").notNull().default("UNVERIFIED"),
  createdAt: created(),
});
export const claims = pgTable("claims", {
  id: id(),
  caseId: uuid("case_id")
    .notNull()
    .references(() => cases.id),
  text: text().notNull(),
  evidenceStatus: evidence("evidence_status").notNull().default("UNVERIFIED"),
});
export const citations = pgTable("citations", {
  id: id(),
  caseId: uuid("case_id")
    .notNull()
    .references(() => cases.id),
  clauseId: uuid("clause_id")
    .notNull()
    .references(() => ruleClauses.id),
  quote: text().notNull(),
});
export const aiDrafts = pgTable("ai_drafts", {
  id: id(),
  caseId: uuid("case_id")
    .notNull()
    .references(() => cases.id),
  content: text().notNull(),
  model: text().notNull(),
  promptVersion: text("prompt_version").notNull(),
  error: text(),
  createdAt: created(),
});
export const verifications = pgTable("verifications", {
  id: id(),
  caseId: uuid("case_id")
    .notNull()
    .references(() => cases.id),
  claimId: uuid("claim_id")
    .notNull()
    .references(() => claims.id),
  operatorId: uuid("operator_id")
    .notNull()
    .references(() => users.id),
  source: text().notNull(),
  finding: text().notNull(),
  conclusion: evidence().notNull(),
  createdAt: created(),
});
export const proposals = pgTable("proposals", {
  id: id(),
  caseId: uuid("case_id")
    .notNull()
    .references(() => cases.id),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => users.id),
  outcome: text({ enum: ["GRANT", "DENY"] }).notNull(),
  content: text().notNull(),
  rationale: text().notNull(),
  clauseSnapshot: jsonb("clause_snapshot").notNull(),
  createdAt: created(),
});
export const approvals = pgTable(
  "approvals",
  {
    id: id(),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id),
    approverId: uuid("approver_id")
      .notNull()
      .references(() => users.id),
    decision: text({ enum: ["APPROVE", "REJECT"] }).notNull(),
    reason: text().notNull(),
    createdAt: created(),
  },
  (t) => [uniqueIndex("approval_proposal_unique").on(t.proposalId)],
);
export const publishedRevisions = pgTable(
  "published_revisions",
  {
    id: id(),
    caseId: uuid("case_id")
      .notNull()
      .references(() => cases.id),
    approvalId: uuid("approval_id")
      .notNull()
      .references(() => approvals.id),
    revisionNo: integer("revision_no").notNull(),
    content: text().notNull(),
    clauseSnapshot: jsonb("clause_snapshot").notNull(),
    supersedesId: uuid("supersedes_id"),
    publishedAt: timestamp("published_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("revision_case_number_unique").on(t.caseId, t.revisionNo),
    uniqueIndex("revision_approval_unique").on(t.approvalId),
  ],
);
export const deliveries = pgTable(
  "deliveries",
  {
    id: id(),
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => publishedRevisions.id),
    channel: text().notNull().default("DISCORD"),
    status: text({ enum: ["PENDING", "SENT", "FAILED"] })
      .notNull()
      .default("PENDING"),
    error: text(),
    attempts: integer().notNull().default(0),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("delivery_revision_channel_unique").on(t.revisionId, t.channel),
  ],
);
