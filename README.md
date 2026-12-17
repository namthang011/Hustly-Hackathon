# Hustly LiveOps

Điều phối quyết định và kiểm soát thông tin chính thức cho cuộc thi trên hustlyspace.
Bài dự thi **HACK@HUSTLY 2026**, hướng **Enhance**.

> **Trạng thái (17/12/2026):** mới có tài liệu, chưa có code. Các bước tiếp theo nằm ở [plan.md](plan.md).

## Vấn đề

Khi cuộc thi đang chạy, BTC phải trả lời câu hỏi, xử lý ngoại lệ và sự cố. Câu trả lời cần có căn cứ, do đúng người quyết định, và thí sinh phải biết đâu là bản chính thức.

Đây là giả thuyết của đội, **chưa có bằng chứng từ người dùng**. Việc thu thập bằng chứng nằm trong plan.md, mục 9.

## Giải pháp

```
Evidence → Decision → Authority → Publication → Verified Link
```

| # | Chức năng | Kết quả |
|---|---|---|
| 1 | Tiếp nhận và phân loại | Ca cần duyệt được đẩy vào **Decision Queue** |
| 2 | Tra cứu và gắn trạng thái bằng chứng | Trích điều khoản, soạn nháp, gắn `VERIFIED` / `UNVERIFIED` / `CONFLICTED` |
| 3 | Xác minh và phê duyệt theo 3 vai trò | AI Copilot → BTC Operator → BTC Approver |
| 4 | Phát hành bản chính thức | Quyết định đã duyệt được lưu thành `PublishedRevision` |
| 5 | Thông báo Discord | Gửi link về bản chính thức và theo dõi trạng thái gửi |

### Ba vai trò

| Vai trò | Quyền và trách nhiệm | Giới hạn |
|---|---|---|
| **AI Copilot** | Tra cứu, trích dẫn, kiểm tra sơ bộ, soạn đề xuất | Không phê duyệt; không tự coi `UNVERIFIED` là đúng |
| **BTC Operator** | Xác minh bằng chứng (log, thời điểm, điều lệ), tạo đề xuất | Không tự quyết ngoại lệ vượt quy chế |
| **BTC Approver** | Phê duyệt, từ chối, thu hồi/đính chính, chốt quyết định cuối | Chịu trách nhiệm về thông tin chính thức |

### Ba trạng thái bằng chứng

| Trạng thái | Khi nào | Hệ thống làm gì |
|---|---|---|
| `VERIFIED` | Có điều khoản rõ | Trả lời kèm trích dẫn và phiên bản hiệu lực |
| `UNVERIFIED` | Xin ngoại lệ nhưng thiếu bằng chứng | Chuyển BTC xác minh trước khi quyết định |
| `CONFLICTED` | Điều khoản mâu thuẫn hoặc có sự cố | Chặn tự kết luận, chuyển BTC xử lý |

## Golden demo: nộp muộn 2 phút

1. Thí sinh hỏi: *"Em nộp muộn 2 phút do lỗi hệ thống, có được tính không?"*
2. AI tìm đúng điều khoản deadline, gắn `UNVERIFIED` cho lời khai lỗi hệ thống, không tự kết luận gia hạn.
3. BTC Operator kiểm tra log, hoặc ghi nhận chưa đủ bằng chứng.
4. BTC Approver phê duyệt hoặc từ chối phương án, kèm lý do.
5. Hệ thống tạo `PublishedRevision` và gửi link qua Discord.

## Phần thật và phần mô phỏng

Bảng này là **dự kiến**. Cập nhật theo đúng thực tế trước khi nộp bài.

| Thành phần | Dự kiến |
|---|---|
| AI phân loại, trích dẫn, soạn nháp | Chạy thật, dùng Gemini API bậc miễn phí |
| Xác minh, phê duyệt, lịch sử revision | Chạy thật trong prototype |
| Gửi Discord | Chạy thật, vào kênh thử nghiệm của đội |
| Trang công bố trên hustlyspace | **Mô phỏng** bằng trang trong prototype, vì đội chưa có xác nhận về API hay quyền tích hợp |
| Thể lệ mẫu, log hệ thống, tài khoản 3 vai trò | **Dữ liệu giả lập** |

## Cài đặt và chạy

Chưa có ứng dụng để chạy. Stack đã chốt: Next.js, TypeScript, Postgres, Gemini API. Chi tiết và các bước dựng nằm ở plan.md, mục 5 và 8. Khi phần khung chạy được, thay mục này bằng các lệnh **đã chạy thử**.

## Kết quả benchmark

Chưa chạy. Bộ 10 câu và cách chấm nằm ở plan.md, mục 7. Chỉ điền kết quả từ lần chạy thật.

## Tài liệu

| File | Nội dung |
|---|---|
| [plan.md](plan.md) | Đặc tả, cấu trúc thư mục, việc cần làm, hướng dẫn chi tiết |
| [agent.md](agent.md) | Quy tắc bắt buộc cho AI agent làm việc trong repo |
| `final.pdf` | Concept và phạm vi 3 ngày của đội |
| `HACK@HUSTLY-Booklet.pdf` | Đề bài, thể lệ, rubric của BTC |

## Hạn chót

- **23:59 ngày 19/12/2026:** nộp bài.
- **12:00 ngày 20/12:** công bố top 8.
- **15:00 ngày 20/12:** Demo Day. Link prototype phải mở được đến hết ngày này.
