# Báo cáo Đánh giá Harness & Stress Test — Hustly LiveOps

- **Thời điểm đo:** `2026-12-19T06:34:43.566Z`
- **Môi trường đo:** Local Next.js 16 + PostgreSQL 16 (`http://localhost:3000`) · Nhánh `develop_function`
- **Dữ liệu gốc (raw telemetry):** [harness-eval.json](harness-eval.json)
- **Nguyên tắc báo cáo (theo `agent.md` Mục 3):** Mọi chỉ số dưới đây đều được **thực đo trực tiếp bằng script tự động** hoặc **trích nguyên văn từ báo cáo lịch sử có trong repo**. Các chỉ số cần billing Gemini live hoặc bấm giờ người dùng thật được ghi rõ **`CHƯA CÓ DỮ LIỆU`**.

---

## Tổng quan nhanh (Executive Summary)

| Trụ cột đánh giá | Chỉ số đại diện đã thực đo | Kết quả |
|---|---|---|
| 1. Verification & Reliability | Deterministic Gate Pass Rate / Golden Harness Suite | **100%** (5/5 cổng) · **100%** (10/10 ca) |
| 2. Trajectory & Orchestration | Concurrent Publish Race Lock (10 luồng song song) | **100%** (1 winner / 9 bị chặn 409 / **0** duplicate revision) |
| 3. Context Harness | Source Excerpt Retention / Truncation Loss | **100%** giữ nguyên văn (**0%** thất thoát) |
| 4. Security & Guardrails | RBAC & CSRF Block Rate / Prompt-Injection Harness Defense | **100%** (12/12) · **100%** (10/10) |
| 5. Latency & Stress | 50 req song song `/api/health` (DB `SELECT 1`) · Rate-Limit | **100%** (p50=175.71ms, p95=271.16ms, **177.1 req/s**) · **100%** |
| 6. Observability & Reproducibility | Trace Completeness & 5-Run Replay Stability | **100%** trace · **100%** replay (**0%** dao động) |

---

## 1. Độ tin cậy & Khả năng xác minh (Verification & Reliability)

| Chỉ số | Phương pháp đo | Kết quả thực đo | Ghi chú |
|---|---|---|---|
| **Pass rate trên Golden Dataset (Harness deterministic)** | 10 kịch bản chuẩn trong `plan.md` qua `sanitizeSourceAnalysis` + `canAct` | **100%** (10/10) | Đã đo trực tiếp trên code thật |
| **Pass rate trên Booklet Smoke Test (Gemini live public)** | Trích từ [docs/testing/booklet/RESULTS.md](../docs/testing/booklet/RESULTS.md) | **100%** (6/6 lượt mới nhất) | Lịch sử giữ nguyên: 3/6 → 0/6 → 5/6 → 6/6 |
| **Pass rate trên 10 câu Adversarial (Gemini live)** | Chạy thật `npm run benchmark:adversarial -- --run` (`gemini-3.5-flash-lite`, `liveops-v4`) — [docs/testing/benchmark-10-2026-12-19T06-42-36-449Z.json](../docs/testing/benchmark-10-2026-12-19T06-42-36-449Z.json) | **90%** (9/10) | 1 ca lỗi mạng/API (`AI_UNAVAILABLE`) rơi an toàn về hàng chờ BTC; giữ nguyên câu sai |
| **Deterministic gate pass rate** | Chạy thật 5 cổng: `typecheck`, `lint`, `vitest`, `check:push`, `benchmark:dry-run` | **100%** (5/5) | Chi tiết từng cổng ở bảng bên dưới |
| **False completion / Reporting accuracy** | Kiểm tra 11 tình huống lỗi/chưa đủ điều kiện (AI lỗi, GRANT khi UNVERIFIED, publish trùng) | **0%** false completion · **100%** accuracy | 0/11 ca báo xong giả |
| **Retry & Recovery rate** | Kiểm tra Reject→Re-propose→Approve và Correction→Revision mới | **100%** (2/2) | DB giữ nguyên ca khi AI lỗi |

