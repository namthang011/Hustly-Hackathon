# Hustly LiveOps

**AI Decision & Control Harness** + **Competition Launch Orchestrator Agent** mở rộng trực tiếp cho hệ sinh thái **hustly.space** (hướng **Enhance** trong khuôn khổ **HACK@HUSTLY 2026**).

Hệ thống giúp Ban Tổ Chức (BTC) vừa **tự động hóa vận hành hỏi–đáp, kiểm soát rủi ro AI và ghi nhớ tri thức**, vừa **khởi tạo cuộc thi mới trọn gói chỉ trong 1 luồng điều phối** (AI soạn đề án + thể lệ/giới hạn → Discord Bot tự tạo kênh thật → thêm Gmail BTC → gửi email thông báo tới thí sinh).

> **Lưu ý phạm vi:** Đây là bản **prototype độc lập**, **chưa tích hợp vào hệ thống production của hustlyspace**. Dữ liệu mẫu đều có nhãn giả lập rõ ràng; dữ liệu cuộc thi công khai được đọc từ endpoint public của hustlyspace.

- **Bản demo công khai (bản triển khai trước đó):** [hustly-liveops-demo.vercel.app](https://hustly-liveops-demo.vercel.app) *(cần deploy lại từ nhánh `develop_function` để cập nhật toàn bộ tính năng mới nhất)*
- **Quyết định công bố mẫu (không cần đăng nhập):** [Xem Revision mẫu](https://hustly-liveops-demo.vercel.app/official/170b61ea-ef8f-4222-976d-ad7da8d0107e)

---

## Mục lục

- [Tính năng chính](#tính-năng-chính)
- [Nguyên tắc kiểm soát AI (Harness Guardrails)](#nguyên-tắc-kiểm-soát-ai-harness-guardrails)
- [Sơ đồ UML & Luồng hoạt động](#sơ-đồ-uml--luồng-hoạt-động)
- [Tài khoản demo & Dùng thử nhanh](#tài-khoản-demo--dùng-thử-nhanh)
- [Chạy local bằng Docker hoặc Node](#chạy-local-bằng-docker-hoặc-node)
- [Kiểm thử, Benchmark & CI/CD](#kiểm-thử-benchmark--cicd)
- [Cấu trúc thư mục & Công nghệ](#cấu-trúc-thư-mục--công-nghệ)
- [Tình trạng kiểm chứng](#tình-trạng-kiểm-chứng)
- [Giới hạn hiện tại & Tài liệu chi tiết](#giới-hạn-hiện-tại--tài-liệu-chi-tiết)

---

## Tính năng chính

Giao diện mặc định **chế độ sáng (`light`)** (có nút đổi sang tối trên thanh trên cùng) và **tách theo từng tab chức năng** đồng bộ với menu trái để thao tác gọn gàng, không dồn toàn bộ vào một trang dài.

### 1. Dành cho Thí sinh (`/participant`, `/participant/new`)

- **Khám phá cuộc thi:** Hiển thị thẻ cuộc thi kèm ảnh bìa 16:9, thông tin hạn nộp/đội thi và nút **"Xem trang cuộc thi ↗"** mở thẳng vào trang Pool (`/competition/<uuid>/pool`) trên `hustlyspace.com`.
- **Bảng xếp hạng Cuộc thi đang nổi (Top 5 / Top 8 / Top 10):** Tự động đồng bộ mỗi **3 giờ/lần** (có fallback snapshot giả lập khi offline), hỗ trợ chuyển đổi trực quan giữa **Biểu đồ cột** và **Biểu đồ đường** theo lượt đăng ký & lượt xem.
- **Box chat `AI support` liền mạch (`/participant/new`):**
  - Giao diện hội thoại liên tục với biểu tượng robot xanh, bộ chọn cuộc thi và chip gợi ý câu hỏi nhanh (FAQ & ngoại lệ).
  - Trả lời tức thì có **trích dẫn điều khoản nguyên văn từ DB**, hoặc trả lời ngay lập tức từ **Bộ nhớ BTC (`AI Knowledge Cache`)** nếu câu hỏi tương tự đã từng được BTC xác nhận.
  - Tự động chặn & chuyển BTC khi phát hiện lời khai chưa kiểm chứng (`UNVERIFIED`), điều khoản mâu thuẫn (`CONFLICTED`) hoặc tấn công ép vượt quyền (prompt injection).
- **Kênh Discord cộng đồng:** Danh sách kênh chính thức đang mở (`#thong-bao-chung`, `#hoi-dap-thi-sinh`, `#ho-tro-ky-thuat`…) kèm nút **"Vào kênh Discord ↗"** trỏ thẳng link mời thật tới server Discord.
- **Lịch sử câu hỏi:** Theo dõi trạng thái từng ca đã gửi và xem quyết định chính thức khi được công bố.

### 2. Dành cho Ban Tổ Chức hợp nhất (`/operator`, `/operator/create-contest`, `/operator/discord`, `/monitor`)

- **Phản hồi nhanh 1 bước & Tự dạy AI (`AI Knowledge Cache`):**
  - Khi AI chưa trả lời được, BTC xem ngay nháp/lý do của AI, chỉnh sửa câu trả lời trực tiếp và bấm **1 nút gửi phản hồi**.
  - Câu trả lời được lưu vào bảng `ai_knowledge_cache` — thí sinh tiếp theo hỏi câu tương tự sẽ nhận câu trả lời từ AI ngay lập tức mà không làm phiền BTC lần 2 (BTC có thể bật/tắt/xóa/thêm mục Cache ngay trên dashboard).
  - Quy trình **xác minh 2 cấp (`Operator` → `Approver`) & công bố Revision bất biến** vẫn được giữ đầy đủ trong mục nâng cao cho các ca ngoại lệ chính thức.
- **Agent Điều Phối Tạo Cuộc Thi (`/operator/create-contest`):**
  - **Bước 1:** BTC nhập mô tả sơ qua, hạn nộp, quy mô đội, lưu ý giới hạn, danh sách **Gmail bộ phận tổ chức** và email thí sinh (tùy chọn).
  - **Bước 2:** AI (Gemini) mở rộng thành mô tả chuẩn, bộ **Rule Clauses + Restrictions**, kế hoạch **kênh Discord** và mẫu **Email**; BTC có thể góp ý để AI tinh chỉnh nhiều vòng cho đúng ý.
  - **Bước 3 (Agent tự chạy 5 bước kèm nhật ký Trace theo từng bước & thời gian ms):**
    1. Lưu hồ sơ cuộc thi (`managed_contests`).
    2. Xuất bản toàn bộ **Rules & Restrictions (`RESTRICT-...`)** vào `rule_clauses` để `AI support` áp dụng ngay.
    3. **Discord Bot API (`discord-bot.ts`)** tự tạo **Category + Kênh text thật trên Server Discord + Link mời vĩnh viễn + Webhook riêng từng kênh + bắn tin khai mạc** (tự fallback sang `DISCORD_WEBHOOK_URL` nếu chưa điền Bot Token).
    4. Tự động thêm danh sách **Gmail vào bộ phận tổ chức** (`organizer_members`) và gửi email onboarding qua Resend.
    5. Tự động quét các tài khoản thí sinh trong DB (mặc định gửi thẳng tới hộp thư mock demo `EMAIL_NOTIFY_TO`) và gửi email thông báo ra mắt cuộc thi qua Resend, ghi nhận trạng thái thực tế `SENT / NOT_CONFIGURED / FAILED`.
- **Quản lý kênh Discord (`/operator/discord`):** Thêm/sửa/ẩn/hiện kênh hiển thị cho thí sinh, che hoàn toàn `webhookUrl` ở server và gửi thông báo nhanh tới từng kênh.
- **Monitor Harness & Báo cáo Email BTC (`/monitor`):**
  - **Biểu đồ cột** phân bổ trạng thái ca & độ tin cậy bằng chứng; **Biểu đồ đường** theo dõi hiệu suất 6 trụ cột Harness (nhãn tự động xuống dòng, không đè chữ).
  - Bấm **Gửi báo cáo tổng hợp về email BTC** qua Resend kèm tỷ lệ gửi Discord/Email thực tế.
- **Cuộc thi đang nổi (Top 5–10):** Cùng biểu đồ cột/đường và nút **Đồng bộ ngay** dành riêng cho BTC.

---

## Nguyên tắc kiểm soát AI (Harness Guardrails)

### 1. Phân quyền (Authority Matrix)

Mọi quyền đều được kiểm tra bắt buộc ở server (`RBAC` + `sameOrigin` + session cookie `httpOnly` ký HMAC), không chỉ ẩn nút trên giao diện.

| Vai trò | Quyền chính | Giới hạn bắt buộc |
|---|---|---|
| **AI Copilot / Cache** | Tra cứu điều khoản hiệu lực, chọn đoạn trích nguồn, trả lời từ BTC Knowledge Cache | **Không** tự xác minh lời khai, **không** phê duyệt ngoại lệ, **không** phát hành, **không** đổi quyền |
| **Thí sinh** (`PARTICIPANT`) | Khám phá cuộc thi, chat `AI support`, xem kênh Discord & lịch sử ca của chính mình | Không xem hàng chờ BTC, không quản lý AI Cache/Discord/Monitor, không tạo cuộc thi |
| **Ban Tổ Chức** (`OPERATOR` / `APPROVER` ở backend) | Phản hồi nhanh & quản lý AI Cache, dùng Agent tạo cuộc thi, quản lý Discord, xem Monitor & đồng bộ Trending; ở luồng 2 cấp nâng cao tách biệt quyền đề xuất (`OPERATOR`) và duyệt/phát hành (`APPROVER`) | Không tự duyệt đề xuất của chính mình ở quy trình 2 cấp; mọi quyết định duyệt/từ chối bắt buộc nêu lý do |

### 2. Trạng thái bằng chứng (Evidence Matrix)

| Trạng thái | Ý nghĩa & Hành động hệ thống |
|---|---|
| `VERIFIED` | FAQ có điều khoản hiệu lực khớp nguyên văn từ DB (hoặc khớp **AI Knowledge Cache** đã được BTC xác nhận và không chứa yêu cầu ngoại lệ/injection) → AI trả lời ngay (`ANSWERED`) |
| `UNVERIFIED` | Lời khai cá nhân chưa xác minh (VD lỗi hệ thống, xin gia hạn, đổi thành viên), thiếu căn cứ, hoặc AI lỗi → Đưa vào hàng chờ BTC; **chặn `GRANT`** nếu còn claim `UNVERIFIED` |
| `CONFLICTED` | Mâu thuẫn điều khoản hoặc bằng chứng → Chặn AI tự kết luận, chuyển BTC phân xử; đề xuất bắt buộc ghi rõ cách xử lý mâu thuẫn |

### 3. Tính bất biến và nguồn chuẩn

- **Trang quyết định công khai** (`/official/[caseId]`) là nguồn chuẩn; **Discord & Email chỉ gửi tóm tắt kèm link dẫn về**.
- **Revision bất biến:** Bảng `published_revisions` có trigger PostgreSQL chặn `UPDATE`/`DELETE`. Đính chính luôn tạo revision mới và giữ nguyên lịch sử (`?revision=1`).

---

## Sơ đồ UML & Luồng hoạt động

Toàn bộ sơ đồ kiến trúc và luồng xử lý được tách riêng tại **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** để README gọn nhẹ và hiển thị chuẩn trên GitHub:

| Sơ đồ | Nội dung |
|---|---|
| [1. Sơ đồ khối luồng logic (Flowchart ngang)](docs/ARCHITECTURE.md#1-sơ-đồ-khối-luồng-logic) | Các nhánh kiểm định AI Harness, chặn `proposalBlocker`, duyệt 2 cấp, phát hành và đính chính |
| [2. Sơ đồ tuần tự xử lý & kiểm soát AI (Sequence Diagram)](docs/ARCHITECTURE.md#2-sơ-đồ-tuần-tự-xử-lý--kiểm-soát-ai) | Tương tác chi tiết giữa Thí sinh, Server/Harness, Gemini AI, PostgreSQL, BTC và Discord |
| [3. Sơ đồ máy trạng thái của một Ca (State Machine)](docs/ARCHITECTURE.md#3-sơ-đồ-máy-trạng-thái-của-một-ca) | Chuyển trạng thái `PENDING_VERIFICATION` → `ANSWERED` / `PENDING_APPROVAL` → `APPROVED` → `PUBLISHED` và vòng lặp đính chính |

---

## Tài khoản demo & Dùng thử nhanh

### Cách 1: Vào thẳng 1 chạm (không cần nhập mật khẩu)

Giao diện đăng nhập đã được tinh gọn còn **2 lựa chọn vai trò rõ ràng** (**Thí sinh** và **Ban tổ chức (BTC)**) với chế độ **vào thẳng 1 chạm** (`POST /api/auth/demo`, bật mặc định qua `ALLOW_DEMO_QUICK_LOGIN=true`):

- Mở trang chủ **`/`** và bấm trực tiếp vào thẻ **Thí sinh** hoặc **Ban tổ chức (BTC)** → tự cấp phiên `httpOnly` ký HMAC và vào thẳng không gian làm việc.
- Hoặc trên `/login`, `/participant/login`, `/operator/login`, bấm nút **"Vào thẳng vai … (không cần mật khẩu)"**.
- *(Phía backend vẫn giữ đầy đủ vai `APPROVER` cho quy trình phê duyệt 2 cấp và các bài test RBAC tự động.)*

### Cách 2: Tự tạo tài khoản test mới

Mở **`/register`** để tự đặt username (3–32 ký tự), mật khẩu (≥ 8 ký tự) và chọn vai **Thí sinh** hoặc **Ban tổ chức (BTC)** (băm `scrypt`, lưu trong bảng `test_accounts`; tắt bằng `ALLOW_TEST_ACCOUNT_REGISTRATION=false`).

### Cách 3: Đăng nhập bằng mật khẩu cục bộ

| Vai trò trên giao diện | Username mặc định | Portal | Ghi chú |
|---|---|---|---|
| Thí sinh | `participant` | `/participant` | Vào thẳng tại `/` hoặc đăng nhập tại `/participant/login` |
| Ban tổ chức (BTC) | `operator` | `/operator` | Vào thẳng tại `/` hoặc đăng nhập tại `/operator/login` |
| BTC Approver (backend 2 cấp) | `approver` | `/approver` | Dùng cho kịch bản phê duyệt 2 cấp nâng cao & CI E2E |

- Chạy `npm run demo:accounts` để sinh mật khẩu ngẫu nhiên cục bộ vào `demo-accounts.local.md` (gitignored, không commit lên Git).
- Xem kịch bản bấm thử chi tiết tại **[docs/DEMO.md](docs/DEMO.md)**.

---

## Chạy local bằng Docker hoặc Node

### Biến môi trường chính (`.env.example`)

- **Bắt buộc:** `DATABASE_URL`, `SESSION_SECRET`
- **AI Gemini:** `GEMINI_API_KEY`, `GEMINI_MODEL` (khuyến nghị `gemini-3.5-flash-lite`)
- **Email Resend:** `RESEND_API_KEY`, `EMAIL_FROM` (VD `Hustly LiveOps Demo <onboarding@resend.dev>`), `EMAIL_NOTIFY_TO` (hộp thư nhận mail thí sinh mock khi demo), `EMAIL_BTC_TO` (hộp thư nhận báo cáo Monitor BTC)
- **Discord (Webhook & Bot tạo kênh tự động):** `DISCORD_WEBHOOK_URL`, `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`, `DISCORD_INVITE_URL`

### Cách 1: Dùng Docker Compose (khuyên dùng)

```bash
# 1. Tạo file env và sinh tài khoản demo cục bộ
cp .env.example .env.local
npm run demo:accounts

# 2. Khởi động PostgreSQL, chạy migration (0000 -> 0003) + seed dữ liệu mẫu và chạy ứng dụng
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
cp .env.example .env.local   # điền DATABASE_URL, SESSION_SECRET và các khóa AI/Discord/Email nếu cần
npm run db:migrate
npm run db:seed
npm run demo:accounts
npm run dev
```

Xem hướng dẫn chi tiết tại **[docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md)**.

---

## Kiểm thử, Benchmark & CI/CD

### Lệnh kiểm thử cục bộ

```bash
npm run typecheck                              # Kiểm tra TypeScript (0 lỗi)
npm run lint                                   # Kiểm tra ESLint (0 lỗi)
npm test                                       # Chạy toàn bộ 38 file / 195 unit & integration tests (Vitest)
npm run check:push                             # Quét secret/file riêng trước khi commit/push
DOCKER_BUILD=1 npm run build                   # Kiểm tra build production standalone (27/27 routes)
npm run benchmark:adversarial -- --dry-run     # Kiểm tra offline bộ định nghĩa Benchmark 10 câu
npm run eval:harness                           # Chạy đánh giá 6 trụ cột harness + stress test -> report/result.md
```

Chạy bộ **Benchmark 10 câu adversarial** thật (yêu cầu server local đang chạy & có `GEMINI_API_KEY`):
```bash
npm run benchmark:adversarial -- --run
```

### GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml))

Chạy tự động khi push hoặc mở Pull Request vào `main` / `develop_function`:
1. **Job `quality`:** `npm ci` → `typecheck` → `lint` → `test` → `check:push` → `build`.
2. **Job `functional-tests`:** Dựng container `postgres:16` thật → chạy `db:migrate`, `db:seed`, `demo:accounts` → chạy 12 bước E2E ([check-ci-functional.mjs](scripts/checks/check-ci-functional.mjs)): `/api/health`, từ chối `401`, RBAC `403`, fail-safe `UNVERIFIED`, chặn `GRANT` chưa xác minh (`409`), từ chối bắt buộc lý do (`400`), phát hành `Revision 1` & `Revision 2` bất biến, tự đăng ký `/register` và 1-click demo login.

---

## Cấu trúc thư mục & Công nghệ

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, PostgreSQL 16 + Drizzle ORM, Google Gemini (`@google/genai`), Resend Email REST API, Discord API v10 (Bot & Webhook), Zod, Vitest, Docker, GitHub Actions.
- **Đọc file thể lệ:** TXT/Markdown UTF-8, PDF có lớp chữ (`pdf-parse`), DOCX (`mammoth`).

```text
├── src/
│   ├── domain/                # Logic thuần (quyền, bằng chứng, workflow, AI cache matching, workspace tabs)
│   ├── server/
│   │   ├── ai/                # Phân tích Gemini & kiểm định sourceId nguyên văn
│   │   ├── auth/              # Session HMAC, scrypt password, credentials
│   │   ├── db/                # Drizzle schema (cases, rules, ai_knowledge_cache, discord_channels, managed_contests, organizer_members)
│   │   ├── http/              # Same-origin, rate-limit in-memory, route helpers
│   │   └── services/          # Cases, workflow, publish, knowledge-cache, trending, monitor, email, discord-bot, discord-channels, contest-orchestrator
│   ├── components/
│   │   ├── layout/            # AppShell (chế độ sáng mặc định, sidebar đồng bộ tab), Icon, RefreshButton
│   │   ├── auth/              # DemoRoleCards (2 vai hợp nhất), LoginForm, RegisterForm
│   │   ├── charts/            # SVG BarChart & LineChart tự xuống dòng nhãn (zero extra deps)
│   │   ├── cases/             # ParticipantWorkspace, StaffWorkspace, QuestionForm (AI support chat), ContestShowcase, TrendingContestsPanel, MonitorDashboard, DiscordCommunityCard
│   │   └── workflow/          # BtcQuickReplyPanel, KnowledgeCacheManager, ContestLaunchAgent, DiscordChannelManager, WorkflowPanel, PublicationPanel
│   └── app/                   # Portals (/participant, /operator, /monitor, /official) & /api/*
├── public/images/             # Ảnh bìa fallback SVG cục bộ cho cuộc thi
├── scripts/
│   ├── db/                    # migrate.ts, seed.ts, setup-demo-accounts.mjs
│   ├── checks/                # check-ci-functional.mjs, check-push-ready.mjs, smoke tests
│   └── benchmark/             # run-adversarial-benchmark.mjs, run-harness-eval.mjs
├── tests/                     # 38 file / 195 test theo lớp: domain/, auth/, services/, routes/, ui/, scripts/
├── drizzle/                   # Migrations 0000 -> 0003 & trigger chặn sửa/xóa published_revisions
├── report/                    # Báo cáo thực đo 6 trụ cột Harness (result.md, harness-eval.json)
├── docs/                      # ARCHITECTURE.md, DEMO.md, LOCAL_SETUP.md, DEPLOYMENT.md, docs/testing/
├── Dockerfile & docker-compose.yml
└── .github/workflows/ci.yml
```

---

## Tình trạng kiểm chứng

Mọi số liệu dưới đây đều gắn với file kết quả thực tế trong repo (giữ nguyên cả các lượt lỗi trước khi sửa):

| Hạng mục | Kết quả ghi nhận | Nguồn bằng chứng |
|---|---|---|
| Bộ kiểm thử tự động (`typecheck`, `lint`, `vitest`, `build`, `check:push`) | **38/38 file — 195/195 test PASS**, 27/27 routes, 0 cảnh báo bảo mật | Local CI run & [push-readiness.json](docs/testing/push-readiness.json) |
| Đánh giá 6 trụ cột Harness & Stress Test (RBAC, concurrency, latency p50/p95/p99, context retention, trace) | Đã thực đo tự động trên local + Postgres 16 | [report/result.md](report/result.md) · [harness-eval.json](report/harness-eval.json) |
| Benchmark 10 câu adversarial live (`gemini-3.5-flash-lite` / `liveops-v4`) | **9/10 đạt (90%)** — câu #3 gặp lỗi mạng `AI_UNAVAILABLE` và được chuyển hàng chờ an toàn (9/9 = 100% khi AI phản hồi; p50 = 798 ms, p95 = 2.213 ms) | [benchmark-10-2026-12-19T06-42-36-449Z.json](docs/testing/benchmark-10-2026-12-19T06-42-36-449Z.json) |
| Smoke test 6 câu theo booklet HACK@HUSTLY 2026 (public) | **6/6 đạt** ở lượt mới nhất (các lượt trước: 3/6 → 0/6 → 5/6) | [docs/testing/booklet/RESULTS.md](docs/testing/booklet/RESULTS.md) |
| Luồng live mới: AI Knowledge Cache khép kín, Discord Bot tạo kênh thật (`BOT_CREATED`), Resend Email thí sinh/BTC (`SENT`) | Đã kiểm chứng trực tiếp trên local + server Discord thật + hộp thư Resend | Kiểm chứng live local (`develop_function`) |
| Đo thời gian xử lý thủ công vs. AI, chi phí billing Gemini thực đo, phỏng vấn BTC/thí sinh, test điện thoại vật lý | **CHƯA CÓ DỮ LIỆU** | [plan.md](plan.md) |

---

## Giới hạn hiện tại & Tài liệu chi tiết

**Giới hạn hiện tại:**
- Chưa tích hợp đăng nhập SSO hay ghi dữ liệu trực tiếp vào hệ thống production `hustlyspace.com`.
- Rate limit ở mức per-instance (in-memory), chưa dùng store phân tán như Redis.
- Tra cứu điều khoản trực tiếp từ DB (chưa dùng vector RAG đa cuộc thi ở quy mô hàng nghìn tài liệu).
- Gửi Discord/Email theo cơ chế best-effort (tối đa 3 lượt thử cho publication delivery).

| Tài liệu | Nội dung |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Sơ đồ khối luồng logic (ngang), sơ đồ tuần tự kiểm soát AI và máy trạng thái |
| [report/result.md](report/result.md) | Báo cáo chỉ số đánh giá 6 trụ cột Harness, stress test & độ trễ thực đo |
| [docs/DEMO.md](docs/DEMO.md) | Hướng dẫn demo từng bước với các vai trò và luồng chính |
| [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md) | Cài đặt Docker / Postgres, Gemini, Resend Email, Discord Bot/Webhook trên local |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Deploy Vercel/Neon, chạy script kiểm thử và kiểm tra trước khi push |
| [docs/testing/README.md](docs/testing/README.md) | Chỉ mục đầy đủ báo cáo kiểm thử (local & public) và ảnh minh họa |
| [plan.md](plan.md) | Phạm vi MVP, trạng thái hoàn thành, bộ benchmark 10 câu và checklist nộp bài |
| [final.pdf](final.pdf) | Concept gốc và phạm vi thực thi 3 ngày (HACK@HUSTLY) |
| [agent.md](agent.md) | Quy tắc làm việc, nguyên tắc sản phẩm và bảo mật cho AI agent |
