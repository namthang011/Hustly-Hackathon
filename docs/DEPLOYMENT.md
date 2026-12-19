# Deploy, kiểm thử và chuẩn bị push

[Về README](../README.md) · [Cài local](LOCAL_SETUP.md) · [Demo](DEMO.md) · [Báo cáo](testing/README.md)

## Môi trường

Bản public: https://hustly-liveops-demo.vercel.app. Vercel project `hustly-liveops-demo`, scope `thangnguyens-projects-17556ab7`; Neon `hustly-liveops-demo-db`, region Singapore (`sin1`). Xem [deployment](testing/public-browser-steps/deployment.json) và [DB setup](testing/public-browser-steps/database-setup.json).

Local dùng `.env.local`; production dùng Vercel env. `.env.production.local` chỉ là bản riêng trên máy để kiểm tra có chủ đích. Deploy hiện dùng CLI từ checkout, không tự cập nhật khi push GitHub.

## Cấu hình và deploy

Cài Vercel CLI và đăng nhập tài khoản có quyền project (`vercel login` nếu cần):

```powershell
vercel whoami
vercel link --yes --project hustly-liveops-demo --scope thangnguyens-projects-17556ab7
```

Production cần các biến trong [bảng cấu hình local](LOCAL_SETUP.md#2-máy-mới-cài-dependencies-và-tạo-env), với khác biệt:

- `DATABASE_URL`: Neon pooled cho runtime, không dùng URL Docker.
- `APP_URL`: `https://hustly-liveops-demo.vercel.app`.
- `SESSION_SECRET`: secret riêng production; giữ bộ ba hash tài khoản production đang dùng.
- Key, webhook, hash và session đặt ở dạng sensitive; không đưa vào source/đối số lệnh.

Ví dụ cập nhật bằng prompt tương tác:

```powershell
vercel env add GEMINI_API_KEY production --force --sensitive
vercel env add APP_URL production --force
```

Redeploy sau khi đổi env. APP_URL chỉ đổi link của tin mới, không sửa tin Discord cũ. Nếu thiết lập hạ tầng mới, tạo Neon Free và kết nối đúng project; không ghi đè `.env.local` bằng env cloud. Sensitive env có thể không pull lại đầy đủ.

Migration không tự chạy khi build. Khi thực sự cần, tạo `.env.migration.local` với DATABASE_URL **direct/unpooled** của đúng DB rồi chạy:

```powershell
node --env-file=.env.migration.local --import tsx scripts/db/migrate.ts
node --env-file=.env.migration.local --import tsx scripts/db/seed.ts
```

Không reset DB khi cập nhật. Giữ cấu hình external/tracing PDF worker và native assets trong `next.config.ts` để preview PDF hoạt động trên Vercel.

```powershell
npm test
npm run typecheck
npm run lint
npm run build
npm run check:push
vercel deploy --prod --yes --scope thangnguyens-projects-17556ab7
```

Chờ READY và alias production. Kiểm tra trang mở được khi chưa đăng nhập Vercel; có thể gọi `/api/health` để kiểm tra DB (`database: "ok"`), còn Gemini/Discord cần kiểm tra theo luồng thực tế.

## Kiểm thử & CI/CD

GitHub Actions (`.github/workflows/ci.yml`) tự chạy `typecheck`, `lint`, `test`, `check:push`, `build` và job smoke test với `postgres:16` cho nhánh `main` và `develop_function`.

Sau khi chạy local và có file tài khoản:

```powershell
node scripts/checks/check-role-portals.mjs
node scripts/checks/check-step-screens.mjs
npm run benchmark:adversarial -- --dry-run
```

Hai script chỉ kiểm tra đăng nhập, quyền và màn hình có sẵn. Nếu chưa có ca công bố, kiểm tra public ghi rõ bỏ qua; không tự tạo ca.

Browser scripts cần Windows/Edge tại `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe` và Playwright Core cài ngoài repo:

```powershell
npm install --prefix "$env:TEMP/hustly-browser-check" --no-save --no-package-lock playwright-core
$env:DEMO_BASE_URL = 'https://hustly-liveops-demo.vercel.app'
node scripts/checks/check-browser-navigation.mjs 170b61ea-ef8f-4222-976d-ad7da8d0107e
Remove-Item Env:DEMO_BASE_URL
```

Thay UUID bằng ca thật ở môi trường đang kiểm tra. Mặc định browser scripts dùng localhost; mật khẩu đọc từ `demo-accounts.local.md`, phải khớp môi trường. Kiểm tra viewport không thay thế điện thoại vật lý.

| Lệnh | Tác động |
|---|---|
| `node scripts/checks/check-browser-steps.mjs --confirm-discord` | Tạo ca, gọi AI, xác minh/duyệt/phát hành, gửi một tin Discord thật; dùng DEMO_BASE_URL nếu chạy public |
| `node scripts/checks/check-rule-import.mjs` | Thêm hai điều giả lập, tạo câu hỏi gọi Gemini; dùng DEMO_BASE_URL nếu chạy public |
| `node scripts/checks/check-booklet.mjs --confirm-import` | Kiểm tra/nạp booklet và gọi AI cho sáu câu trên public; cần PDF gốc local |
| `node scripts/checks/check-public-demo.mjs` | Audit read-only theo report public mới nhất; cần `.env.production.local` với DATABASE_URL/APP_URL và tài khoản đúng |
| `npm run benchmark:adversarial -- --run` | Chạy bộ Benchmark 10 câu adversarial trên `DEMO_BASE_URL` (mặc định localhost), ghi kết quả JSON vào `docs/testing/` |

Booklet mặc định đọc `.local-reference/HACK@HUSTLY-Booklet.pdf`; máy khác đặt `BOOKLET_PATH` tới file do BTC cấp. Đọc report trước khi chạy lại thao tác tạo dữ liệu hoặc gửi tin để tránh lặp.

Discord SENT xác nhận phản hồi webhook/DB, chưa phải kiểm chứng lại message body. Luồng public đã kiểm GRANT/revision 1; nhánh từ chối/revision 2/retry có báo cáo local riêng. Xem [chỉ mục bằng chứng](testing/README.md) và [smoke test 6/6 cùng các lượt lỗi](testing/booklet/RESULTS.md).

## Chuẩn bị commit/push

```powershell
npm run check:push
git diff --check
git status --short
```

`check:push` quét file dự kiến đưa vào Git với secret có trên máy và các mẫu phổ biến, có đọc PDF; báo cáo ở [push-readiness.json](testing/push-readiness.json). Script không stage/push và không chứng nhận mọi secret hoặc lịch sử Git đều sạch.

Giữ source, migrations, tests/fixtures, scripts còn dùng, tài liệu, báo cáo và `package-lock.json`. `.gitignore` giữ env, mật khẩu demo, build/cache, `.vercel/`, `.local-archive/` và `.local-reference/` ở local. `.vercelignore` loại tài liệu/test/script/PDF và các file riêng khỏi gói deploy.

Booklet gốc có credential BTC đã được chuyển khỏi cây mã hiện tại, nhưng từng được Git track. Commit xóa file **không xóa nội dung trong lịch sử cũ**; việc xử lý credential/lịch sử cần quyết định riêng của chủ repo.

Chọn file stage sau khi đọc status; không force-add file riêng hoặc dùng `git add .` khi chưa rà danh sách. Đưa cả thay đổi xóa booklet root vào commit dự kiến, rồi đọc staged diff:

```powershell
git add -u -- HACK@HUSTLY-Booklet.pdf
git diff --cached --stat
git diff --cached --check
```

Commit/push là bước riêng khi chủ dự án yêu cầu. Không dùng `--no-verify`.
