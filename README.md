# Hustly LiveOps

**AI Decision & Control Harness** hỗ trợ Ban Tổ Chức (BTC) tra cứu thể lệ, xác minh bằng chứng và phát hành quyết định ngoại lệ cho cuộc thi theo chuỗi:

```text
Thí sinh gửi câu hỏi → AI tra cứu & trích dẫn nguồn → BTC Operator xác minh & đề xuất
→ BTC Approver duyệt & phát hành → Trang công bố chính thức + link Discord
```

> **Lưu ý phạm vi:** Đây là bản **prototype độc lập**, **chưa tích hợp vào production hustlyspace**. Trang công bố và dữ liệu demo đều mang nhãn mô phỏng/giả lập.

- **Bản demo công khai:** [hustly-liveops-demo.vercel.app](https://hustly-liveops-demo.vercel.app)
- **Quyết định công bố mẫu (không cần đăng nhập):** [Xem Revision mẫu](https://hustly-liveops-demo.vercel.app/official/170b61ea-ef8f-4222-976d-ad7da8d0107e)

---

## Mục lục

- [Nguyên tắc hoạt động](#nguyên-tắc-hoạt-động)
- [Sơ đồ UML & Luồng hoạt động](#sơ-đồ-uml--luồng-hoạt-động)
- [Tài khoản demo & Dùng thử nhanh](#tài-khoản-demo--dùng-thử-nhanh)
- [Chạy local bằng Docker hoặc Node](#chạy-local-bằng-docker-hoặc-node)
- [Kiểm thử & CI/CD](#kiểm-thử--cicd)
- [Cấu trúc thư mục & Công nghệ](#cấu-trúc-thư-mục--công-nghệ)
- [Tình trạng kiểm chứng](#tình-trạng-kiểm-chứng)
- [Giới hạn hiện tại & Tài liệu chi tiết](#giới-hạn-hiện-tại--tài-liệu-chi-tiết)

---

## Nguyên tắc hoạt động

### 1. Phân quyền (Authority Matrix)

Mọi quyền đều được kiểm tra ở server, không chỉ ẩn nút trên giao diện.

| Vai trò | Quyền chính | Giới hạn bắt buộc |
|---|---|---|
| **AI Copilot** | Tra cứu điều khoản đang hiệu lực, chọn đoạn trích nguồn, phân loại câu hỏi | **Không** tự xác minh lời khai, **không** phê duyệt, **không** phát hành, **không** đổi quyền |
| **Thí sinh** (`participant`) | Gửi câu hỏi/ngoại lệ, xem trạng thái các ca của chính mình | Không xem Decision Queue hay hồ sơ nội bộ của BTC |
| **BTC Operator** (`operator`) | Nạp thể lệ, tìm/lọc ca, xác minh từng lời khai, soạn đề xuất (`GRANT`/`DENY`), mở đính chính | Không tự duyệt hoặc tự phát hành quyết định |
| **BTC Approver** (`approver`) | Duyệt hoặc từ chối đề xuất (bắt buộc nêu lý do), chủ động phát hành và gửi lại Discord | Không được tự duyệt đề xuất do chính mình tạo |

### 2. Trạng thái bằng chứng (Evidence Matrix)

| Trạng thái | Ý nghĩa & Hành động hệ thống |
|---|---|
| `VERIFIED` | FAQ có điều khoản hiệu lực, trích dẫn khớp nguyên văn từ DB, không có lời khai chưa xác minh → AI có thể trả lời (`ANSWERED`) |
| `UNVERIFIED` | Lời khai của thí sinh (ví dụ lỗi hệ thống), thiếu căn cứ, hoặc AI lỗi → Đưa vào Decision Queue chờ Operator xác minh; **chặn `GRANT`** nếu còn bằng chứng `UNVERIFIED` |
| `CONFLICTED` | Mâu thuẫn điều khoản hoặc bằng chứng → Chặn AI tự kết luận, chuyển BTC xử lý; đề xuất bắt buộc ghi rõ cách xử lý mâu thuẫn |

### 3. Tính bất biến và nguồn chuẩn

- **Trang quyết định công khai** (`/official/[caseId]`) là nguồn chuẩn; **Discord chỉ gửi link dẫn về** kèm tóm tắt ngắn.
- **Revision bất biến:** `published_revisions` có trigger DB chặn `UPDATE`/`DELETE`. Khi cần đính chính, hệ thống mở lại quy trình xác minh → đề xuất → duyệt → phát hành để tạo revision mới; bản cũ vẫn giữ nguyên lịch sử (`?revision=1`).

---

## Sơ đồ UML & Luồng hoạt động

### 1. Sơ đồ khối luồng logic (Logic Block Diagram)

Thể hiện đầy đủ các điểm rẽ nhánh, cổng kiểm định AI Harness và chặn vượt quyền trên server:

```mermaid
flowchart TD
    A["Thí sinh gửi câu hỏi + xác nhận công khai/giả lập"] --> B["Server lưu Case (PENDING_VERIFICATION) + Claim (UNVERIFIED) vào DB"]
    B --> C["Lấy RuleClause đang hiệu lực & gọi Gemini AI"]
    C --> D{"AI khả dụng và trả JSON hợp lệ?"}

    D -- "Không (lỗi/timeout/quota)" --> Q["Đưa vào Decision Queue (UNVERIFIED, AI_UNAVAILABLE)"]
    D -- "Có" --> E["Server đối chiếu sourceId -> quote nguyên văn DB + kiểm hiệu lực"]
    E --> F{"FAQ + VERIFIED + 0 claims + đủ trích dẫn hợp lệ?"}

    F -- "Có" --> ANS["Trạng thái: ANSWERED (Trả lời hỗ trợ kèm trích dẫn điều khoản)"]
    F -- "Không (UNVERIFIED / CONFLICTED)" --> Q

    Q --> V["BTC Operator đối chiếu bằng chứng & lưu Verification cho từng Claim"]
    V --> P["BTC Operator soạn Proposal (GRANT hoặc DENY) + chọn điều khoản"]
    P --> PB{"Kiểm proposalBlocker"}

    PB -- "Chưa xác minh đủ claim / GRANT khi còn UNVERIFIED / CONFLICTED thiếu xử lý" --> BLK["Chặn HTTP 409 — Trả về Operator bổ sung"]
    BLK --> V
    PB -- "Hợp lệ" --> PA["Lưu Proposal + clauseSnapshot -> Trạng thái: PENDING_APPROVAL"]

    PA --> AP["BTC Approver xem hồ sơ & nhập quyết định + lý do bắt buộc"]
    AP --> AC{"Approver khác Proposer và có lý do?"}
    AC -- "Không" --> E403["Chặn HTTP 403 / 400"]
    AC -- "Có" --> DEC{"Quyết định của Approver"}

    DEC -- "REJECT (Từ chối)" --> Q
    DEC -- "APPROVE (Duyệt)" --> APP["Trạng thái: APPROVED (Chưa công bố)"]

    APP --> PUB["Approver tích xác nhận & bấm Phát hành"]
    PUB --> REV["DB tạo PublishedRevision bất biến (Trigger chặn UPDATE/DELETE) + Delivery PENDING -> PUBLISHED"]
    REV --> DSC["Gửi link /official/:caseId sang Discord Webhook"]
    DSC --> DR{"Gửi thành công?"}
    DR -- "Có" --> SENT["Delivery: SENT"]
    DR -- "Lỗi mạng/429" --> FAIL["Delivery: FAILED (Approver retry tối đa 3 lần; bản công bố vẫn hiệu lực)"]

    REV --> COR{"BTC cần đính chính?"}
    COR -- "Có (Operator mở đính chính)" --> Q
    COR -- "Không" --> END["Trang /official/:caseId công khai (lưu đủ lịch sử ?revision=1..N)"]
```

### 2. Sơ đồ lớp đối tượng miền (UML Class Diagram)

Ánh xạ trực tiếp từ schema cơ sở dữ liệu ([src/server/db/schema.ts](src/server/db/schema.ts)) và logic miền ([src/domain/](src/domain)):

```mermaid
classDiagram
    class User {
        +UUID id
        +String name
        +Role role
        +canReadCase(ownerId) Boolean
        +canAct(action, proposerId) Boolean
    }

    class TestAccount {
        +UUID userId
        +String username
        +String passwordHash
        +DateTime createdAt
    }

    class RuleClause {
        +UUID id
        +String code
        +String text
        +String version
        +DateTime effectiveFrom
        +DateTime effectiveTo
    }

    class Case {
        +UUID id
        +UUID createdBy
        +String question
        +String category
        +CaseStatus status
        +EvidenceStatus evidenceStatus
        +DateTime createdAt
    }

    class Claim {
        +UUID id
        +UUID caseId
        +String text
        +EvidenceStatus evidenceStatus
    }

    class Citation {
        +UUID id
        +UUID caseId
        +UUID clauseId
        +String quote
    }

    class AiDraft {
        +UUID id
        +UUID caseId
        +String content
        +String model
        +String promptVersion
        +String error
    }

    class Verification {
        +UUID id
        +UUID caseId
        +UUID claimId
        +UUID operatorId
        +String source
        +String finding
        +EvidenceStatus conclusion
    }

    class Proposal {
        +UUID id
        +UUID caseId
        +UUID createdBy
        +String outcome
        +String content
        +String rationale
        +JSONB clauseSnapshot
    }

    class Approval {
        +UUID id
        +UUID proposalId
        +UUID approverId
        +String decision
        +String reason
    }

    class PublishedRevision {
        <<Immutable Trigger>>
        +UUID id
        +UUID caseId
        +UUID approvalId
        +Int revisionNo
        +String content
        +JSONB clauseSnapshot
        +UUID supersedesId
        +DateTime publishedAt
    }

    class Delivery {
        +UUID id
        +UUID revisionId
        +String channel
        +String status
        +String error
        +Int attempts
        +DateTime sentAt
    }

    User "1" --> "0..1" TestAccount : đăng ký tự tạo
    User "1" --> "0..*" Case : tạo câu hỏi
    User "1" --> "0..*" Verification : xác minh
    User "1" --> "0..*" Proposal : soạn đề xuất
    User "1" --> "0..*" Approval : phê duyệt
    Case "1" *-- "0..*" Claim : chứa lời khai
    Case "1" *-- "0..*" Citation : trích dẫn
    Case "1" *-- "0..*" AiDraft : lưu nháp AI
    Case "1" *-- "0..*" Proposal : lịch sử đề xuất
    Case "1" *-- "0..*" PublishedRevision : lịch sử công bố
    RuleClause "1" <-- "0..*" Citation : tham chiếu nguyên văn
    Claim "1" <-- "0..*" Verification : đối chiếu bằng chứng
    Proposal "1" --> "0..1" Approval : quyết định duy nhất
    Approval "1" --> "0..1" PublishedRevision : phát hành 1 lần
    PublishedRevision "0..1" --> "0..1" PublishedRevision : supersedes
    PublishedRevision "1" *-- "0..1" Delivery : gửi Discord
```

### 3. Sơ đồ tuần tự xử lý & kiểm soát AI (UML Sequence Diagram)

Thể hiện đầy đủ luồng từ lúc thí sinh đặt câu hỏi, lớp Harness kiểm định AI, xác minh – phê duyệt 2 cấp cho tới phát hành và gửi link Discord:

```mermaid
sequenceDiagram
    actor Participant as Thí sinh
    participant Server as API & Harness
    participant AI as Gemini AI
    participant DB as PostgreSQL
    actor Operator as BTC Operator
    actor Approver as BTC Approver
    participant Discord as Discord Webhook

    Participant->>Server: POST /api/cases (câu hỏi + xác nhận dữ liệu công khai)
    Server->>DB: Lưu Case (PENDING_VERIFICATION) + Claim (UNVERIFIED)
    Server->>DB: Lấy RuleClause đang hiệu lực
    Server->>AI: Gửi câu hỏi + danh sách sourceExcerpts
    AI-->>Server: Trả về category, evidence, claims, sourceIds, draft
    Server->>Server: Đối chiếu sourceId -> quote nguyên văn & kiểm điều kiện canAnswerFaq

    alt FAQ VERIFIED, đủ trích dẫn hợp lệ và không có claims
        Server->>DB: Cập nhật Case = ANSWERED + lưu Citation & AiDraft
        Server-->>Participant: Hiển thị câu trả lời hỗ trợ kèm trích dẫn điều khoản
    else UNVERIFIED, CONFLICTED hoặc AI lỗi
        Server->>DB: Giữ Case = PENDING_VERIFICATION (đưa vào Decision Queue)
        Server-->>Participant: Thông báo ca đang chờ BTC xử lý

        loop Cho từng lời khai (Claim)
            Operator->>Server: POST /api/cases/:id/verify (nguồn, kết quả, kết luận)
            Server->>DB: Lưu Verification & cập nhật EvidenceStatus
        end

        Operator->>Server: POST /api/cases/:id/proposals (GRANT hoặc DENY + điều khoản)
        Server->>Server: Kiểm proposalBlocker (chặn GRANT nếu còn UNVERIFIED)
        Server->>DB: Lưu Proposal + clauseSnapshot, đổi Case = PENDING_APPROVAL

        Approver->>Server: POST /api/proposals/:id/decision (APPROVE/REJECT + lý do)
        Server->>Server: Kiểm approverId khác proposerId & bắt buộc có lý do
        alt REJECT (Từ chối đề xuất)
            Server->>DB: Lưu Approval(REJECT), trả Case về PENDING_VERIFICATION
        else APPROVE (Phê duyệt)
            Server->>DB: Lưu Approval(APPROVE), đổi Case = APPROVED
            Approver->>Server: POST /api/proposals/:id/publish (xác nhận công khai)
            Server->>DB: Tạo PublishedRevision bất biến + Delivery(PENDING), Case = PUBLISHED
            Server->>Discord: POST webhook (chỉ gửi tóm tắt + link /official/:caseId)
            Discord-->>Server: 2xx (SENT) hoặc lỗi (FAILED, Approver retry tối đa 3 lần)
        end
    end
```

### 4. Sơ đồ máy trạng thái của một Ca (UML State Machine Diagram)

```mermaid
stateDiagram-v2
    [*] --> PENDING_VERIFICATION : Thí sinh gửi câu hỏi (lưu trước khi gọi AI)

    PENDING_VERIFICATION --> ANSWERED : AI đạt VERIFIED + quote hợp lệ + 0 claims
    PENDING_VERIFICATION --> PENDING_APPROVAL : Operator xác minh đủ claims & gửi Proposal

    PENDING_APPROVAL --> PENDING_VERIFICATION : Approver từ chối đề xuất kèm lý do
    PENDING_APPROVAL --> APPROVED : Approver phê duyệt đề xuất kèm lý do

    APPROVED --> PUBLISHED : Approver chủ động xác nhận phát hành (tạo Revision N)

    PUBLISHED --> PENDING_VERIFICATION : Operator mở đính chính (Revision cũ vẫn công khai)
    ANSWERED --> [*]
```

---

## Tài khoản demo & Dùng thử nhanh

### Cách 1: Tự tạo tài khoản test mới (không cần xin mật khẩu)

Nếu bạn chưa có mật khẩu của 3 tài khoản mặc định, mở trang **`/register`** (hoặc bấm **"Tạo tài khoản test mới"** ngay trên màn hình đăng nhập):

- Chọn vai trò thử nghiệm: **Thí sinh** (`PARTICIPANT`), **BTC Operator** (`OPERATOR`), hoặc **BTC Approver** (`APPROVER`).
- Tự đặt tên hiển thị, tên đăng nhập (3–32 ký tự, khác 3 tên mặc định) và mật khẩu (≥ 8 ký tự).
- Mật khẩu được băm bằng `scrypt` và lưu trong bảng `test_accounts`; mọi quyền vẫn bị khóa chặt ở server theo vai trò đã chọn (có thể tắt tính năng này bằng biến môi trường `ALLOW_TEST_ACCOUNT_REGISTRATION=false`).

### Cách 2: Dùng 3 tài khoản demo mặc định

Mở **3 browser profile** (hoặc 3 trình duyệt riêng) để giữ 3 phiên đăng nhập đồng thời:

| Vai trò | Username mặc định | Link đăng nhập public | Link local |
|---|---|---|---|
| Thí sinh | `participant` | [/participant/login](https://hustly-liveops-demo.vercel.app/participant/login) | `http://localhost:3000/participant/login` |
| BTC Operator | `operator` | [/operator/login](https://hustly-liveops-demo.vercel.app/operator/login) | `http://localhost:3000/operator/login` |
| BTC Approver | `approver` | [/approver/login](https://hustly-liveops-demo.vercel.app/approver/login) | `http://localhost:3000/approver/login` |
| Tự tạo tài khoản | *(tự đặt)* | — *(cần deploy nhánh này + migrate `0001_test_accounts`)* | `http://localhost:3000/register` |

**Lưu ý bảo mật mật khẩu (theo Mục 5 [agent.md](agent.md)):**
- Mật khẩu thật của 3 tài khoản mặc định trên bản public Vercel **không được commit vào Git** để tránh lộ quyền `approver`, spam Discord webhook hoặc làm cạn quota Gemini.
- Trên **local / Docker**, chạy lệnh sau để tự sinh 3 mật khẩu ngẫu nhiên cục bộ:
  ```bash
  npm run demo:accounts
  ```
  Script tự ghi hash `scrypt` vào `.env.local` và xuất bảng mật khẩu vào `demo-accounts.local.md` (đều nằm trong `.gitignore`). Khởi động lại server/container sau khi sinh tài khoản.

Xem kịch bản bấm thử chi tiết tại **[docs/DEMO.md](docs/DEMO.md)**.

---

## Chạy local bằng Docker hoặc Node

### Cách 1: Dùng Docker Compose (khuyên dùng)

```bash
# 1. Tạo file env và sinh 3 tài khoản demo cục bộ (tùy chọn điền thêm GEMINI_API_KEY, DISCORD_WEBHOOK_URL)
cp .env.example .env.local
npm run demo:accounts

# 2. Khởi động PostgreSQL, chạy migration + seed dữ liệu mẫu, và chạy ứng dụng
docker compose up -d postgres
docker compose --profile tools run --rm migrate
docker compose up --build -d app

# 3. Kiểm tra sức khỏe ứng dụng & DB
curl http://localhost:3000/api/health
```

> Các biến mặc định trong [docker-compose.yml](docker-compose.yml) chỉ dành cho môi trường **local dev**, không dùng cho production.

### Cách 2: Chạy trực tiếp bằng Node.js 22+

```bash
npm ci
cp .env.example .env.local   # điền DATABASE_URL, SESSION_SECRET (và GEMINI/DISCORD nếu cần)
npm run db:migrate
npm run db:seed
npm run demo:accounts
npm run dev
```

Xem hướng dẫn cấu hình đầy đủ (Windows PowerShell & Linux/macOS) tại **[docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md)**.

---

## Kiểm thử & CI/CD

### Lệnh kiểm thử cục bộ

```bash
npm run typecheck                              # Kiểm tra TypeScript
npm run lint                                   # Kiểm tra ESLint
npm test                                       # Chạy toàn bộ unit & integration tests (Vitest)
npm run check:push                             # Quét secret/file riêng trước khi commit/push
npm run build                                  # Kiểm tra build production
npm run benchmark:adversarial -- --dry-run     # Kiểm tra offline bộ định nghĩa Benchmark 10 câu
```

Để chạy bộ **Benchmark 10 câu adversarial** thật trên môi trường đang chạy (có Gemini):
```bash
npm run benchmark:adversarial -- --run
```

### GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml))

Chạy tự động khi push hoặc mở Pull Request vào `main` / `develop_function`:
1. **Job `quality`:** `npm ci` → `typecheck` → `lint` → `test` → `check:push` → `build`.
2. **Job `functional-tests`:** Dựng container `postgres:16` thật → chạy `db:migrate`, `db:seed`, `demo:accounts` (mật khẩu tạm chỉ sống trong CI, không in log) → khởi động Next.js → kiểm tra `/api/health` (`database: "ok"`), từ chối unauthenticated (`401`), đăng nhập đủ 3 vai trò và xác minh phân quyền RBAC (`403`/`200`).

---

## Cấu trúc thư mục & Công nghệ

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, PostgreSQL + Drizzle ORM, Google Gemini (`@google/genai`), Zod, Vitest, Docker, GitHub Actions.
- **Đọc file thể lệ:** TXT/Markdown UTF-8, PDF có lớp chữ (`pdf-parse`), DOCX (`mammoth`).

```text
├── src/
│   ├── domain/                # Logic thuần (quyền, bằng chứng, workflow, trích dẫn) — không gọi DB/mạng
│   ├── server/
│   │   ├── ai/                # Phân tích Gemini & kiểm định sourceId
│   │   ├── auth/              # Session HMAC, scrypt password, credentials
│   │   ├── db/                # Drizzle schema & Postgres client
│   │   ├── http/              # Same-origin, rate-limit in-memory, route helpers
│   │   └── services/          # Cases, workflow, publish, rules, rule-files, Discord webhook
│   ├── components/
│   │   ├── layout/            # AppShell, Icon, RefreshButton
│   │   ├── auth/              # LoginForm, LogoutButton, PortalLogin
│   │   ├── cases/             # Dashboard BTC, bộ lọc/tìm kiếm ca, chi tiết ca, form câu hỏi
│   │   ├── workflow/          # Xác minh, đề xuất, duyệt, phát hành, trang công bố
│   │   └── rules/             # Quản lý & nạp file thể lệ
│   └── app/                   # Portal (/participant, /operator, /approver), /official và /api/*
├── scripts/
│   ├── db/                    # migrate.ts, seed.ts, setup-demo-accounts.mjs
│   ├── checks/                # Các script kiểm tra E2E, browser, booklet và push-ready
│   └── benchmark/             # run-adversarial-benchmark.mjs (10 câu adversarial)
├── tests/                     # Chia theo lớp: domain/, auth/, services/, routes/, ui/, scripts/, fixtures/
├── drizzle/                   # SQL migrations & trigger chặn sửa/xóa published_revisions
├── docs/                      # Hướng dẫn demo, cài đặt, triển khai & kho bằng chứng docs/testing/
├── Dockerfile & docker-compose.yml
└── .github/workflows/ci.yml
```

---

## Tình trạng kiểm chứng

Các số liệu dưới đây đều gắn với file kết quả thực tế trong repo (giữ nguyên cả các lượt lỗi trước khi sửa):

| Hạng mục | Kết quả ghi nhận | Nguồn bằng chứng |
|---|---|---|
| Smoke test 6 câu theo booklet HACK@HUSTLY 2026 (public) | **6/6 đạt** ở lượt mới nhất (các lượt trước: 3/6 → 0/6 → 5/6) | [docs/testing/booklet/RESULTS.md](docs/testing/booklet/RESULTS.md) |
| Luồng 3 tài khoản + phân quyền + Discord `SENT` (public) | Đạt, kiểm tra trên cloud DB | [docs/testing/public-browser-steps/audit.json](docs/testing/public-browser-steps/audit.json) |
| Luồng xác minh, từ chối, concurrency, revision 2, retry, trigger DB (local) | Đạt trên môi trường local | [docs/testing/live-88df0cc9-59c5-4915-8b32-9700a0dcb950.json](docs/testing/live-88df0cc9-59c5-4915-8b32-9700a0dcb950.json) |
| Benchmark 10 câu adversarial (live Gemini), đo thời gian thủ công vs. AI, phỏng vấn BTC/thí sinh, test điện thoại thật | **CHƯA CÓ DỮ LIỆU** (đã có script sẵn sàng chạy live) | [plan.md](plan.md) |

---

## Giới hạn hiện tại & Tài liệu chi tiết

**Giới hạn hiện tại:**
- Tài khoản dùng chung theo vai (chưa có quản lý tài khoản cá nhân/SSO hustlyspace).
- Rate limit ở mức per-instance (in-memory), chưa dùng store phân tán như Redis.
- Tra cứu toàn bộ điều khoản hiệu lực từ DB (chưa có RAG/multi-contest; `demo-v1` và booklet hiện cùng hiệu lực trên DB public).
- Gửi Discord best-effort (tối đa 3 lượt thử, không bảo đảm exactly-once khi mạng lỗi).

| Tài liệu | Nội dung |
|---|---|
| [docs/DEMO.md](docs/DEMO.md) | Hướng dẫn demo từng bước với 3 tài khoản và quản lý thể lệ |
| [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md) | Cài đặt Docker / Postgres, Gemini, Discord và chạy trên máy local |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Deploy Vercel/Neon, chạy script kiểm thử và kiểm tra trước khi push |
| [docs/testing/README.md](docs/testing/README.md) | Chỉ mục đầy đủ báo cáo kiểm thử (local & public) và ảnh minh họa |
| [plan.md](plan.md) | Phạm vi MVP, trạng thái hoàn thành, bộ benchmark 10 câu và checklist nộp bài |
| [final.pdf](final.pdf) | Concept gốc và phạm vi thực thi 3 ngày (HACK@HUSTLY) |
| [agent.md](agent.md) | Quy tắc làm việc, nguyên tắc sản phẩm và bảo mật cho AI agent |
