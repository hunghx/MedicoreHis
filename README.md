# MediCore HIS — Hệ thống Quản lý Phòng khám Ngoại trú & Bệnh án Điện tử

**MediCore HIS** là hệ thống quản lý phòng khám ngoại trú tích hợp đầy đủ quy trình: tiếp đón & hàng đợi phòng khám, đặt lịch hẹn chống trùng, lịch trực & nghỉ phép bác sĩ, hồ sơ bệnh nhân (PAM), bệnh án ngoại trú & kê đơn thuốc điện tử (EMR), phân quyền RBAC chặt chẽ và bảo mật phiên đăng nhập bằng JWT + Redis Token Blacklist.

> 📖 **Xem hướng dẫn sử dụng chi tiết theo từng vai trò tại:** [docs/HUONG_DAN_SU_DUNG.md](docs/HUONG_DAN_SU_DUNG.md)

---

## 1. Công nghệ sử dụng

| Tầng | Công nghệ |
|------|-----------|
| **Frontend** | React 19, TypeScript, Vite 7, Tailwind CSS v4, Lucide Icons, Nginx |
| **Backend** | Java JDK 17, Spring Boot 4, Spring Security, Spring Data JPA, Spring Data Redis, JJWT 0.12.6, Gradle |
| **Cơ sở dữ liệu** | MySQL 8.4 (`utf8mb4_unicode_ci`) |
| **Cache & Token Store** | Redis 7 Alpine (Refresh Token rotation, Access/Refresh Blacklist, RBAC Cache, Auto GC) |
| **Triển khai** | Docker & Docker Compose |

---

## 2. Cấu trúc thư mục

```text
├── apps/                       # Frontend (React + Vite + Nginx)
├── backend/                    # Backend (Spring Boot 4 + JDK 17 + Gradle)
├── database/
│   └── medicore_his_mysql.sql  # Schema & dữ liệu mẫu MySQL (kèm 26 loại thuốc, lịch trực mẫu)
├── docs/
│   ├── HUONG_DAN_SU_DUNG.md    # Hướng dẫn sử dụng chi tiết theo vai trò
│   ├── SRS_MediCore_HIS.md     # Tài liệu đặc tả yêu cầu phần mềm (SRS)
│   ├── TASK_BREAKDOWN.md       # Phân rã công việc theo Epic/Task
│   ├── DESIGN_KHAM_BENH_DON_THUOC.md
│   └── DESIGN_LICH_LAM_VIEC_BAC_SI.md
├── docker-compose.yml          # Khởi chạy toàn bộ MySQL + Redis + Backend + Frontend
└── .env.example                # Mẫu biến môi trường
```

---

## 3. Khởi chạy nhanh với Docker Compose

### Yêu cầu
- Đã cài đặt **Docker Desktop** (hoặc Docker Engine + Docker Compose v2).

### Các bước chạy

```bash
# 1. Sao chép file cấu hình môi trường (tùy chọn, đã có giá trị mặc định)
cp .env.example .env

# 2. Build và khởi chạy toàn bộ 4 dịch vụ (mysql, redis, backend, frontend)
docker compose up -d --build
```

Sau khi các container ở trạng thái `healthy`/`running`, truy cập:

- **Frontend (Web App):** http://localhost:5173
- **Backend API:** http://localhost:8080/api
- **Health Check:** http://localhost:8080/api/health
- **MySQL:** `localhost:3306` (`DB`: `medicore_his`, `User`: `medicore`, `Pass`: `medicore123`)
- **Redis:** `localhost:6379`

> **Lưu ý về dữ liệu mẫu SQL:** File `database/medicore_his_mysql.sql` chỉ tự chạy ở lần đầu tiên khi volume `mysql_data` còn trống. Nếu muốn nạp lại schema & dữ liệu mẫu từ đầu (**sẽ xóa dữ liệu hiện có**):
> ```bash
> docker compose down -v
> docker compose up -d --build
> ```

---

## 4. Tài khoản demo

| Tài khoản | Mật khẩu | Vai trò | Quyền chính |
|-----------|----------|---------|-------------|
| `admin` | `Admin@123` | Quản trị viên (`ADMIN`) | Quản lý tài khoản, ma trận RBAC, xem Audit Log, quản lý/thu gom token Redis |
| `manager` | `Manager@123` | Quản lý phòng khám (`MANAGER`) | Quản lý phòng khám, lịch trực & duyệt đơn nghỉ bác sĩ, mở khóa ngoại lệ EMR, xem Audit Log |
| `bs_huy` | `Doctor@123` | Bác sĩ (`DOCTOR`) | Xem lịch hẹn & bệnh nhân **của mình**, khám bệnh, chẩn đoán ICD-10, kê đơn, Sign-off/Addendum, xin nghỉ phép |
| `receptionist` | `Recep@123` | Lễ tân (`RECEPTIONIST`) | Tiếp đón, tạo hồ sơ BN, Check-in cấp STT, đặt lịch hẹn (bị chặn tuyệt đối quyền EMR/PHI) |
| `nurse` | `Nurse@123` | Điều dưỡng (`NURSE`) | Xem hàng đợi (chỉ đọc), nhập sinh hiệu, xem bệnh án & đơn thuốc |
| `pharmacist` | `Pharma@123` | Dược sĩ (`PHARMACIST`) | Tra cứu thông tin BN cơ bản và đơn thuốc |

---

## 5. Tính năng bảo mật & Quản lý phiên (Redis)

- **Chống brute-force:** khóa tài khoản sau **5 lần** nhập sai mật khẩu liên tiếp; chỉ Admin mở khóa được.
- **JWT Access Token (15 phút) + Refresh Token (7 ngày):** tự động làm mới token khi gặp `401` mà không làm mất đăng nhập khi F5.
- **Redis Token Blacklist:**
  - Khi **đăng xuất**, cả Access Token (theo `jti`, TTL = thời gian còn lại) và Refresh Token (băm SHA-256) đều được đưa vào blacklist trên Redis. Token cũ sẽ bị từ chối ngay (`401 Unauthorized`).
  - Khi **làm mới token (rotation)**, refresh token cũ được đưa vào blacklist; nếu phát hiện dùng lại token đã `ROTATED`, hệ thống tự động thu hồi toàn bộ phiên của user đó.
- **Thu gom token tự động (Garbage Collection):** tác vụ `@Scheduled` chạy mỗi **5 phút** dọn các tham chiếu token đã hết hạn và set rỗng trong Redis.
- **Phân quyền chặt chẽ hai lớp (Frontend + Backend):**
  - Bác sĩ chỉ truy cập được lịch hẹn và bệnh nhân được phân công cho mình (`403 Forbidden` nếu truy cập chéo).
  - Lễ tân và Trợ lý hành chính bị khóa cứng không bao giờ được cấp quyền dữ liệu y khoa (PHI/EMR).
  - Mọi thao tác quan trọng và truy cập trái phép (`403`) đều được ghi vào bảng `audit_logs` (chỉ thêm, không sửa/xóa).
- **API quản trị token cho Admin (`ADMIN_USER_MANAGE`):**
  - `GET /api/admin/tokens/stats` — thống kê số token đang hoạt động / trong blacklist.
  - `POST /api/admin/tokens/gc` — kích hoạt thu gom token Redis thủ công.
  - `POST /api/admin/users/{id}/revoke-tokens` — đăng xuất cưỡng bức toàn bộ thiết bị của nhân viên.
