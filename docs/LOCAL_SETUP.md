# Chạy local và cấu hình dịch vụ

[Về README](../README.md) · [Demo từng bước](DEMO.md) · [Deploy](DEPLOYMENT.md)

Các lệnh dưới đây hỗ trợ **Linux/macOS (bash)** và **Windows (PowerShell)**, chạy tại thư mục dự án chứa `package.json`. Cần Node.js 22.3 trở lên (phù hợp thư viện đọc PDF), npm và Docker hoặc một Postgres có thể kết nối.

## 0. Chạy nhanh bằng Docker Compose (khuyên dùng)

Cách nhanh nhất để dựng đủ Postgres + migrate + seed + ứng dụng web trong Docker:

```bash
cp .env.example .env.local
npm run demo:accounts

docker compose up -d postgres
docker compose --profile tools run --rm migrate
docker compose up --build -d app

curl http://localhost:3000/api/health
```

> Lưu ý: Các giá trị fallback trong `docker-compose.yml` chỉ dành cho local dev. Khi có `GEMINI_API_KEY`, `GEMINI_MODEL`, `DISCORD_WEBHOOK_URL`, điền vào `.env.local` rồi chạy `docker compose up -d --force-recreate app`.

---

Dùng checkout của nhánh có mã demo, gồm `src/`, `drizzle/`, `scripts/` và `package-lock.json`. Không sao chép env hoặc file tài khoản vào repository public.

## 1. Máy hiện tại đã có cấu hình

Không tạo lại DB hoặc mật khẩu. Kiểm tra và chạy:

```powershell
docker start hustly-postgres
docker exec hustly-postgres pg_isready -U hustly -d hustly
npm ci
npm run dev -- --hostname localhost --port 3000
```

Kết quả DB mong đợi: `accepting connections`. Kết quả web: `Ready` và URL `http://localhost:3000`. Giữ terminal server chạy, mở terminal khác cho lệnh kiểm tra. Nếu server đã chạy thì dùng phiên hiện tại; không chạy hai server cùng cổng.

Thông tin hiện có: container `hustly-postgres`, DB/user `hustly`, cổng host `127.0.0.1:5433`, volume `hustly-postgres-data`. Đừng xóa container/volume để sửa một lỗi kết nối.

## 2. Máy mới: cài dependencies và tạo env

```powershell
npm ci
if (-not (Test-Path -LiteralPath .env.local)) {
  Copy-Item -LiteralPath .env.example -Destination .env.local
}
```

Mở `.env.local` trong editor riêng. File đã tồn tại thì giữ nguyên và chỉ điền biến còn thiếu. Không dán nội dung env vào issue, README hoặc ảnh demo.

