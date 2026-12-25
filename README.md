# Pisces Shop — F&B Management System

Hệ thống quản lý nhà hàng/quán ăn toàn diện: menu, bàn, đơn hàng, kho, công thức, bảng lương, SOP và dashboard phân tích.

## Mục lục

- [Tổng quan hệ thống](#tổng-quan-hệ-thống)
- [Kiến trúc](#kiến-trúc)
- [Yêu cầu hệ thống](#yêu-cầu-hệ-thống)
- [Cài đặt & Chạy](#cài-đặt--chạy)
  - [Docker Compose (macOS & Linux)](#docker-compose-macos--linux)
  - [Backend](#backend)
  - [Frontend](#frontend)
- [Biến môi trường](#biến-môi-trường)
- [Cơ sở dữ liệu](#cơ-sở-dữ-liệu)
- [Tạo tài khoản superadmin](#tạo-tài-khoản-superadmin)
- [Phân quyền người dùng](#phân-quyền-người-dùng)
- [Tính năng theo module](#tính-năng-theo-module)
- [API](#api)
- [Chạy test](#chạy-test)
- [Deploy production](#deploy-production)

---

## Tổng quan hệ thống

Pisces Shop là ứng dụng quản lý F&B (Food & Beverage) với giao diện web, hỗ trợ nhiều vai trò người dùng (superadmin, admin, manager, waiter, kitchen). Hệ thống gồm:

| Module | Chức năng |
|--------|-----------|
| **Dashboard** | KPI tổng quan, doanh thu, biểu đồ theo giờ, top món bán |
| **Menu** | Quản lý danh mục và món ăn (giá, thứ tự) |
| **Đơn hàng** | Đơn tại bàn và mang đi, sơ đồ bàn, thanh toán, giảm giá, hoàn tiền |
| **Bếp** | Đơn đang chờ và đang làm, giao từng món |
| **Tiền ca** | Mở/kết ca, tiền mặt và chuyển khoản dự kiến |
| **Kho** | Nhập/xuất nguyên liệu, theo dõi tồn kho, chi phí |
| **Công thức** | Liên kết món ăn với nguyên liệu kho, nguyên liệu thay thế, giá vốn |
| **Bảng lương** | Hồ sơ nhân viên, chấm công, tính lương |
| **Tài chính** | Doanh thu, chi phí, lãi lỗ theo tháng/năm |
| **SOP** | Quy trình chuẩn (Standard Operating Procedure), phân quyền đọc theo vai trò |
| **Người dùng** | Duyệt đăng ký, quản lý tài khoản |
| **Phân quyền** | Quản lý roles & permissions linh hoạt (RBAC) |

---

## Kiến trúc

```
pisces-shop/
├── app/                        # FastAPI backend
│   ├── core/                   # Config, DB, security, base model
│   │   ├── config.py           # Pydantic-settings singleton
│   │   ├── database.py         # Async SQLAlchemy engine
│   │   ├── security.py         # JWT auth, password hashing
│   │   ├── base_model.py       # Base với UUID PK, audit fields
│   │   ├── enums.py            # UserRole enum
│   │   ├── exceptions.py       # AppException → JSON error
│   │   ├── permissions.py      # Permission constants
│   │   └── request_context.py  # ContextVar per async request
│   ├── modules/                # Feature modules
│   │   ├── auth/               # Xác thực & người dùng
│   │   ├── menu/               # Danh mục & món ăn
│   │   ├── orders/             # Đơn hàng
│   │   ├── tables/             # Bàn
│   │   ├── inventory/          # Kho nguyên liệu
│   │   ├── recipes/            # Công thức
│   │   ├── payroll/            # Bảng lương
│   │   ├── cashier/            # Ca thu ngân, thanh toán, hoàn tiền
│   │   ├── financials/         # Lãi lỗ, chi phí
│   │   ├── suppliers/          # Nhà cung cấp
│   │   ├── about/              # Trang giới thiệu cho khách
│   │   ├── sop/                # Quy trình chuẩn
│   │   ├── dashboard/          # Thống kê
│   │   └── rbac/               # Phân quyền
│   └── main.py                 # App entrypoint, router mount
├── alembic/                    # DB migrations
├── Dockerfile                  # Multi-stage: build FE + image API
├── docker-compose.yml          # PostgreSQL + dịch vụ web (BE + FE đã build)
├── compose.env.example         # Mẫu biến môi trường cho Compose (sao chép → compose.env)
├── scripts/                    # Tiện ích CLI + docker-entrypoint + setup.sh
├── tests/                      # Test suite
│   ├── api/                    # API-level tests
│   ├── services/               # Service-level tests
│   └── unit/                   # Unit tests
└── frontend/                   # React frontend
    └── src/
        ├── api/                # Axios API clients
        ├── components/         # UI components dùng chung
        ├── features/           # Phần giao diện và logic riêng của từng trang
        ├── hooks/              # useAuth, ...
        ├── i18n/               # Đa ngôn ngữ (vi/en)
        ├── lib/                # Tiền, ngày giờ, số lượng, thông báo...
        └── pages/              # Trang ứng dụng (mỏng, ghép từ features/)
```

**Stack:**
- **Backend:** Python 3.11+ · FastAPI · SQLAlchemy 2.0 (Async) · Pydantic v2 · PostgreSQL · JWT
- **Frontend:** React 19 · Vite 8 · Tailwind CSS v4 · React Router v7 · TanStack Query v5 · Recharts

---

## Yêu cầu hệ thống

- Python **3.11+**
- Node.js **22.12+** (nên dùng 24)
- PostgreSQL **14+**

Chạy **toàn bộ stack bằng Docker** (không cần Python/Node trên máy host) — xem [Docker Compose](#docker-compose-macos--linux).

---

## Cài đặt & Chạy

### Docker Compose (macOS & Linux)

Một lệnh dựng **PostgreSQL**, **FastAPI** và **frontend đã build** (static trong `frontend/dist`, mở tại cổng 8002 — giống mục [Deploy production](#deploy-production)).

**Yêu cầu**

| Nền tảng | Cài đặt gợi ý |
|----------|----------------|
| **macOS** | [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) — bật app và đợi daemon sẵn sàng. |
| **Linux** (Debian/Ubuntu) | `sudo apt update && sudo apt install -y docker.io docker-compose-plugin` — sau đó `sudo systemctl enable --now docker` và thêm user vào nhóm `docker` nếu cần: `sudo usermod -aG docker "$USER"` (đăng xuất/đăng nhập lại). |

Cần **Docker Engine** và **Compose** (`docker compose`; một số máy còn có `docker-compose` — script `setup.sh` hỗ trợ cả hai).

**Chạy nhanh**

```bash
cd pisces-shop
./scripts/setup.sh
```

Script sẽ: kiểm tra Docker đang chạy, tạo `compose.env` từ `compose.env.example` nếu chưa có, rồi `docker compose up -d --build`.

- **Ứng dụng (UI + API cùng origin):** http://localhost:8002
- **Swagger:** http://localhost:8002/docs
- **PostgreSQL (host):** `localhost:5432` — user / password / database: `postgres` / `postgres` / `pisces_db`. Cổng này chỉ mở cho chính máy đó.

Đặt mật khẩu database khác bằng `POSTGRES_PASSWORD=...` trong file `.env` ở thư mục gốc **trước lần chạy đầu tiên**. Nếu database đã có dữ liệu, chạy thêm `ALTER USER postgres PASSWORD '...'` trong PostgreSQL.

**Lần đầu — tạo superadmin**

```bash
docker compose exec web python scripts/create_superadmin.py \
  --email admin@shop.com \
  --full_name "Admin" \
  --password "Admin1234"
```

**Thủ công (tương đương setup.sh)**

```bash
cp compose.env.example compose.env   # chỉnh SECRET_KEY trong compose.env
docker compose up -d --build
```

**Lệnh hữu ích**

```bash
docker compose logs -f web    # log API
docker compose down           # tắt container (giữ volume DB)
docker compose down -v        # tắt và xóa volume (mất dữ liệu DB trong Docker)
```

Container web tự chạy `alembic upgrade head` mỗi lần khởi động. Ảnh và video của trang giới thiệu nằm trong `data/about_media` và `data/about_site` — nhớ sao lưu cùng database.

Biến môi trường cho container web: file **`compose.env`** (không commit; mẫu là `compose.env.example`). `DATABASE_URL` được gán trong `docker-compose.yml` (host `db`), không cần sửa trừ khi bạn đổi stack.

---

### Backend

```bash
# 1. Clone và vào thư mục
git clone <repo-url>
cd pisces-shop

# 2. Tạo và kích hoạt virtual environment
python -m venv venv
source venv/bin/activate        # macOS/Linux
# hoặc: venv\Scripts\activate   # Windows

# 3. Cài dependencies
pip install -r requirements-dev.txt   # máy chủ production chỉ cần requirements.txt

# 4. Tạo file .env từ mẫu
cp .env.example .env
# Chỉnh sửa .env với thông tin database và secret key của bạn

# 5. Chạy migrations
alembic upgrade head

# 6. Tạo tài khoản superadmin (lần đầu)
PYTHONPATH=. venv/bin/python scripts/create_superadmin.py \
  --email admin@shop.com \
  --full_name "Admin" \
  --password "Admin1234"

# 7. Chạy server
PYTHONPATH=. venv/bin/uvicorn app.main:app --reload
```

Backend chạy tại: http://localhost:8000
API docs (Swagger): http://localhost:8000/docs

### Frontend

```bash
# Từ thư mục gốc
cd frontend

# Cài dependencies
npm install

# Chạy dev server
npm run dev
```

Frontend chạy tại: http://localhost:5173

> **Lưu ý:** Vite proxy tự động chuyển tiếp `/api/*` đến `http://localhost:8000` — không cần cấu hình CORS khi phát triển.

---

## Biến môi trường

Tạo file `.env` ở thư mục gốc (xem `.env.example`):

```env
# PostgreSQL connection string (asyncpg driver)
DATABASE_URL=postgresql+asyncpg://user:password@localhost:5432/pisces_db

# JWT signing secret — đặt chuỗi ngẫu nhiên dài, bảo mật
SECRET_KEY=change-me-to-a-long-random-string

# Chế độ debug
DEBUG=false

# Thời gian giữ đăng nhập (phút)
ACCESS_TOKEN_EXPIRE_MINUTES=240

# Tuỳ chọn: múi giờ của quán, dùng để tính ngày cho đơn hàng, báo cáo và SOP
SHOP_TIMEZONE=Asia/Ho_Chi_Minh
```

---

## Cơ sở dữ liệu

### Tạo database

```sql
-- Kết nối PostgreSQL
CREATE DATABASE pisces_db;
CREATE DATABASE pisces_test;  -- Chỉ cần cho test
```

### Chạy migrations

```bash
# Áp dụng tất cả migrations
alembic upgrade head

# Tạo migration mới sau khi thay đổi models
alembic revision --autogenerate -m "mô tả thay đổi"
alembic upgrade head
```

---

## Tạo tài khoản superadmin

Bước bắt buộc sau khi setup lần đầu:

```bash
PYTHONPATH=. venv/bin/python scripts/create_superadmin.py \
  --email admin@shop.com \
  --full_name "Tên Admin" \
  --password "MatKhau@123"
```

Tài khoản superadmin được tạo với `is_active=True`, `is_approved=True`, sẵn sàng đăng nhập ngay.

---

## Phân quyền người dùng

### Các vai trò (Roles)

| Vai trò | Mô tả |
|---------|-------|
| `superadmin` | Toàn quyền hệ thống, duyệt/từ chối đăng ký |
| `admin` | Quản lý toàn bộ nghiệp vụ |
| `manager` | Tương tự admin, quản lý vận hành |
| `waiter` | Phục vụ: tạo đơn, thanh toán, dọn bàn |
| `kitchen` | Nhà bếp: xem, bắt đầu và báo xong đơn |

### Luồng đăng ký

1. Nhân viên đăng ký tài khoản tại `/register`
2. Tài khoản ở trạng thái `is_approved=False` (chờ duyệt)
3. Superadmin vào trang **Người dùng** → duyệt hoặc từ chối
4. Sau khi duyệt, nhân viên mới có thể đăng nhập

### Permissions (RBAC)

Mỗi vai trò có tập hợp permissions cụ thể. Superadmin có thể tùy chỉnh qua trang `/roles`:

| Permission | Chức năng |
|-----------|-----------|
| `dashboard.view` | Xem dashboard |
| `menu.view` / `menu.edit` | Xem/sửa menu |
| `orders.view` / `orders.edit` | Xem/tạo/sửa đơn |
| `orders.start` | Màn hình bếp: bắt đầu làm và báo xong đơn |
| `tables.view` / `tables.edit` | Xem/quản lý bàn |
| `tables.pay` | Thu tiền (tại bàn và mang đi) |
| `cashier.view` / `cashier.manage` | Xem ca / mở và kết ca |
| `tables.clear` | Ghi nhận dọn bàn |
| `inventory.view` / `inventory.edit` | Xem/quản lý kho |
| `recipe.view` / `recipe.edit` | Xem/quản lý công thức |
| `payroll.view` / `payroll.edit` | Xem/quản lý bảng lương |
| `payroll.hours_submit` | Nhân viên nộp giờ làm |
| `payroll.hours_approve` | Duyệt giờ làm |
| `financials.view` / `financials.edit` | Xem/sửa tài chính |
| `sop.view` / `sop.edit` | Xem/soạn SOP |
| `sop.violation_review` | Duyệt báo cáo vi phạm SOP |
| `users.manage` | Quản lý người dùng |
| `roles.manage` | Quản lý phân quyền |

---

## Tính năng theo module

Hướng dẫn từng màn hình: [HUONG_DAN_SU_DUNG.md](HUONG_DAN_SU_DUNG.md) (tiếng Việt) và [docs/USER_GUIDE.md](docs/USER_GUIDE.md) (English). Các quy tắc nghiệp vụ cần biết khi sửa code:

### Đơn hàng, bàn và bếp (`/orders`, `/kitchen`)
- Trạng thái: `pending` → `in_progress` → `delivered` → `completed`; có thể huỷ trước khi hoàn thành.
- Kho được trừ **ngay khi tạo đơn**, tính lại khi sửa món và trả lại khi huỷ đơn. Mỗi dòng món lưu lại nguyên liệu đã dùng.
- Đơn chỉ thành `completed` khi đã thu tiền. Thu tiền cần có ca đang mở.
- Chỉ superadmin sửa hoặc huỷ được đơn đã thanh toán. Đơn đã thu tiền không bao giờ bị xoá.

### Tiền (`/cashier`, `/financials`, `/`)
- **Doanh thu** = `orders.paid_amount` theo ngày thu tiền, trừ các khoản hoàn theo ngày hoàn. "Ngày" luôn tính theo `SHOP_TIMEZONE`.
- **Hoàn tiền** là một dòng `payments` âm trong ca đang mở; khoản thu gốc giữ nguyên.

### Kho và công thức (`/inventory`, `/recipes`)
- Dòng nhập/xuất do đơn hàng tạo ra (`created_by = "system"`) không xoá tay được.
- Các dòng công thức cùng `substitute_group` là nguyên liệu thay thế nhau; `priority` nhỏ được dùng trước.

### Bảng lương (`/payroll`)
- Bảng lương: `draft` → `confirmed` → `paid`. Bản đã chốt giữ số tiền tại thời điểm chốt: khoản thưởng/trừ của tháng đó bị khoá, còn ca làm sửa sau đó không làm đổi bảng lương.

---

## API

Tài liệu API đầy đủ tại: **http://localhost:8000/docs** (Swagger UI)

Base URL: `http://localhost:8000/api/v1` (Docker: cổng 8002)

### Xác thực

```http
POST /api/v1/auth/token
Content-Type: application/x-www-form-urlencoded

username=admin@shop.com&password=Admin1234
```

Trình duyệt nhận phiên đăng nhập qua cookie `pisces_token` (HttpOnly, SameSite=Strict), nên JavaScript không đọc được token. `POST /auth/logout` xoá cookie.

Script và công cụ khác dùng `access_token` trong response:

```http
Authorization: Bearer eyJ...
```

Lỗi luôn có dạng `{"error": "...", "code": "..."}`. Giao diện dịch `code` qua khoá `errors.<code>`; `npm test` sẽ báo nếu một mã lỗi mới chưa có bản dịch.

### Các endpoint chính

| Method | Path | Mô tả |
|--------|------|-------|
| `POST` | `/auth/register` | Đăng ký tài khoản |
| `POST` | `/auth/token` | Đăng nhập |
| `POST` | `/auth/logout` | Đăng xuất |
| `GET` | `/auth/me` | Thông tin người dùng hiện tại |
| `GET` | `/auth/users` | Danh sách người dùng |
| `GET` | `/auth/pending` | Tài khoản chờ duyệt |
| `POST` | `/auth/approve/{id}` | Duyệt tài khoản |
| `POST` | `/auth/reject/{id}` | Từ chối tài khoản |
| `GET` | `/menu/categories` | Danh sách danh mục |
| `POST` | `/menu/categories` | Tạo danh mục |
| `GET` | `/menu/items` | Danh sách món ăn |
| `POST` | `/menu/items` | Tạo món ăn |
| `GET` | `/orders` | Danh sách đơn hàng |
| `POST` | `/orders` | Tạo đơn hàng |
| `PATCH` | `/orders/{id}/status` | Cập nhật trạng thái, huỷ và hoàn tiền |
| `GET` | `/tables` | Danh sách bàn + trạng thái |
| `PATCH` | `/tables/{id}/pay` | Thanh toán bàn |
| `PATCH` | `/tables/{id}/clear` | Ghi nhận dọn bàn |
| `GET` | `/inventory/items` | Danh sách nguyên liệu |
| `GET` | `/dashboard/summary` | KPI tổng quan |
| `GET` | `/health` | Health check |

---

## Chạy test

```bash
# Backend — cần database pisces_test (test tự tạo và xoá bảng trong đó)
docker compose exec db createdb -U postgres pisces_test     # chỉ lần đầu
venv/bin/python -m pytest -q
venv/bin/python -m pytest tests/api/test_auth_api.py -v     # một file
venv/bin/ruff check .

# Frontend
cd frontend
npm run lint
npm test
npm run build
```

Dùng PostgreSQL khác bằng biến `TEST_DATABASE_URL`. Dữ liệu không còn lại giữa các test. GitHub Actions (`.github/workflows/ci.yml`) chạy tất cả các lệnh trên, và chạy migrations trên database trống.

---

## Deploy production

### Build frontend

```bash
cd frontend
npm run build
# Output: frontend/dist/
```

### Chạy backend (production)

```bash
# Backend tự phục vụ frontend static files từ frontend/dist/
PYTHONPATH=. venv/bin/uvicorn app.main:app \
  --host 0.0.0.0 \
  --port 8000
```

Chạy **một** worker là đủ cho một quán. Bộ đếm chống dò mật khẩu nằm trong bộ nhớ của từng worker, nên thêm worker sẽ nới lỏng giới hạn này; muốn nhiều worker thì chuyển `app/core/rate_limit.py` sang Redis hoặc PostgreSQL trước.

Cách phục vụ SPA + API trên một cổng này trùng với image **`Dockerfile`** dùng trong [Docker Compose](#docker-compose-macos--linux) (build `frontend/dist` rồi chạy uvicorn; production cần đặt `SECRET_KEY` mạnh trong `compose.env` hoặc biến môi trường orchestrator).

> **Lưu ý:** CORS production được cấu hình cho `https://pisces-shop.online`. Nếu deploy lên domain khác, cập nhật `origins` trong `app/main.py`.

### Checklist production

- [ ] Tạo `SECRET_KEY` ngẫu nhiên dài (≥32 ký tự)
- [ ] Đặt `DEBUG=false`
- [ ] Dùng HTTPS (cookie đăng nhập chỉ có cờ `Secure` khi đi qua HTTPS)
- [ ] Đặt `ACCESS_TOKEN_EXPIRE_MINUTES` phù hợp
- [ ] Backup database định kỳ
- [ ] Chạy `alembic upgrade head` trước khi deploy phiên bản mới

---

## Đa ngôn ngữ

Hệ thống hỗ trợ **Tiếng Việt** (mặc định) và **English**. Người dùng chuyển ngôn ngữ qua nút EN/VI ở cuối sidebar.

Locale files: `frontend/src/i18n/locales/vi.js` và `en.js`.
