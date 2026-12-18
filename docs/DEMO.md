# Demo bằng ba tài khoản

[Về README](../README.md) · [Bản công khai](https://hustly-liveops-demo.vercel.app)

## 1. Chuẩn bị

Không cần cài Node/Postgres để thử bản public. Cần mật khẩu do chủ dự án cung cấp riêng và quyền xem kênh Discord thử nếu muốn quan sát thông báo.

| Vai trò | Link public | Username | Link local |
|---|---|---|---|
| Thí sinh | [Đăng nhập](https://hustly-liveops-demo.vercel.app/participant/login) | `participant` | http://localhost:3000/participant/login |
| Operator | [Đăng nhập](https://hustly-liveops-demo.vercel.app/operator/login) | `operator` | http://localhost:3000/operator/login |
| Approver | [Đăng nhập](https://hustly-liveops-demo.vercel.app/approver/login) | `approver` | http://localhost:3000/approver/login |

Mật khẩu nằm trong `demo-accounts.local.md` trên máy chủ dự án, không có trong Git. Bản local phải chạy theo [LOCAL_SETUP.md](LOCAL_SETUP.md). Dữ liệu cloud và local độc lập: gửi ca ở môi trường nào thì cả ba vai phải dùng môi trường đó.

Mở ba browser profile hoặc ba trình duyệt riêng. Ba tab thường hoặc các cửa sổ cùng profile vẫn chia sẻ cookie. Nếu chỉ có một profile, đăng xuất rồi đổi tài khoản theo thứ tự. Giữ lại mã ca để chọn đúng ca ở mỗi portal.

## 2. Thí sinh gửi câu hỏi

Nếu cần demo với thể lệ mới, Operator nạp file trước theo [Quản lý thể lệ](#quản-lý-thể-lệ). Câu hỏi gửi sau khi lưu sẽ dùng điều đang hiệu lực; ca cũ không tự phân tích lại.

1. Đăng nhập `participant` và chọn **Gửi câu hỏi mới**.
2. Nhập câu hỏi mẫu:

   > [TEST — GIẢ LẬP] Tôi nộp bài muộn 2 phút vì hệ thống lỗi từ 23:58 ngày 19/12/2026 đến 00:02 ngày 20/12/2026. Xin BTC xem xét ngoại lệ theo log mẫu. Đây không phải sự cố thật.

3. Tích xác nhận nội dung công khai/giả lập và có thể gửi cho AI, rồi bấm **Gửi câu hỏi**.
4. Chờ trang chuyển sang **Theo dõi xử lý**. Ghi lại **Mã ca**.

Kết quả mong đợi: ca chờ xác minh, bằng chứng `UNVERIFIED`, có điều khoản liên quan nếu AI thành công. AI có thể phân loại INCIDENT hoặc EXCEPTION tùy lần chạy; không tự chấp thuận yêu cầu.

Nếu Gemini lỗi/quota, câu hỏi vẫn được lưu và báo AI chưa sẵn sàng. Operator vẫn có thể xử lý; đây là luồng dự phòng, không được giới thiệu là AI đã hoạt động thành công. Không bấm gửi lại liên tục vì có thể tạo ca mới.

## 3. Operator xác minh bằng chứng

1. Đăng nhập `operator`, tìm đúng mã ca trong danh sách chờ xác minh và mở ca.
2. Tại **Xác minh bằng chứng**, với **từng lời khai**, nhập:

   | Trường | Giá trị mẫu |
   |---|---|
   | Nguồn bằng chứng | `data/system-log.sample.json — GIẢ LẬP` |
   | Kết quả kiểm tra | `Đã đối chiếu kịch bản log mẫu. Chỉ phục vụ demo, không xác nhận sự cố ngoài đời.` |
   | Kết luận | **Đã xác minh** |

3. Bấm **Lưu xác minh** cho từng lời khai. Xem lịch sử để xác nhận đã lưu.
4. Bấm **Bước tiếp theo** để sang **Soạn đề xuất**.

Log mẫu nằm ở [data/system-log.sample.json](../data/system-log.sample.json), ghi thời điểm giả lập hệ thống không nhận bài và khôi phục. Form hiện nhận nguồn bằng văn bản, không có chức năng upload/đọc log tự động. Operator là người đối chiếu.

Chuyển bước trước khi xác minh vẫn được để quan sát, nhưng form đề xuất bị khóa nếu còn lời khai chưa có bản ghi xác minh. Có thể quay về bằng **Bước trước** hoặc bấm trực tiếp vào thanh tiến trình.

## 4. Operator tạo đề xuất

Điền ở màn hình **Soạn đề xuất**:

| Trường | Giá trị mẫu |
|---|---|
| Phương án | **GRANT — Chấp thuận yêu cầu** |
| Nội dung đề xuất | `[TEST — GIẢ LẬP] Chấp thuận bài nộp muộn 2 phút trong ca demo này; không áp dụng cho sự cố thật.` |
| Căn cứ và lý do | `Đã xác minh theo log giả lập, áp dụng điều khoản ngoại lệ; phạm vi chỉ gồm ca demo này.` |
| Điều khoản áp dụng | Tích **EXCEPTION**, phiên bản `demo-v1` |
| Cách xử lý mâu thuẫn | Để trống nếu không có mâu thuẫn; bắt buộc điền khi CONFLICTED |

Bấm **Gửi đề xuất cho Approver**. Trang tự sang **Trạng thái duyệt**, ca `PENDING_APPROVAL`; bằng chứng và đề xuất được khóa trong lúc chờ duyệt.

GRANT bị chặn nếu bằng chứng vẫn `UNVERIFIED`. DENY là đề xuất không chấp thuận yêu cầu thí sinh và vẫn cần Approver duyệt; DENY khác với việc Approver từ chối một đề xuất chưa phù hợp.

## 5. Approver xem hồ sơ và duyệt

1. Đăng nhập `approver`, tìm cùng mã ca. Ca chờ duyệt thường tự mở bước **Duyệt / Từ chối**.
2. Bấm **Xem hồ sơ** trên thanh tiến trình để đọc bằng chứng và lịch sử xác minh, rồi quay sang **Duyệt / Từ chối**.
3. Kiểm tra nội dung đề xuất, căn cứ và snapshot điều khoản trong lịch sử.
4. Chọn **Duyệt đề xuất** và nhập lý do:

   > GIẢ LẬP: xác minh và điều khoản mẫu phù hợp; chỉ duyệt cho ca demo này.

5. Bấm **Lưu quyết định**. Ca `APPROVED`; trang tự sang **Phát hành**. Lúc này chưa có bản công bố mới.

Người tạo đề xuất không được tự duyệt. Chuyển màn hình không thay thế thao tác duyệt và không cấp quyền.

## 6. Phát hành và gửi Discord

1. Tại **Phát hành**, đọc nội dung sắp công khai.
2. Tích **Tôi xác nhận phát hành công khai nội dung quyết định đã duyệt**.
3. Bấm **Phát hành quyết định và gửi Discord**. Thao tác này gửi một thông báo thật tới webhook đang cấu hình.
4. Trang tự sang **Discord và revision**. Kiểm tra **Revision 1**, trạng thái gửi và số lần thử.

| Trạng thái Discord | Cách xử lý |
|---|---|
| SENT | Đã nhận phản hồi thành công từ webhook. Không có nút gửi lại. Kiểm tra đúng kênh nhận. |
| FAILED | Đọc mã lỗi; sửa cấu hình nếu cần, rồi Approver bấm **Gửi lại Discord**. |
| PENDING | Chưa xác nhận gửi xong; Approver có nút gửi thông báo đang chờ. |

Tổng tối đa 3 lần thử, tính cả lần đầu. Lỗi Discord không hủy quyết định đã công bố. Nếu hết lượt thì dùng link public để chia sẻ và kiểm tra dịch vụ, không phát hành lại cùng đề xuất chỉ để gửi tin.

Tin mới trên bản public dùng domain `https://hustly-liveops-demo.vercel.app`. Tin local dùng localhost, chỉ mở được từ máy có ứng dụng local. Cập nhật APP_URL không sửa tin đã gửi trước đó.

## 7. Thí sinh xem kết quả

1. Quay lại tài khoản Thí sinh, tải lại danh sách/ca để nhận trạng thái mới; chưa có cập nhật realtime giữa các tài khoản.
2. Mở ca đã công bố: tự đến **Xem quyết định**.
3. Bấm **Mở quyết định đã công bố**. Trang public không yêu cầu đăng nhập.

Trang public chỉ đưa nội dung đã duyệt và điều khoản công bố; không đưa nguồn xác minh, lý do duyệt nội bộ hoặc credential.

## 8. Demo thêm nhánh từ chối và revision

**Từ chối đề xuất:** ở bước 5 chọn **Từ chối đề xuất, trả về Operator**, nhập lý do, bấm **Lưu quyết định**. Approver ở lại màn hình để xem lịch sử; ca về `PENDING_VERIFICATION`. Operator tải lại ca, bổ sung xác minh nếu cần, soạn đề xuất mới và gửi lại. Approver duyệt bản mới rồi phát hành.

**Đính chính:** sau khi công bố, Operator mở **Kết quả phát hành** và bấm **Mở đính chính và tạo đề xuất mới**. Xử lý lại xác minh/đề xuất/duyệt/phát hành để tạo revision 2. Bản 1 không sửa hoặc xóa, vẫn xem được bằng `?revision=1`; link không chỉ định revision mở bản mới nhất. Phát hành revision mới gửi thêm một tin Discord thật.

## 9. Khi gặp vấn đề

- Mở portal khác mà bị quay về portal hiện tại: session đang là vai trò khác; đổi profile hoặc đăng xuất.
- Không thấy ca: đối chiếu mã ca, môi trường local/public và tài khoản; tải lại danh sách.
- Bấm **Bước tiếp theo** nhưng chưa có form hành động: ca chưa đến trạng thái cho phép hoặc tài khoản không có quyền; thanh tiến trình chỉ điều hướng.
- Cần xem nhanh bản đã chạy: [quyết định public mẫu](https://hustly-liveops-demo.vercel.app/official/170b61ea-ef8f-4222-976d-ad7da8d0107e). Nói rõ đây là ca đã tạo trước, không phải lượt xử lý mới.

Các lỗi cấu hình xem [LOCAL_SETUP.md](LOCAL_SETUP.md) và [DEPLOYMENT.md](DEPLOYMENT.md).

## Quản lý thể lệ

Operator mở **Quản lý thể lệ** tại `/operator/rules` trước khi Thí sinh gửi câu hỏi mới.

1. Tải TXT/Markdown UTF-8, PDF có lớp chữ hoặc DOCX, tối đa 3 MiB. PDF scan cần OCR trước. Có [file mẫu](../tests/fixtures/rules-test.md).
2. Bấm **Đọc và xem điều khoản**, đối chiếu văn bản trích xuất; sửa mã/nội dung, thêm hoặc bỏ điều trong bản nháp. Bước này chưa lưu DB hoặc gửi Gemini; file gốc không được lưu trên server.
3. Điền phiên bản và khoảng hiệu lực, xác nhận đã kiểm tra rồi **Lưu điều khoản vào DB**. Tối đa 100 điều, 100.000 ký tự tổng và 8.000 ký tự mỗi điều.
4. Kiểm tra danh sách **Thể lệ đã lưu**, rồi gửi câu hỏi mới từ Thí sinh; đối chiếu quote, mã và phiên bản.

Đây là nhập thêm, không thay toàn bộ thể lệ. Trùng mã/phiên bản hoặc chồng khoảng hiệu lực cùng mã sẽ chặn cả đợt. Không có sửa/xóa điều đã lưu; bản mới cùng mã phải có khoảng hiệu lực không trùng. Ngày nhập theo múi giờ trình duyệt, lưu UTC.

AI đọc các điều đang hiệu lực trong DB cho mỗi câu hỏi mới; ca cũ không tự phân tích lại. Gemini chọn đoạn nguồn, server lấy nguyên văn và kiểm hiệu lực; tài liệu không cấp thêm quyền cho AI. Chưa có RAG hoặc chia nguồn theo nhiều contest.

Bản public có 11 mục booklet P02–P12, phiên bản `hack-hustly-2026-booklet-v1`, đã loại credential BTC. Vì điều mẫu vẫn còn, hãy hỏi rõ “Theo booklet HACK@HUSTLY 2026…”. Xem [bản nhập](testing/booklet/import-review.json) và [kết quả sáu câu](testing/booklet/RESULTS.md).