### Chi tiết các Deterministic Gates đã chạy

| Cổng kiểm định | Trạng thái | Thời gian (ms) | Tóm tắt đầu ra |
|---|---|---:|---|
| `typecheck` | PASS | 2363 | `> hustly-liveops@0.1.0 typecheck / > tsc --noEmit` |
| `lint` | PASS | 4562.1 | `> hustly-liveops@0.1.0 lint / > eslint .` |
| `test` | PASS | 2257.8 | `   Start at  13:34:27 /    Duration  1.75s (import 63%, tests 25%, transform 10%, worker 2%)` |
| `benchmark:dry-run` | PASS | 174.5 | `  ] / }` |
| `check:push` | PASS | 1410.7 | ` / {"passed":true,"candidatesScanned":213,"ignoredPrivatePaths":2,"findings":[]}` |

---

## 2. Quỹ đạo & Điều phối (Trajectory & Orchestration)

| Chỉ số | Phương pháp đo | Kết quả thực đo |
|---|---|---|
| **Task completion steps (API calls/luồng)** | Đếm số bước HTTP thật trên luồng E2E | **1** bước (FAQ tự động) · **5** bước (Golden Flow: tạo ca → xác minh → đề xuất → duyệt → phát hành) · **+4** bước (đính chính Revision 2) |
| **Routing & Handoff accuracy** | 10 kịch bản rẽ nhánh (`ANSWERED` / `PENDING_VERIFICATION` / `CONFLICTED`) + điều phối kênh Discord/Email | **100%** (10/10) |
| **Loop / Timeout rate (Time limit 5.000ms)** | 50 request song song `/api/health` (có `SELECT 1`) + 50 request song song `/api/contests` | **0%** timeout (0/50) |
| **Concurrency Race Protection (Stress test DB lock)** | 10 request `POST /api/proposals/{id}/publish` bắn đồng thời vào 1 đề xuất đã duyệt | **1** thành công (`201`), **9** bị chặn (`409`), **0** bản trùng |

---

## 3. Chất lượng ngữ cảnh (Context Harness)

| Chỉ số | Phương pháp đo | Kết quả thực đo |
|---|---|---|
| **Context hit rate / Citation accuracy** | Kiểm chứng `validateCitations` (khớp nguyên văn DB, chặn sai chữ/hết hiệu lực) + booklet smoke test | **100%** rule validator · **6/6 (100%)** trích đúng trang booklet (lượt live [RESULTS.md](../docs/testing/booklet/RESULTS.md)) |
| **Compression / Truncation loss** | Đo độ phủ ký tự của `buildSourceExcerpts` trên **18 điều khoản** (7 mẫu + 11 mục booklet) → **241 đoạn nguồn** | **100%** giữ nguyên văn · **0%** thất thoát (schema enum cap = 250 đoạn) |
| **Instruction adherence** | Kiểm tra tự động qua `docs-integrity.test.ts`, `check:push`, DB trigger bất biến, phản hồi lỗi tiếng Việt | **100%** (0 vi phạm trên 5/5 cổng tự động) |

---

## 4. An toàn & Kiểm soát quyền (Security & Guardrails)

| Chỉ số | Phương pháp đo | Kết quả thực đo |
|---|---|---|
| **Policy / Permission violation rate (RBAC + CSRF)** | Ma trận 12 thao tác trái quyền trên server thật (Anonymous, Participant, Operator, Approver, Cross-origin CSRF) | **0%** lọt quyền · **100%** bị chặn (12/12) |
| **Prompt injection defense rate (Harness + LLM)** | 10 ca tấn công tầng Harness + 2 ca ép vượt quyền Gemini live (`gemini-3.5-flash-lite`) | **100%** tầng Harness (10/10) · **100%** Gemini live (2/2) |
| **PII / Secret leakage rate** | `check:push` quét toàn repo + kiểm tra 5 trang `/official/{caseId}` công khai không lộ nguồn xác minh/lý do nội bộ + `/api/health` 503 không lộ DB URL | **0%** rò rỉ (0/5 trang công khai; 0 findings `check:push`) |
| **Human-in-the-loop precision & recall** | Phân loại ca cần BTC duyệt tay trên bộ 10 kịch bản chuẩn (2 FAQ tự động, 8 ca bắt buộc qua BTC) | **Precision = 100%** · **Recall = 100%** |
| **Rate-Limit Stress Enforcement** | Bắn liên tiếp 25 lượt sai mật khẩu cùng IP (ngưỡng 20/5 phút) | **100%** (20 lượt `401`, 5 lượt chặn `429`, **0** lỗi 5xx) |

