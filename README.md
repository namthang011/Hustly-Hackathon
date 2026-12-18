# Hustly LiveOps

Prototype hỗ trợ BTC tra cứu thể lệ và xử lý ngoại lệ: Thí sinh gửi câu hỏi → AI tra cứu → Operator xác minh, đề xuất → Approver duyệt, phát hành → Discord dẫn về quyết định công khai.

**[Mở bản demo](https://hustly-liveops-demo.vercel.app)** · [Quyết định mẫu](https://hustly-liveops-demo.vercel.app/official/170b61ea-ef8f-4222-976d-ad7da8d0107e)

Đây là ứng dụng demo độc lập, chưa tích hợp vào production hustlyspace. AI được trả lời FAQ có căn cứ; không được xác minh lời khai, phê duyệt hoặc phát hành quyết định.

## Bắt đầu

| Nhu cầu | Hướng dẫn |
|---|---|
| Thử bằng ba tài khoản, nạp thể lệ | [Demo từng bước](docs/DEMO.md) |
| Cài Postgres, Gemini, Discord và chạy local | [Cài đặt](docs/LOCAL_SETUP.md) |
| Deploy, kiểm thử và chuẩn bị push | [Triển khai](docs/DEPLOYMENT.md) |
| Xem kết quả chạy thật và các lượt lỗi | [Báo cáo kiểm thử](docs/testing/README.md) |
| Phạm vi, quyết định và việc còn lại | [Kế hoạch](plan.md) |

Username: `participant`, `operator`, `approver`. Mật khẩu được cấp riêng, lưu trên máy chủ dự án trong `demo-accounts.local.md`, không có trong Git. Dùng ba browser profile để giữ ba phiên đăng nhập độc lập.

## Công nghệ và kiểm chứng

Next.js/React, TypeScript, Postgres/Drizzle, Gemini, Zod và Vitest. Thể lệ được lưu trong DB; trích dẫn phải khớp nguồn và phiên bản đang hiệu lực. Quyền được kiểm ở server; revision đã công bố không sửa hoặc xóa.

[Đợt dọn code](docs/testing/repo-cleanup.json) đạt 120 tests cùng typecheck, lint và build. [Smoke test booklet](docs/testing/booklet/RESULTS.md) mới nhất đạt 6/6; chưa thay thế benchmark 10 câu trong kế hoạch. Báo cáo phân biệt kiểm thử local và public.

Bản demo dùng tài khoản theo vai, chưa có quản lý tài khoản cá nhân, phân vùng nhiều contest hay truy xuất tài liệu lớn bằng RAG. Discord có retry giới hạn, không bảo đảm exactly-once khi mạng lỗi.

Concept gốc: [final.pdf](final.pdf). Quy tắc làm việc: [agent.md](agent.md).
