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

## Tài khoản demo & Dùng thử nhanh

Mở **3 browser profile** (hoặc 3 trình duyệt riêng) để giữ 3 phiên đăng nhập đồng thời:

| Vai trò | Username | Link public | Link local |
|---|---|---|---|
| Thí sinh | `participant` | [/participant/login](https://hustly-liveops-demo.vercel.app/participant/login) | `http://localhost:3000/participant/login` |
| BTC Operator | `operator` | [/operator/login](https://hustly-liveops-demo.vercel.app/operator/login) | `http://localhost:3000/operator/login` |
| BTC Approver | `approver` | [/approver/login](https://hustly-liveops-demo.vercel.app/approver/login) | `http://localhost:3000/approver/login` |

**Cách lấy mật khẩu (không lưu mật khẩu thật trong Git để tránh lộ quyền `approver`/spam webhook & quota):**
- **Bản public Vercel:** Chủ dự án cấp riêng mật khẩu 3 tài khoản cho người thử/ban giám khảo.
- **Môi trường local / Docker:** Chạy lệnh sinh 3 mật khẩu ngẫu nhiên cục bộ:
  ```bash
  npm run demo:accounts
  ```
  Script sẽ tự ghi hash `scrypt` vào `.env.local` và lưu bảng mật khẩu vào `demo-accounts.local.md` (cả hai file đều nằm trong `.gitignore`). Khởi động lại server/container sau khi sinh tài khoản.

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
