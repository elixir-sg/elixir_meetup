# Elixir.SaiGon Meetup

Trang giới thiệu và đăng kí meetup Elixir.SaiGon. Đây là website tĩnh (HTML + Tailwind + JS thuần), deploy lên GitHub Pages tại **https://elixir.upulse.io**.
Khi người dùng nhập email, trang gửi email đó tới một **Google Apps Script Web App**. Script thêm email làm khách mời vào sự kiện trong Google Calendar của bạn, sau đó Google tự gửi lời mời.

```
site/                 ← toàn bộ nội dung được deploy
  index.html          ← trang chủ
  event-14.html       ← chi tiết Meetup #14
  assets/config.js    ← ⚙️ URL Apps Script + thông tin sự kiện
  assets/app.js       ← modal đăng kí, menu mobile, trạng thái "đã kết thúc"
  CNAME               ← elixir.upulse.io
src/input.css         ← Tailwind entry
apps-script/          ← mã nguồn Apps Script (copy vào script.google.com)
```

## Chạy local

```bash
npm install
npm run build        # hoặc: npm run dev (watch)
npm run serve        # http://localhost:4173
```

Có thể thử giao diện các trạng thái mà không cần backend bằng cách thêm query `?mock=added`, `?mock=already`, `?mock=closed` hoặc `?mock=error` vào URL.

---

## 1. Deploy Apps Script (backend đăng kí)

> Thực hiện bằng **tài khoản Google sở hữu calendar** có sự kiện Meetup #14.

1. Vào https://script.google.com → **New project**. Đặt tên, ví dụ `elixir-saigon-registration`.
2. **Project Settings** (⚙️) → bật **Show "appsscript.json" manifest file in editor**.
3. Trong Editor:
   - Mở `appsscript.json`, thay toàn bộ nội dung bằng file [apps-script/appsscript.json](apps-script/appsscript.json).
   - Mở `Code.gs`, thay toàn bộ nội dung bằng file [apps-script/Code.gs](apps-script/Code.gs).
   - Bấm 💾 Save.
4. **Lấy `CALENDAR_ID` và `EVENT_ID`:**
   - Chọn function `listUpcomingEvents` trên thanh công cụ → **Run**. Lần đầu chạy, Google sẽ hỏi quyền: chọn **Review permissions** → chọn tài khoản → *Advanced* → *Go to … (unsafe)* → **Allow**. Cảnh báo này xuất hiện vì script do chính bạn viết.
   - Hàm này sẽ quét toàn bộ các calendar mà tài khoản đang chạy có quyền sở hữu/chỉnh sửa (bao gồm cả calendar phụ dạng `...@group.calendar.google.com`). Trong **Execution log**, kiểm tra đúng dòng `Account:` là tài khoản sở hữu calendar, tìm sự kiện Meetup #14 rồi copy cả `CALENDAR_ID` (nếu không phải `primary`) và `EVENT_ID`.
   - Dán hai giá trị đó vào `CONFIG.CALENDAR_ID` và `CONFIG.EVENT_ID` trong `Code.gs`. Bấm Save.
5. Chọn function `checkSetup` → **Run**. Log phải hiện `OK: "…" … Guest list is now hidden.`
6. **Deploy → New deployment**:
   - Select type ⚙️ → **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - **Deploy**, rồi copy **Web app URL** (dạng `https://script.google.com/macros/s/…/exec`).
7. Kiểm tra: mở URL đó trên trình duyệt. Kết quả đúng là `{"ok":true,"service":"elixir-saigon-registration",…}`.
8. **Gửi lại cho mình URL `/exec` này.** Mình sẽ dán nó vào `site/assets/config.js` → `endpoint`. Bạn cũng có thể tự sửa file này.

> [!NOTE]
> Nếu sau này bạn sửa `Code.gs`, hãy dùng **Deploy → Manage deployments → ✏️ Edit → Version: New version** để URL giữ nguyên. Nếu tạo "New deployment", bạn sẽ nhận URL mới.

**Hành vi của script:**
- Email đã có trong danh sách → trả `already`, không thêm lần hai.
- Sau 20:30 ngày 16/12/2026 → trả `closed`.
- Tắt quyền "khách xem danh sách khách" và quyền "khách mời thêm người khác".
- Chống spam: honeypot, validate email, cache mỗi email trong 6 giờ, tối đa 30 lượt ghi/phút.

---

## 2. Deploy website lên GitHub Pages

1. Tạo repo dưới organization `elixir-sg`, ví dụ `elixir-sg/elixir_meetup` (để **Public**; GitHub Pages miễn phí yêu cầu repo public).
2. Push code:
   ```bash
   git add -A && git commit -m "Elixir.SaiGon meetup site"
   git remote add origin git@github.com:elixir-sg/elixir_meetup.git
   git push -u origin main
   ```
3. Vào repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**. Workflow [.github/workflows/deploy.yml](.github/workflows/deploy.yml) sẽ tự build và deploy mỗi khi push lên `main`.
4. Cũng trong **Settings → Pages → Custom domain**: nhập `elixir.upulse.io` → Save. Sau khi DNS đã trỏ đúng (bước 3), bật **Enforce HTTPS**.

## 3. Trỏ DNS trên AWS Route 53

Vào Route 53 → **Hosted zones → upulse.io → Create record**:

| Record name | Type  | Value                 | TTL |
|-------------|-------|-----------------------|-----|
| `elixir`    | CNAME | `elixir-sg.github.io` | 300 |

> Value là `<org>.github.io` (`elixir-sg.github.io`), **không** kèm tên repo.

**Khuyến nghị (chống chiếm subdomain):** vào **Organization `elixir-sg` → Settings → Pages → Add a domain** (`https://github.com/organizations/elixir-sg/settings/pages`) → nhập `upulse.io`. GitHub sẽ cung cấp một bản ghi TXT dạng `_github-pages-challenge-elixir-sg.upulse.io` với một giá trị riêng. Tạo bản ghi TXT đó trên Route 53, rồi bấm **Verify**.

Kiểm tra DNS:
```bash
dig +short elixir.upulse.io      # → elixir-sg.github.io. + các IP 185.199.108-111.153
```
Chứng chỉ HTTPS thường được cấp trong vài phút đến tối đa 1 giờ sau khi DNS đã đúng.

---

## Cập nhật nội dung

- Thông tin sự kiện cho modal, link "Thêm vào Google Calendar" và thời điểm khóa đăng kí: [site/assets/config.js](site/assets/config.js).
- Nội dung hiển thị trên trang: sửa trực tiếp `site/index.html` và `site/event-14.html`.
- Nếu đổi giờ kết thúc, sửa cả `CONFIG.CLOSE_AT` trong Apps Script.
