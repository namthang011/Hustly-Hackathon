# Bằng chứng kiểm thử được giữ trong repo

Các JSON là kết quả thực tế tại thời điểm chạy. Giữ cả lượt thất bại, không sửa lịch sử để tăng điểm. Không cần chạy lại script gửi Discord chỉ để xem báo cáo.

## Bộ bằng chứng chính

| Phạm vi | Báo cáo |
|---|---|
| Sáu câu booklet, kết quả mới nhất 6/6 và các lỗi trước đó | [Booklet RESULTS](booklet/RESULTS.md) |
| Deploy công khai, luồng ba tài khoản | [E2E public](public-browser-steps/report-2026-12-18T21-04-32-215Z.json) |
| Quyền, ba actor và delivery SENT trên cloud DB | [Audit public](public-browser-steps/audit.json) |
| Xác minh, từ chối, concurrency, revision 2, retry, trigger thật trên local | [Golden flow local](live-88df0cc9-59c5-4915-8b32-9700a0dcb950.json) |
| Upload bốn định dạng, lưu DB và trích dẫn dữ liệu mới | [Nạp thể lệ](rule-import/verification.json) |
| Quét file dự kiến đưa lên Git | [Push readiness](push-readiness.json) |

## Ảnh được chọn để minh họa

- [FAQ trọng số và trích dẫn booklet](booklet/judging-fixed.png).
- [Dashboard/tiến trình desktop](public-browser-steps/navigation-operator-1440.png).
- [Tiến trình mobile](public-browser-steps/navigation-approver-390.png).
- [Revision và Discord](public-browser-steps/approver-discord.png).
- [Xem lại file thể lệ trước lưu](rule-import/MXTKKTRJ-review.png).
- [Quản lý thể lệ mobile](rule-import/MXTKKTRJ-mobile.png).

[Dọn repo](repo-cleanup.json) · [30 tổ hợp điều hướng public](public-browser-steps/navigation-2026-12-18T21-05-40-921Z.json) · [Cách chạy kiểm thử](../DEPLOYMENT.md). Các ảnh/JSON lịch sử còn lại được giữ làm bằng chứng, không phải kết quả kiểm tra hiện tại.
