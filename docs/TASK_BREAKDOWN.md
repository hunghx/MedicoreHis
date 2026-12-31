# Kế hoạch & Danh sách Task triển khai — MediCore HIS

**Stack yêu cầu:**
- **Backend:** Java **JDK 17**, **Spring Boot 4**, **Spring Security** (JWT + RBAC), **Gradle**
- **Frontend:** **Vite JS** (React + TypeScript + Tailwind CSS — sửa trực tiếp trên `apps/`)
- **Database:** **MySQL 8.x** + file import sẵn [medicore_his_mysql.sql](file:///c:/Users/a/Documents/Y%20t%E1%BA%BF%20v%C3%A0%20Ch%C4%83m%20s%C3%B3c%20s%E1%BB%A9c%20kh%E1%BB%8Fe/database/medicore_his_mysql.sql)
- **Container:** **Docker Compose** (`mysql`, `backend`, `frontend`)

**Tài liệu tham chiếu:** [SRS_MediCore_HIS.md](file:///c:/Users/a/Documents/Y%20t%E1%BA%BF%20v%C3%A0%20Ch%C4%83m%20s%C3%B3c%20s%E1%BB%A9c%20kh%E1%BB%8Fe/docs/SRS_MediCore_HIS.md)

---

## Tổng quan lộ trình đề xuất (4 giai đoạn)
| Giai đoạn | Mục tiêu chính | Kết quả bàn giao |
|---|---|---|
| **Giai đoạn 1 — DB & Backend Foundation** | Khởi tạo Gradle/Spring Boot 4, import MySQL SQL, Auth JWT & RBAC | Đăng nhập thật, `/api/auth/me`, khóa TK sau 5 lần sai, Admin Users/RBAC/Audit |
| **Giai đoạn 2 — Core Clinic APIs** | REST API cho Patients, Rooms, Encounters, Appointments, EMR | Chống trùng CCCD/BHYT, chống double-booking, Lock/Addendum/Unlock, Allergy check |
| **Giai đoạn 3 — Frontend Integration (`apps/`)** | Sửa app Vite hiện tại: thêm Login, Admin RBAC, nối API thật | Bỏ mock state cứng, gắn JWT interceptor, Route Guard, sửa lỗi logic đã rà soát |
| **Giai đoạn 4 — Docker Compose & QA** | Đóng gói Docker 3 service + kiểm thử end-to-end & bảo mật 403 | `docker compose up --build` chạy thông suốt, bộ test RBAC/concurrency pass |

---

## Epic 1: Database (MySQL 8.x & File SQL Import)
- [x] **DB-01** Thiết kế lược đồ MySQL chuẩn hóa (`roles`, `permissions`, `role_permissions`, `departments`, `clinic_rooms`, `users`, `patients`, `patient_allergies`, `appointments`, `encounters`, `diagnoses`, `medicines`, `prescriptions`, `prescription_details`, `encounter_addendums`, `audit_logs`). *(Đã tạo sẵn tại `database/medicore_his_mysql.sql`)*
- [x] **DB-02** Viết dữ liệu mẫu (`INSERT`) khớp 100% ma trận phân quyền `SRS-03` và dữ liệu phòng khám/bệnh nhân/lịch hẹn/bệnh án hiện có trên UI. *(Đã tạo sẵn)*
- [ ] **DB-03** Xác minh import file SQL sạch trên MySQL 8.x (Docker `docker-entrypoint-initdb.d`) và kiểm tra constraint `UNIQUE` + `FOREIGN KEY` + `utf8mb4_unicode_ci`.
- [ ] **DB-04** Sinh hash BCrypt thật cho các tài khoản demo (`Admin@123`, `Manager@123`, `Doctor@123`, `Recep@123`, `Nurse@123`, `Pharma@123`) khi chạy seed qua Spring Boot `DataInitializer` hoặc cập nhật lại hash trong file SQL.

---

## Epic 2: Backend — Java JDK 17, Spring Boot 4, Spring Security, Gradle (`backend/`)
### 2.1. Khởi tạo & Bảo mật
- [ ] **BE-01** Khởi tạo project Gradle (`build.gradle`, `settings.gradle`, Gradle Wrapper) với Java Toolchain **17**, **Spring Boot 4.x**, dependencies: Web MVC, Data JPA, Spring Security, Validation, MySQL Connector/J, JWT library (`jjwt`), Lombok/MapStruct (tùy chọn).
- [ ] **BE-02** Cấu hình `application.yml` & profiles (`local`, `docker`) đọc biến môi trường `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, `JWT_EXPIRATION_MS`, `CORS_ALLOWED_ORIGINS`.
- [ ] **BE-03** Cài đặt `SecurityFilterChain` (stateless session, BCryptPasswordEncoder, CORS, `JwtAuthenticationFilter`, custom `401 Unauthorized` & `403 Forbidden` JSON error envelope + tự động ghi `ACCESS_DENIED` vào `audit_logs`).
- [ ] **BE-04** Xây dựng `AuthController` (`POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`) + cơ chế đếm `failed_login_attempts` và khóa tài khoản sau **5 lần nhập sai liên tiếp** + chặn `is_active = false`.
- [ ] **BE-05** Xây dựng Global Exception Handler (`@RestControllerAdvice`) chuẩn hóa mã lỗi `400`, `401`, `403`, `404`, `409 Conflict`, `423 Locked`.

### 2.2. Quản trị Admin & Audit Log
- [ ] **BE-06** Tạo `AuditLogService` (append-only, `@Transactional(propagation = REQUIRES_NEW)` để vẫn lưu được log khi nghiệp vụ rollback/403) + API `GET /api/audit-logs` hỗ trợ lọc & **Data Masking** cho trường PHI trong `old_value`/`new_value`.
- [ ] **BE-07** Xây dựng `AdminUserController` (danh sách, tìm kiếm, tạo user mới, cập nhật vai trò/khoa, bật/tắt `is_active`, mở khóa tài khoản bị lock, đặt lại mật khẩu tạm). Bảo vệ bằng `@PreAuthorize("hasAuthority('ADMIN_USER_MANAGE')")`.
- [ ] **BE-08** Xây dựng `AdminRbacController` (lấy danh sách roles/permissions, cập nhật `role_permissions` theo role). **Chặn cứng Hard Invariant** (cấm gán `EMR_PHI_*` / `PRESCRIPTION_*` cho `AI_ASSISTANT` hoặc `RECEPTIONIST`; cấm xóa cứng) và ghi `RBAC_CHANGE` vào Audit Log.

### 2.3. Nghiệp vụ cốt lõi (PAM, Scheduling, EMR)
- [ ] **BE-09** Module **Patients**: `GET/POST/PUT /api/patients` — tự sinh mã `BN-YYYYMMDD-XXXX`, kiểm tra trùng `cccd` / `bhyt_number` (trả `409 Conflict`), validate định dạng CCCD 12 số, áp dụng **Data Masking** cho CCCD/BHYT theo vai trò người gọi.
- [ ] **BE-10** Module **Clinic Rooms & Encounters (Queue)**: API danh sách/cập nhật trạng thái phòng khám; API check-in Walk-in (kiểm tra trùng lượt khám đang mở trong ngày, tự cấp `queue_number` trong transaction); API chuyển trạng thái (`WAITING` → `IN_PROGRESS` / `CANCELLED` kèm lý do → `COMPLETED` tự khóa).
- [ ] **BE-11** Module **Appointments**: API lịch theo ngày/bác sĩ; API đặt lịch mới kiểm tra **chống double-booking** (`409 Conflict` + trả `suggestedSlot`); API duyệt/hủy/check-in (chuyển sang `CHECKED_IN` + tạo `encounter` trong **cùng 1 DB Transaction**).
- [ ] **BE-12** Module **EMR (PHI)**: API xem bệnh án (ghi log `READ`), thêm/sửa chẩn đoán ICD-10 & sinh hiệu (chỉ khi `is_locked = false`), kê đơn thuốc (kiểm tra **dị ứng** trong `patient_allergies` và **trùng hoạt chất**), `lock` (Sign-off), `addendums` (append-only), `unlock` (chỉ `MANAGER` + bắt buộc lý do).
- [ ] **BE-13** Module **AI Assistant (Administrative only)**: API `POST /api/ai/administrative-query` kiểm tra guardrails chặn mọi từ khóa/ý định chạm PHI (trả `403` + ghi `ACCESS_DENIED`), trả bản nháp nhắc lịch kèm trạng thái `DRAFT_PENDING_APPROVAL`.

---

## Epic 3: Frontend — Vite JS (`apps/`, chỉnh sửa trên dự án hiện tại)
- [ ] **FE-01** Cài đặt `react-router-dom` (nếu cần URL routing) và tạo `src/api/client.ts` (gắn `Authorization: Bearer <token>`, tự xử lý `401` logout và hiển thị lỗi `403`/`409`).
- [ ] **FE-02** Xây dựng trang **Đăng nhập (`src/pages/LoginPage.tsx`)**: form `username`/`password`, thông báo lỗi khi sai mật khẩu / bị khóa sau 5 lần / tài khoản vô hiệu hóa, gợi ý tài khoản demo nhanh để test.
- [ ] **FE-03** Cập nhật `src/components/Sidebar.tsx`: bỏ dropdown chuyển role mock ở production (hoặc giữ chế độ demo tách biệt khi chưa đăng nhập), hiển thị đúng user đăng nhập, nút **Đăng xuất**, ẩn/khóa menu theo `permissions` thực tế từ server, mở khóa menu **Phân quyền & Audit Log**.
- [ ] **FE-04** Xây dựng trang **Quản trị Admin (`src/pages/AdminPage.tsx`)** với 3 tab:
  - Tab **Người dùng**: tìm kiếm, tạo tài khoản, sửa role/phòng ban, bật/tắt `IsActive`, mở khóa TK bị lock, reset mật khẩu.
  - Tab **Ma trận phân quyền RBAC**: bảng toggle quyền theo từng vai trò (vô hiệu hóa các ô vi phạm Hard Invariant) + nút Lưu & Khôi phục mặc định.
  - Tab **Audit Log**: lọc theo hành động, kết quả (`SUCCESS`/`DENIED`), từ khóa; chế độ chỉ đọc (append-only).
- [ ] **FE-05** Sửa logic & luồng trên 3 màn hình hiện tại:
  - `ClinicOperationsPage.tsx`: kiểm tra quyền check-in/hủy, cảnh báo nếu BN đã có lượt khám `WAITING`/`IN_PROGRESS` trong ngày, bắt buộc nhập lý do khi hủy lượt khám.
  - `SchedulingPage.tsx`: `handleCheckInAppointment` chỉ đổi trạng thái khi check-in backend thành công; hiển thị giới hạn lịch riêng cho vai trò Bác sĩ.
  - `PatientRecordsPage.tsx`: sửa tab Audit Log lọc đúng theo bệnh nhân (có toggle xem toàn hệ thống); thêm form **Sửa PII** cho Lễ tân/Quản lý; cho phép chuyển xem **nhiều lượt khám**; ghi log `ACCESS_DENIED` khi vai trò bị cấm bấm tab PHI; bổ sung form thêm **Chẩn đoán ICD-10 / Đơn thuốc** (kiểm tra dị ứng & trùng hoạt chất) khi bệnh án đang mở (`!isLocked`).
- [ ] **FE-06** Tạo file `apps/.env.example` (`VITE_API_BASE_URL=/api`), `apps/Dockerfile` (multi-stage build Vite → Nginx), và `apps/nginx.conf` (SPA fallback + reverse proxy `/api` → `http://backend:8080`).

---

## Epic 4: Docker Compose & Kiểm thử (QA)
- [ ] **OPS-01** Viết `backend/Dockerfile` (multi-stage Gradle JDK 17 build → Eclipse Temurin 17 JRE Alpine runtime).
- [ ] **OPS-02** Viết `docker-compose.yml` tại thư mục gốc kết nối 3 service:
  - `mysql` (MySQL 8.4, volume dữ liệu, healthcheck `mysqladmin ping`, auto-mount `./database/medicore_his_mysql.sql:/docker-entrypoint-initdb.d/01_init.sql:ro`).
  - `backend` (`depends_on: mysql: service_healthy`, port `8080`).
  - `frontend` (`depends_on: backend`, port `5173` hoặc `80`).
- [ ] **OPS-03** Tạo `.env.example` ở thư mục gốc và hướng dẫn chạy trong `README.md` (`docker compose up --build`).
- [ ] **QA-01** Test Happy Path end-to-end: Đăng nhập Admin tạo user → Lễ tân tạo BN & đặt lịch → Check-in → Bác sĩ khám, thêm chẩn đoán/đơn thuốc & Sign-off → Bác sĩ thêm Addendum → Quản lý Unlock có lý do.
- [ ] **QA-02** Test Bảo mật & Ngoại lệ: Sai mật khẩu 5 lần (khóa TK); Lễ tân gọi API PHI (`403` + ghi `ACCESS_DENIED`); AI cố đọc chẩn đoán (`403`); Tạo trùng CCCD/BHYT (`409`); Đặt lịch trùng khung giờ bác sĩ (`409`); Kê thuốc gây dị ứng/trùng hoạt chất; Audit Log không thể sửa/xóa.
