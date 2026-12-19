Prototype: https://hustly-liveops-demo.vercel.app
Repo: https://github.com/namthang011/Hustly-Hackathon

# FOUNDER MEMO — HUSTLY LIVEOPS
**Hướng đề xuất:** `01 · Enhance` (Nâng cấp trải nghiệm vận hành cuộc thi & hỗ trợ thí sinh trên hustlyspace)  
**Phạm vi hiện tại:** Prototype độc lập (chưa tích hợp production hustlyspace), chạy thật với PostgreSQL, Gemini, Discord Bot API và Resend Email.

---

### 1. Bạn thấy gì khi dùng hustlyspace?
Khi trải nghiệm hustlyspace ở cả vai thí sinh (`/competition/<id>/pool`) lẫn công cụ BTC, chúng tôi thấy nền tảng đã làm rất tốt khâu **đăng tin, khám phá và ghép đội** (`2.500+` người dùng, `200+` cuộc thi sau 6 tháng — theo Booklet). Tuy nhiên, ngay khi cuộc thi bắt đầu chạy (**Live Operations**), phát sinh 3 điểm nghẽn rõ rệt:
- **Khâu khởi tạo rời rạc:** BTC phải viết thể lệ/giới hạn thủ công, tự lập từng kênh Discord, tự gán nhóm tổ chức và tự gửi thông báo email cho thí sinh trên nhiều công cụ tách rời.
- **Tắc nghẽn hỏi–đáp lặp lại:** Thí sinh phải tìm lại booklet/thông báo dài để hỏi các câu lặp lại (hạn nộp, số thành viên, kênh hỗ trợ) hoặc liên hệ rời rạc trên Discord/tin nhắn riêng.
- **Rủi ro khi dùng AI không kiểm soát:** Nếu gắn chatbot thông thường, AI dễ bịa điều khoản, tự đồng ý ngoại lệ (xin nộp muộn, đổi thành viên) hoặc trả lời sai khi hai nguồn thông báo mâu thuẫn.

> *(Gợi ý trước khi xuất PDF: chèn 1–2 ảnh chụp màn hình thật khi đội dùng hustlyspace ở góc dưới hoặc trang đính kèm minh họa điểm nghẽn Pool / Discussion / tạo cuộc thi.)*

---

### 2. Ai đang gặp vấn đề này?
- **Ban Tổ Chức (CLB sinh viên, trường đại học, doanh nghiệp tổ chức hackathon/case competition):** Mỗi kỳ thi phải xử lý dồn dập câu hỏi lặp lại sát hạn nộp và tự dựng hạ tầng vận hành (thể lệ, Discord, email). Hiện họ xoay xở bằng Google Docs/PDF tĩnh + trực kênh `#help` thủ công — dễ trễ phản hồi và thiếu dấu vết khi cần đính chính.
- **Thí sinh:** Khi sát deadline cần câu trả lời chính xác có trích dẫn ngay lập tức và biết rõ yêu cầu ngoại lệ của mình đang ở bước nào, thay vì chờ tin nhắn trôi trong kênh chat chung.

---

### 3. Bạn đề xuất gì?
Chúng tôi chọn hướng **Enhance** và xây dựng **Hustly LiveOps** — lớp **AI Decision & Control Harness** kết hợp **Competition Launch Agent** cho hustlyspace. Thay vì chỉ gắn một chatbot trả lời tự do, LiveOps chuẩn hóa toàn bộ vòng đời vận hành cuộc thi: từ khởi tạo cuộc thi bằng Agent, tra cứu thể lệ có trích dẫn nguyên văn và bộ nhớ tự học từ BTC (`AI Knowledge Cache`), đến kiểm soát ngoại lệ và công bố quyết định bất biến.

---