| Biến | Điền gì? |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối DB local hoặc DB phát triển riêng. Ví dụ cấu trúc: `postgresql://hustly:YOUR_URL_ENCODED_PASSWORD@127.0.0.1:5433/hustly`. |
| `GEMINI_API_KEY` | Key Gemini do bạn tạo trong Google AI Studio; chỉ dùng dữ liệu công khai/giả lập. |
| `GEMINI_MODEL` | Model có quyền truy cập/quota cho key. Bản demo đã kiểm chứng `gemini-3.5-flash-lite`; tính khả dụng phụ thuộc project. |
| `DISCORD_WEBHOOK_URL` | Webhook của kênh text thử nghiệm trên Discord, dạng `https://discord.com/api/webhooks/ID/TOKEN`. |
| `RESEND_API_KEY` | *(Tùy chọn)* API key từ [Resend](https://resend.com/api-keys) (dạng `re_...`) cho Agent điều phối tự gửi email thông báo khi Approver phát hành. |
| `EMAIL_FROM` | *(Tùy chọn)* Địa chỉ người gửi; mặc định `Hustly LiveOps Demo <onboarding@resend.dev>` để test ngay không cần xác minh domain. |
| `EMAIL_NOTIFY_TO` | *(Tùy chọn)* Danh sách email test nhận thông báo quyết định (cách nhau bởi dấu phẩy); chỉ dùng email nội bộ của đội thi. |
| `EMAIL_BTC_TO` | *(Tùy chọn)* Danh sách email BTC nhận báo cáo thống kê từ Monitor Harness (`/monitor`); mặc định dùng lại `EMAIL_NOTIFY_TO` nếu để trống. |
| `SESSION_SECRET` | Chuỗi ngẫu nhiên ít nhất 32 ký tự, giữ riêng cho môi trường này. |
| `APP_URL` | `http://localhost:3000` khi chạy dev. Chỉ origin, không có đường dẫn/query/credential. |
| `DEMO_PARTICIPANT_PASSWORD_HASH` | Để trống khi setup mới; script tạo tài khoản điền tự động. |
| `DEMO_OPERATOR_PASSWORD_HASH` | Như trên. |
| `DEMO_APPROVER_PASSWORD_HASH` | Như trên. |

Trong URL DB, ký tự đặc biệt của mật khẩu phải URL-encode. Giá trị env chứa dấu `#` nên đặt trong dấu nháy. Không tự đổi hash nếu đang dùng tài khoản có sẵn.

Chưa có Gemini thì vẫn chạy được luồng con người: câu hỏi được lưu UNVERIFIED, không có kết quả AI thành công. Chưa có Discord thì vẫn phát hành được, nhưng trạng thái gửi sẽ FAILED. Để demo toàn bộ luồng phải cấu hình cả hai.

## 3. Tạo Postgres local nếu chưa có

Nếu `hustly-postgres` đã tồn tại, quay lại bước 1. Nếu dùng Postgres khác, bỏ qua Docker và điền DATABASE_URL tương ứng.

Trên máy mới, tạo file riêng `.env.postgres.local` trong editor, điền ba biến: `POSTGRES_USER=hustly`, `POSTGRES_DB=hustly`, và `POSTGRES_PASSWORD` là mật khẩu ngẫu nhiên bạn chọn. Tên file này đã được mẫu `.env*` trong `.gitignore` bỏ qua. Không đặt mật khẩu thật trong lệnh terminal.

```powershell
docker run --detach --name hustly-postgres `
  --env-file .env.postgres.local `
  --publish 127.0.0.1:5433:5432 `
  --volume hustly-postgres-data:/var/lib/postgresql/data `
  postgres:16

docker exec hustly-postgres pg_isready -U hustly -d hustly
```

Nếu `pg_isready` chưa sẵn sàng thì đợi khởi tạo xong và chạy lại lệnh kiểm tra. DATABASE_URL ở bước 2 phải dùng đúng mật khẩu, user, DB và cổng 5433 này. Volume giữ dữ liệu qua những lần khởi động lại.

## 4. Migrate, seed và tạo tài khoản

Chỉ chạy sau khi DATABASE_URL trỏ đúng DB dành cho môi trường phát triển:

```powershell
npm run db:migrate
npm run db:seed
npm run demo:accounts
```

Kết quả mong đợi:

- Migrate báo `Migrations applied`, tạo schema và trigger bất biến revision.
- Seed thêm ba user và bảy điều khoản mẫu, không xóa dữ liệu đã có.
- Script tài khoản tạo ba mật khẩu ngẫu nhiên, ghi hash vào `.env.local`, mật khẩu vào `demo-accounts.local.md`; không in mật khẩu ra terminal.

Chạy lại script tài khoản khi đủ ba hash sẽ giữ nguyên mật khẩu. Nếu chỉ có một phần hash hoặc file tài khoản đã tồn tại mà thiếu hash, script dừng để tránh ghi đè. Không tự xóa env/file tài khoản để vượt lỗi. Nếu file mật khẩu mất, hash không thể dùng để khôi phục mật khẩu; cần quy trình cấp lại riêng có sự đồng ý của chủ tài khoản.

Tài khoản tạo trên máy mới chỉ áp dụng local, không tự thay thông tin đăng nhập Vercel.

## 5. Chạy và demo

```powershell
npm run dev -- --hostname localhost --port 3000
```

Mở [localhost:3000](http://localhost:3000), đăng nhập bằng file tài khoản và làm theo [DEMO.md](DEMO.md). Khi sửa `.env.local`, dừng đúng phiên server bằng Ctrl+C và chạy lại để nạp cấu hình.

Production yêu cầu APP_URL HTTPS để gửi Discord; demo localhost dùng chế độ dev. Local và public có DB riêng.

## 6. Lỗi thường gặp

| Hiện tượng | Kiểm tra và xử lý |
|---|---|
| `EADDRINUSE` ở cổng 3000 | Có server khác đang chạy. Dùng phiên đó hoặc dừng đúng tiến trình của dự án rồi khởi động lại. |
| Báo chưa tải được dữ liệu/503 | Kiểm tra Docker, `pg_isready`, DATABASE_URL, sau đó migrate/seed. Có thể kiểm tra nhanh bằng `GET /api/health` (trả `database: "ok"` khi DB sẵn sàng; chưa gọi thử Gemini/Discord). |
| Đăng nhập sai mật khẩu | Dùng file tài khoản đúng máy/môi trường, kiểm tra đủ ba hash, khởi động lại server sau khi tạo hash. |
| Đăng nhập sai portal/đổi vai tự quay lại | Mở link đúng role; đăng xuất hoặc dùng profile khác. Role không đổi theo URL. |
| AI chưa sẵn sàng, không có citation | Kiểm tra key/model/quota ở dịch vụ Gemini. Ca đã lưu; tiếp tục xử lý thủ công thay vì gửi lặp. |
| Form đề xuất bị khóa | Từng lời khai phải có bản ghi xác minh. GRANT còn yêu cầu không có bằng chứng UNVERIFIED; CONFLICTED cần cách xử lý mâu thuẫn. |
| Discord `DISCORD_NOT_CONFIGURED`/`DISCORD_WEBHOOK_INVALID` | Kiểm tra biến webhook ở đúng môi trường. Dùng HTTPS `discord.com`, đúng cấu trúc path. Bản này không có UI cấu hình forum/thread; dùng kênh text cho demo. |
| Discord HTTP 401/403/404 | Kiểm tra webhook còn hiệu lực và thuộc đúng kênh; không chia sẻ token để nhờ kiểm tra. |
| Discord 429/timeout/network error | Chờ hoặc khắc phục dịch vụ, retry bằng Approver trong giới hạn ba lượt; revision vẫn công khai. |
| Discord SENT nhưng không thấy tin | Kiểm tra đúng server/kênh chứa webhook. SENT không chứng minh bạn đang nhìn đúng kênh. |
| Link Discord vẫn là localhost | Đó có thể là tin local hoặc tin cũ. Bản public phải có APP_URL HTTPS public và redeploy sau khi sửa env. Tin cũ không được sửa tự động. |

Local và public có DB khác nhau. Khởi động local không cập nhật bản deploy; sửa env local không tự đổi Vercel env.