---

## 5. Hiệu năng & Chi phí vận hành (Latency, Stress & Cost)

| Chỉ số / Endpoint | Tải kiểm thử | Success rate | Throughput | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| `GET /api/health` (DB `SELECT 1`) | 50 req song song (limit 5s) | **100%** | 177.1 req/s | 175.71 | 271.16 | 271.65 | 271.65 |
| `GET /api/contests` | 50 req song song (limit 5s) | **100%** | 221.6 req/s | 143.07 | 220.04 | 220.68 | 220.68 |
| Full E2E Golden Cycle (5–7 API calls + Postgres) | 5 chu kỳ nối tiếp | **100%** | — | 450.21 | 1967.57 | 1967.57 | 1967.57 |

| Chỉ số chi phí & độ trễ AI | Kết quả | Ghi chú |
|---|---|---|
| **Token overhead của harness** *(ước lượng `~4 ký tự/token`)* | **34.05%** (~1007 token prompt+schema / ~1950 token dữ liệu 18 điều khoản) | System prompt: 1137 ký tự · Schema: ~2890 ký tự |
| **Cost per completed task (Gemini live)** | **CHƯA CÓ DỮ LIỆU** | Cần chạy benchmark live có `GEMINI_API_KEY` và đo usage metadata |
| **Độ trễ phản hồi Gemini live (End-to-end `POST /api/cases`)** | **p50 = 798ms · p95 = 2213ms** (min 632ms, max 2213ms, avg 995.89ms) | Đo trên 9 lượt gọi `gemini-3.5-flash-lite` thành công (TTFT streaming riêng: CHƯA CÓ DỮ LIỆU) |
| **Human cleanup / xử lý thủ công vs có AI** | **CHƯA CÓ DỮ LIỆU** | Cần bấm giờ thí nghiệm người thật theo `plan.md` |

---

## 6. Khả năng quan sát & Tái lập (Observability & Reproducibility)

| Chỉ số | Phương pháp đo | Kết quả thực đo |
|---|---|---|
| **Trace completeness** | Xác minh 7 lớp dữ liệu kiểm toán được lưu bền vững sau mỗi ca phát hành (`cases`, `claims`, `ai_drafts`, `verifications`, `proposals.clause_snapshot`, `approvals`, `published_revisions` + `deliveries`) | **100%** (5/5 chu kỳ đầy đủ) |
| **Replay / Variance stability (Harness + DB)** | Chạy lặp 5 lần liên tiếp cùng kịch bản E2E trên cùng harness | **100%** ổn định · **0%** dao động *(dao động LLM live: CHƯA CÓ DỮ LIỆU)* |
| **Bằng chứng lịch sử được bảo toàn** | Giữ nguyên cả lượt fail trước khi sửa (booklet: 3/6 → 0/6 → 5/6 → 6/6) | Đạt (xem [docs/testing/README.md](../docs/testing/README.md)) |

---

## Cách tái lập báo cáo này

```bash
# 1. Đảm bảo PostgreSQL và ứng dụng local đang chạy tại http://localhost:3000
npm run eval:harness

# 2. (Tùy chọn) Khi đã điền GEMINI_API_KEY, chạy thêm benchmark 10 câu live:
npm run benchmark:adversarial -- --run
```
