# Kiến trúc & Sơ đồ luồng hoạt động — Hustly LiveOps

[← Về README](../README.md) · [Demo từng bước](DEMO.md) · [Cài đặt local](LOCAL_SETUP.md)

Tài liệu này mô tả luồng logic, tương tác kiểm soát AI (AI Harness) và máy trạng thái của một ca xử lý trong Hustly LiveOps.

- [1. Sơ đồ khối luồng logic](#1-sơ-đồ-khối-luồng-logic)
- [2. Sơ đồ tuần tự xử lý & kiểm soát AI](#2-sơ-đồ-tuần-tự-xử-lý--kiểm-soát-ai)
- [3. Sơ đồ máy trạng thái của một Ca](#3-sơ-đồ-máy-trạng-thái-của-một-ca)

---

## 1. Sơ đồ khối luồng logic

Trình bày theo chiều ngang (`flowchart LR`) qua 4 giai đoạn: **Tiếp nhận & AI Harness** → **BTC Operator** → **BTC Approver** → **Công bố & Đính chính**:

```mermaid
flowchart LR
    subgraph S1["1. Tiếp nhận & AI Harness"]
        direction TB
        A["Thí sinh gửi câu hỏi\n+ xác nhận công khai/giả lập"] --> B["Lưu Case (PENDING_VERIFICATION)\n+ Claim (UNVERIFIED) vào DB"]
        B --> C["Lấy RuleClause hiệu lực\nvà gọi Gemini AI"]
        C --> D{"AI trả JSON hợp lệ\nvà quote khớp nguyên văn DB?"}
        D -- "FAQ + VERIFIED\n+ 0 claims" --> ANS["ANSWERED\nTrả lời kèm trích dẫn"]
        D -- "UNVERIFIED / CONFLICTED\nhoặc AI lỗi" --> Q["Decision Queue\nChờ BTC xử lý"]
    end

    subgraph S2["2. BTC Operator"]
        direction TB
        V["Xác minh từng Claim\n(lưu Verification)"] --> P["Soạn Proposal\n(GRANT / DENY + điều khoản)"]
        P --> PB{"Kiểm proposalBlocker"}
        PB -- "Thiếu xác minh / GRANT còn UNVERIFIED\n/ CONFLICTED thiếu xử lý" --> BLK["Chặn HTTP 409\nBổ sung xác minh"]
        BLK --> V
        PB -- "Hợp lệ" --> PA["Lưu Proposal + Snapshot\n→ PENDING_APPROVAL"]
    end

    subgraph S3["3. BTC Approver"]
        direction TB
        AP["Xem hồ sơ & quyết định\n(Approver ≠ Proposer + có lý do)"] --> DEC{"Kết quả duyệt"}
        DEC -- "REJECT" --> REJ["Trả về\nPENDING_VERIFICATION"]
        DEC -- "APPROVE" --> APP["APPROVED\n(chưa công bố)"]
        APP --> PUB["Tích xác nhận &\nbấm Phát hành"]
    end

    subgraph S4["4. Công bố & Thông báo"]
        direction TB
        REV["Tạo PublishedRevision bất biến\n(DB Trigger chặn sửa/xóa)\n→ PUBLISHED"] --> OFF["Trang công khai\n/official/{caseId}"]
        REV --> DSC["Agent điều phối gửi Discord + Email\n(SENT / FAILED, retry ≤ 3)"]
        OFF --> COR{"Cần đính chính?"}
        COR -- "Operator mở đính chính" --> REV2["Quay lại bước xác minh\n(tạo Revision N+1)"]
    end

    Q --> V
    PA --> AP
    REJ -.-> Q
    PUB --> REV
    REV2 -.-> Q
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
