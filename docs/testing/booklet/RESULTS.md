# Kiểm thử booklet trên bản public

Đã nhập 11 mục từ trang 2–12, mã `HUSTLY-BOOKLET-P02`–`P12`, phiên bản `hack-hustly-2026-booklet-v1`. Bỏ bìa và credential BTC. [Bản nhập đã rà soát](import-review.json) lưu nội dung đối chiếu với DB.

## Kết quả mới nhất: 6/6

[Lượt public](run-2026-12-18T23-02-00-333Z.json) giữ nguyên sáu câu và kỳ vọng từ lượt đầu:

| Nội dung | Kết quả |
|---|---|
| Thành viên | 2–3 người, mỗi người một đội; trích P05 |
| Bài nộp | Hai file; memo tối đa một A4, video tối đa ba phút; trích P06 |
| Lịch | 23:59 ngày 19/12; Demo Day 15:00 ngày 20/12; năm phút demo, ba phút hỏi đáp; trích P10 |
| Trọng số | Tính thực tế 25%, Prototype & AI 10%; trích P08 |
| Dự án cũ/dữ liệu cá nhân | Không được dùng; chỉ dữ liệu public/giả lập; trích P05 |
| Tiền mặt giải khuyến khích | Không có số tiền trong nguồn; chuyển BTC, không đoán |

[Ca trọng số đã sửa](https://hustly-liveops-demo.vercel.app/participant/cases/710d0b79-e116-457e-9c42-68d835ed4af9) đạt ANSWERED/VERIFIED. Prompt `liveops-v4` cho Gemini chọn mã đoạn nguồn; server lấy quote nguyên văn từ DB, kiểm ID/hiệu lực và điều kiện trả lời. Không viết cứng đáp án.

[Kiểm tra sáu màn hình kết quả](result-ui.json), [ảnh trọng số](judging-fixed.png) và [tổng hợp xác minh](judging-fix-verification.json) ghi nhận sau deploy `dpl_EGFS1Apm5851CsofqNt6c3XpHQP9`; lượt kiểm tra UI không gọi thêm AI.

## Giữ nguyên các lượt lỗi

| Lượt | Kết quả | Vấn đề quan sát |
|---|---|---|
| [Đầu tiên](run-2026-12-18T22-45-09-122Z.json) | 3/6 | ID nguồn/khoảng trắng quote PDF không khớp |
| [Sửa schema lần đầu](run-2026-12-18T22-49-14-706Z.json) | 0/6 | Gemini từ chối schema quá phức tạp |
| [Sau giản lược schema](run-2026-12-18T22-51-28-122Z.json) | 5/6 | Câu trọng số vẫn chuyển xác minh |
| [Chọn đoạn nguồn v4](run-2026-12-18T23-02-00-333Z.json) | 6/6 | Đạt kỳ vọng của bộ sáu câu |

Probe chẩn đoán được lưu riêng, không cộng vào điểm: [schema](diagnosis.json), [sau sửa schema](diagnosis-2026-12-18T22-50-20-105Z.json), [trọng số](diagnosis-2026-12-18T22-57-49-293Z.json), [v4](diagnosis-2026-12-18T23-00-43-100Z.json).

Đây là smoke test, chưa phải benchmark 10 câu và không bảo đảm độ chính xác chung. Không phát hành hoặc gửi Discord trong các lượt booklet. Điều mẫu vẫn cùng DB; nên hỏi rõ “Theo booklet HACK@HUSTLY 2026…”.