### 4. AI làm được gì ở đây mà cách cũ không làm được?
1. **Kiểm soát quyết định bằng Harness (chống bịa & chống vượt quyền):** AI chỉ trả lời tự động khi câu hỏi khớp nguyên văn điều khoản hiệu lực trong DB; mọi lời khai cá nhân (`UNVERIFIED`), mâu thuẫn điều khoản (`CONFLICTED`) hoặc lệnh ép vượt quyền (prompt injection) đều bị chặn ở tầng server và chuyển BTC xử lý.
   - *Kết quả thực đo trên prototype:* Benchmark 10 câu adversarial live (`gemini-3.5-flash-lite`) đạt **9/10** (câu còn lại gặp lỗi mạng `AI_UNAVAILABLE` và được chuyển hàng chờ an toàn; **9/9 = 100%** khi AI phản hồi, độ trễ **p50 = 798 ms**, **p95 = 2.213 ms**); smoke test 6 câu booklet đạt **6/6**; bộ kiểm thử tự động **195/195 test PASS** (chi tiết tại `report/result.md`).
2. **Vòng lặp tự học `AI Knowledge Cache`:** Khi AI chưa có căn cứ trả lời, câu hỏi được gửi tới BTC; BTC chỉnh sửa/phản hồi chỉ **1 bước** và lưu vào Cache → thí sinh tiếp theo hỏi câu tương tự nhận câu trả lời chuẩn ngay lập tức mà không lặp lại công BTC.
3. **Agent Điều Phối Tạo Cuộc Thi (5 bước tự động):** Từ mô tả sơ bộ của BTC, AI soạn & tinh chỉnh nhiều vòng thành bộ mô tả chuẩn, **Rules + Restrictions**, kế hoạch kênh Discord và mẫu email; một chạm kích hoạt Agent tự động: lưu cuộc thi → nạp luật cho AI support → **Discord Bot tự tạo Category + kênh thật + link mời vĩnh viễn + Webhook** → thêm Gmail BTC vào bộ phận tổ chức → gửi email thông báo thí sinh qua Resend.

---

### 5. Vì sao hustlyspace nên làm nó?
- **Ai dùng & ai sẵn sàng trả tiền:**
  - *Người dùng cốt lõi:* Sinh viên/thí sinh (miễn phí — tăng tần suất quay lại qua bảng xếp hạng cuộc thi nổi, `AI support` và kênh Discord) và **BTC các cuộc thi** (CLB, trường đại học, doanh nghiệp).
  - *Giả thuyết người trả tiền (B2B/Organizer SaaS):* **Doanh nghiệp, đơn vị tài trợ và BTC cuộc thi quy mô vừa–lớn** sẵn sàng trả gói **LiveOps Pro theo sự kiện hoặc theo mùa** để tiết kiệm nhân sự trực hỗ trợ, tự động setup Discord/Email và giữ lịch sử quyết định minh bạch (chi phí vận hành thực tế & mức giá sẵn sàng chi trả cần kiểm chứng thêm qua phỏng vấn BTC sau hackathon).
- **Lộ trình 6 tháng (khả thi triển khai trong 1–3 tháng đầu):**
  - *Tháng 1–2 (Ship vào hustlyspace):* Tích hợp SSO/DB sẵn có của hustlyspace, gắn `AI support` + `AI Knowledge Cache` ngay cạnh tab **Discussion / Announcements** trong `/competition/[id]/pool`, chạy thí điểm với 5–10 CLB đối tác.
  - *Tháng 3–4 (Tự động hóa BTC):* Mở **Competition Launch Agent** (tạo thể lệ, Discord Bot & Email tự động) thành tính năng chuẩn trong dashboard BTC; bổ sung RAG đa cuộc thi và bảng đo hiệu suất vận hành.
  - *Tháng 5–6 (Vòng lặp tăng trưởng & doanh thu):* Biến kho **Q&A đã xác nhận + lịch sử quyết định** của mỗi mùa thi thành tài sản tái sử dụng cho mùa sau (tạo độ gắn bó mạnh với nền tảng), đóng gói **Hustly LiveOps Pro** cho doanh nghiệp/nhà tài trợ tổ chức hackathon & case competition.
