# Kiến trúc & Sơ đồ luồng hoạt động — Hustly LiveOps

[← Về README](../README.md) · [Demo từng bước](DEMO.md) · [Cài đặt local](LOCAL_SETUP.md)

Tài liệu này mô tả luồng logic, tương tác kiểm soát AI (AI Harness) và máy trạng thái của một ca xử lý trong Hustly LiveOps.

- [1. Sơ đồ khối luồng logic](#1-sơ-đồ-khối-luồng-logic)
- [2. Sơ đồ tuần tự xử lý & kiểm soát AI](#2-sơ-đồ-tuần-tự-xử-lý--kiểm-soát-ai)
- [3. Sơ đồ máy trạng thái của một Ca](#3-sơ-đồ-máy-trạng-thái-của-một-ca)

---

## 1. Sơ đồ khối luồng logic

Thể hiện đầy đủ các điểm rẽ nhánh, cổng kiểm định AI Harness và chặn vượt quyền trên server:

```mermaid
flowchart TD
    A["Thí sinh gửi câu hỏi + xác nhận công khai/giả lập"] --> B["Server lưu Case (PENDING_VERIFICATION) + Claim (UNVERIFIED) vào DB"]
    B --> C["Lấy RuleClause đang hiệu lực và gọi Gemini AI"]
    C --> D{"AI khả dụng và trả JSON hợp lệ?"}

    D -- "Không (lỗi/timeout/quota)" --> Q["Đưa vào Decision Queue (UNVERIFIED, AI_UNAVAILABLE)"]
    D -- "Có" --> E["Server đối chiếu sourceId thành quote nguyên văn DB và kiểm hiệu lực"]
    E --> F{"FAQ + VERIFIED + 0 claims + đủ trích dẫn hợp lệ?"}

    F -- "Có" --> ANS["Trạng thái: ANSWERED (Trả lời hỗ trợ kèm trích dẫn điều khoản)"]
    F -- "Không (UNVERIFIED / CONFLICTED)" --> Q

    Q --> V["BTC Operator đối chiếu bằng chứng và lưu Verification cho từng Claim"]
    V --> P["BTC Operator soạn Proposal (GRANT hoặc DENY) + chọn điều khoản"]
    P --> PB{"Kiểm proposalBlocker"}

    PB -- "Thiếu xác minh / GRANT còn UNVERIFIED / CONFLICTED thiếu xử lý" --> BLK["Chặn HTTP 409 — Trả về Operator bổ sung"]
    BLK --> V
    PB -- "Hợp lệ" --> PA["Lưu Proposal + clauseSnapshot → Trạng thái PENDING_APPROVAL"]

    PA --> AP["BTC Approver xem hồ sơ và nhập quyết định + lý do bắt buộc"]
    AP --> AC{"Approver khác Proposer và có lý do?"}
    AC -- "Không" --> E403["Chặn HTTP 403 / 400"]
    AC -- "Có" --> DEC{"Quyết định của Approver"}

    DEC -- "REJECT (Từ chối)" --> Q
    DEC -- "APPROVE (Duyệt)" --> APP["Trạng thái: APPROVED (Chưa công bố)"]

    APP --> PUB["Approver tích xác nhận và bấm Phát hành"]
    PUB --> REV["DB tạo PublishedRevision bất biến (Trigger chặn UPDATE/DELETE) + Delivery PENDING → PUBLISHED"]
    REV --> DSC["Gửi link /official/{caseId} sang Discord Webhook"]
    DSC --> DR{"Gửi thành công?"}
    DR -- "Có" --> SENT["Delivery: SENT"]
    DR -- "Lỗi mạng/429" --> FAIL["Delivery: FAILED (Approver retry tối đa 3 lần, bản công bố vẫn hiệu lực)"]

    REV --> COR{"BTC cần đính chính?"}
    COR -- "Có (Operator mở đính chính)" --> Q
    COR -- "Không" --> END["Trang /official/{caseId} công khai (lưu đủ lịch sử ?revision=1..N)"]
```

---

## 2. Sơ đồ tuần tự xử lý & kiểm soát AI

Thể hiện đầy đủ luồng từ lúc thí sinh đặt câu hỏi, lớp Harness kiểm định AI, xác minh – phê duyệt 2 cấp cho tới phát hành và gửi link Discord:

```mermaid
sequenceDiagram
    actor Student as Thí sinh
    participant Server as API và Harness
    participant AI as Gemini AI
    participant DB as PostgreSQL
    actor Operator as BTC Operator
    actor Approver as BTC Approver
    participant Discord as Discord Webhook

    Student->>Server: POST /api/cases (câu hỏi và xác nhận công khai)
    Server->>DB: Lưu Case (PENDING_VERIFICATION) và Claim (UNVERIFIED)
    Server->>DB: Lấy RuleClause đang hiệu lực
    Server->>AI: Gửi câu hỏi và danh sách sourceExcerpts
    AI-->>Server: Trả về category, evidence, claims, sourceIds, draft
    Server->>Server: Đối chiếu sourceId thành quote nguyên văn và kiểm canAnswerFaq

    alt FAQ VERIFIED, đủ trích dẫn hợp lệ và không có claims
        Server->>DB: Cập nhật Case thành ANSWERED, lưu Citation và AiDraft
        Server-->>Student: Hiển thị câu trả lời hỗ trợ kèm trích dẫn điều khoản
    else UNVERIFIED, CONFLICTED hoặc AI lỗi
        Server->>DB: Giữ Case ở PENDING_VERIFICATION (đưa vào Decision Queue)
        Server-->>Student: Thông báo ca đang chờ BTC xử lý

        loop Cho từng lời khai (Claim)
            Operator->>Server: POST /api/cases/{id}/verify (nguồn, kết quả, kết luận)
            Server->>DB: Lưu Verification và cập nhật EvidenceStatus
        end

        Operator->>Server: POST /api/cases/{id}/proposals (GRANT hoặc DENY)
        Server->>Server: Kiểm proposalBlocker (chặn GRANT nếu còn UNVERIFIED)
        Server->>DB: Lưu Proposal và clauseSnapshot, chuyển sang PENDING_APPROVAL

        Approver->>Server: POST /api/proposals/{id}/decision (APPROVE hoặc REJECT + lý do)
        Server->>Server: Kiểm approverId khác proposerId và bắt buộc có lý do
        alt REJECT (Từ chối đề xuất)
            Server->>DB: Lưu Approval (REJECT), trả Case về PENDING_VERIFICATION
        else APPROVE (Phê duyệt)
            Server->>DB: Lưu Approval (APPROVE), chuyển Case sang APPROVED
            Approver->>Server: POST /api/proposals/{id}/publish (xác nhận công khai)
            Server->>DB: Tạo PublishedRevision bất biến và Delivery (PENDING), chuyển PUBLISHED
            Server->>Discord: POST webhook (tóm tắt và link /official/{caseId})
            Discord-->>Server: 2xx (SENT) hoặc lỗi (FAILED, retry tối đa 3 lần)
        end
    end
```

---

## 3. Sơ đồ máy trạng thái của một Ca

```mermaid
stateDiagram-v2
    [*] --> PENDING_VERIFICATION : Thí sinh gửi câu hỏi (lưu trước khi gọi AI)

    PENDING_VERIFICATION --> ANSWERED : AI đạt VERIFIED + quote hợp lệ + 0 claims
    PENDING_VERIFICATION --> PENDING_APPROVAL : Operator xác minh đủ claims và gửi Proposal

    PENDING_APPROVAL --> PENDING_VERIFICATION : Approver từ chối đề xuất kèm lý do
    PENDING_APPROVAL --> APPROVED : Approver phê duyệt đề xuất kèm lý do

    APPROVED --> PUBLISHED : Approver chủ động xác nhận phát hành (tạo Revision N)

    PUBLISHED --> PENDING_VERIFICATION : Operator mở đính chính (Revision cũ vẫn công khai)
    ANSWERED --> [*]
```
