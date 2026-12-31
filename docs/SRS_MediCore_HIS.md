---
doc_id: SRS-MEDICORE-01
title: "Đặc tả Yêu cầu Phần mềm (SRS) — MediCore HIS (Quản lý phòng khám, Đặt lịch, Hồ sơ EMR, Đăng nhập & Phân quyền Admin)"
version: "2.0"
status: Draft
stack:
  backend: "Java JDK 17, Spring Boot 4, Spring Security, Gradle"
  frontend: "React + TypeScript + Vite (thư mục apps/)"
  database: "MySQL 8.x (file SQL schema + seed data)"
  infra: "Docker & Docker Compose"
sources:
  - 01_healthcare_domain_compliance.md (SRS-01)
  - 02_clinic_workflows_scope.md (SRS-02)
  - 03_healthcare_rbac_privacy.md (SRS-03)
  - 03_rbac_matrix.csv
  - MediCore_HIS_EMR_RaSoat/
---

# 1. Tổng quan dự án

## 1.1. Mục tiêu
Xây dựng hệ thống **MediCore HIS** (quy mô phòng khám ngoại trú) liên thông xuyên suốt theo một mã định danh bệnh nhân (`patient_code`) và một lượt khám (`encounter_code`), bao gồm:
1. **Xác thực & Quản trị phân quyền (Auth, Admin & RBAC)** + **Audit Log (append-only)**.
2. **Quản lý phòng khám & Hàng đợi (PAM & Queue Operations)**.
3. **Đặt lịch khám & Lịch bác sĩ (Scheduling & Anti Double-Booking)**.
4. **Quản lý hồ sơ bệnh nhân & Bệnh án điện tử (Patient Records & EMR)**.
5. **Trợ lý hành chính y tế (AI Assistant — Human-in-the-loop)** *(chỉ phạm vi hành chính, cấm truy cập PHI)*.

## 1.2. Kiến trúc kỹ thuật mục tiêu
| Thành phần | Công nghệ yêu cầu | Ghi chú kỹ thuật |
|---|---|---|
| **Backend API** | Java **JDK 17**, **Spring Boot 4**, **Spring Security**, **Gradle** | RESTful API, JWT Access Token, BCrypt password hashing, Method-level RBAC (`@PreAuthorize`), Spring Data JPA / MySQL Connector. |
| **Frontend Web** | **Vite JS** (React 19 + TypeScript + Tailwind CSS v4) | Chỉnh sửa trực tiếp trên dự án hiện tại tại `apps/`, tích hợp Axios/Fetch + JWT interceptor + Route Guard theo permission. |
| **Database** | **MySQL 8.x** (`utf8mb4_unicode_ci`) | File SQL khởi tạo & dữ liệu mẫu đặt tại `database/medicore_his_mysql.sql` để import trực tiếp hoặc mount vào `docker-entrypoint-initdb.d`. |
| **Triển khai** | **Docker Compose** | 3 services: `mysql`, `backend` (Spring Boot 4), `frontend` (Vite build phục vụ qua Nginx + reverse proxy `/api`). |

> [!NOTE]
> Spring Boot 4 yêu cầu **JDK 17 trở lên** (baseline Java 17) và sử dụng **Spring Framework 7 / Spring Security 7**. Trong cấu hình Gradle nên cố định toolchain Java 17 và phiên bản dependency tương thích Spring Boot 4.

---

# 2. Tác nhân hệ thống (Actors) & Ma trận phân quyền (RBAC)

## 2.1. Danh sách vai trò
| Mã vai trò (`role_code`) | Tên hiển thị | Mô tả chính |
|---|---|---|
| `ADMIN` | Quản trị viên hệ thống | Quản lý tài khoản, kích hoạt/vô hiệu hóa, mở khóa tài khoản bị lock, cấu hình ma trận phân quyền RBAC, tra cứu Audit Log toàn hệ thống. |
| `MANAGER` | Quản lý phòng khám | Giám sát toàn phòng khám, điều phối lịch hẹn/phòng khám, **mở khóa ngoại lệ (Unlock)** bệnh án đã Sign-off (ghi lý do vào Audit Log), cập nhật PII/bảng giá. |
| `DOCTOR` | Bác sĩ khám chính | Xem lịch của mình, khám bệnh, chẩn đoán ICD-10, kê đơn (kiểm tra dị ứng/trùng hoạt chất), **Sign-off/Khóa bệnh án**, thêm **Addendum**. |
| `RECEPTIONIST` | Lễ tân / Điều phối viên | Đăng ký/tra cứu bệnh nhân, kiểm tra hiệu lực BHYT, đặt lịch chống double-booking, check-in cấp STT, điều phối phòng khám. **Không xem PHI.** |
| `NURSE` | Điều dưỡng | Đo sinh hiệu, ghi chú chăm sóc bệnh nhân được phân công, xem đơn thuốc để thực hiện y lệnh. |
| `PHARMACIST` | Dược sĩ / Thủ kho | Xem thông tin định danh cơ bản & **tiền sử dị ứng**, xem đơn thuốc đã thanh toán, cấp phát/trừ kho FIFO *(phân hệ mở rộng Phase 2)*. |
| `PATIENT` | Bệnh nhân | Tự xem lịch hẹn, đơn thuốc, kết quả của chính mình qua Patient Portal *(Phase 2)*. |
| `AI_ASSISTANT` | Trợ lý hành chính y tế (AI) | Tài khoản hệ thống riêng biệt. **Chỉ đọc dữ liệu hành chính**, tạo bản nháp cần con người xác nhận (`human-in-the-loop`). **Cấm tuyệt đối PHI.** |

## 2.2. Ma trận phân quyền (RBAC) áp dụng cho hệ thống

Ký hiệu: `ALLOW` (cho phép), `COND` (có điều kiện / theo phân công), `LIMIT` (giới hạn trường dữ liệu), `DENY` (cấm — trả về `403 Forbidden` và ghi Audit Log).

| Nhóm dữ liệu / Quyền (`permission_code`) | `ADMIN` | `MANAGER` | `DOCTOR` | `RECEPTIONIST` | `NURSE` | `PHARMACIST` | `AI_ASSISTANT` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `PATIENT_PII_READ` | LIMIT | ALLOW | COND | ALLOW | COND | LIMIT | COND |
| `PATIENT_PII_CREATE` | DENY | DENY | DENY | ALLOW | DENY | DENY | COND (draft) |
| `PATIENT_PII_UPDATE` | DENY | ALLOW | DENY | ALLOW | DENY | DENY | COND (draft) |
| `APPOINTMENT_READ` | DENY | ALLOW | COND | ALLOW | COND | DENY | COND |
| `APPOINTMENT_CREATE` | DENY | ALLOW | DENY | ALLOW | DENY | DENY | COND (draft) |
| `APPOINTMENT_UPDATE` | DENY | ALLOW | DENY | ALLOW | DENY | DENY | COND (draft) |
| `QUEUE_READ` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | DENY | DENY |
| `QUEUE_CHECKIN` | DENY | ALLOW | DENY | ALLOW | DENY | DENY | DENY |
| `QUEUE_UPDATE_STATUS` | DENY | ALLOW | ALLOW | ALLOW | COND | DENY | DENY |
| `EMR_PHI_READ` | DENY* | ALLOW | COND | **DENY** | COND | LIMIT (Dị ứng) | **DENY** |
| `EMR_PHI_WRITE` | DENY | DENY | COND | **DENY** | LIMIT (Sinh hiệu) | **DENY** | **DENY** |
| `EMR_LOCK_SIGNOFF` | DENY | DENY | ALLOW | **DENY** | **DENY** | **DENY** | **DENY** |
| `EMR_ADDENDUM_CREATE` | DENY | DENY | ALLOW | **DENY** | **DENY** | **DENY** | **DENY** |
| `EMR_UNLOCK` | DENY | **ALLOW** | DENY | DENY | DENY | DENY | **DENY** |
| `PRESCRIPTION_READ` | DENY | ALLOW | COND | **DENY** | COND | ALLOW (Đã TT) | **DENY** |
| `PRESCRIPTION_WRITE` | DENY | DENY | ALLOW | **DENY** | **DENY** | **DENY** | **DENY** |
| `ADMIN_USER_MANAGE` | **ALLOW** | DENY | DENY | DENY | DENY | DENY | **DENY** |
| `ADMIN_RBAC_MANAGE` | **ALLOW** | DENY | DENY | DENY | DENY | DENY | **DENY** |
| `AUDIT_LOG_READ` | **ALLOW** | ALLOW (masked PHI) | DENY | DENY | DENY | DENY | **DENY** |

> [!IMPORTANT]
> **Nguyên tắc bất biến (Hard Invariants) — không ai được phép vi phạm, kể cả `ADMIN`:**
> 1. **Không xóa cứng (No Hard Delete)** dữ liệu y khoa (`patients`, `encounters`, `diagnoses`, `prescriptions`, `addendums`).
> 2. **Audit Log chỉ ghi thêm (Append-only)** — không API `PUT`/`PATCH`/`DELETE` cho bảng `audit_logs`.
> 3. **Cấm tuyệt đối** cấp quyền `EMR_PHI_*` hoặc `PRESCRIPTION_*` cho `AI_ASSISTANT` và `RECEPTIONIST`.
> 4. Mọi truy cập trái quyền phải trả HTTP **`403 Forbidden`** và ghi bản ghi `ACCESS_DENIED` vào `audit_logs`.

---

# 3. Yêu cầu chức năng (Functional Requirements)

## 3.1. Phân hệ Xác thực & Bảo mật (Auth)
| Mã | Tên chức năng | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `FR-AUTH-01` | Đăng nhập (JWT Login) | Người dùng đăng nhập bằng `username` + `password`. Backend xác minh mật khẩu bằng BCrypt, kiểm tra `is_active = true` và chưa bị khóa tạm (`locked_until`). Trả về JWT Access Token kèm thông tin user, `role_code` và danh sách `permissions`. Ghi `audit_logs` (`LOGIN`, `SUCCESS`/`DENIED`). |
| `FR-AUTH-02` | Khóa tài khoản khi nhập sai | Sau **5 lần đăng nhập sai liên tiếp**, tăng `failed_login_attempts` và đặt `is_locked = true` (hoặc khóa tạm 15 phút). Admin có quyền mở khóa thủ công từ màn hình quản trị. |
| `FR-AUTH-03` | Đăng xuất & Hết hạn phiên | Frontend xóa token, điều hướng về màn hình `/login`. Backend ghi `LOGOUT` (nếu gọi endpoint logout). Token hết hạn tự trả `401 Unauthorized` và buộc đăng nhập lại. |
| `FR-AUTH-04` | Kiểm tra phiên (`GET /api/auth/me`) | Khi tải lại trang, Frontend gọi `/api/auth/me` để đồng bộ lại vai trò & danh sách quyền mới nhất từ server (đảm bảo thay đổi RBAC bên Admin có hiệu lực ngay). |

## 3.2. Phân hệ Quản trị hệ thống & Phân quyền (Admin & Audit)
| Mã | Tên chức năng | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `FR-ADM-01` | Quản lý người dùng | Admin xem danh sách, tìm kiếm/lọc theo vai trò/trạng thái; tạo tài khoản nhân viên mới; cập nhật họ tên, email, khoa/phòng, vai trò. |
| `FR-ADM-02` | Kích hoạt / Vô hiệu hóa / Mở khóa TK | Admin bật/tắt `is_active` (không xóa cứng user để giữ vết Audit Log); mở khóa tài khoản bị lock do nhập sai mật khẩu quá 5 lần; đặt lại mật khẩu tạm. |
| `FR-ADM-03` | Cấu hình Ma trận phân quyền RBAC | Admin xem và bật/tắt quyền (`role_permissions`) theo từng vai trò. Backend **chặn cứng** các thay đổi vi phạm Hard Invariant (vd: gán `EMR_PHI_READ` cho `AI_ASSISTANT`). Mọi thay đổi ghi `audit_logs` (`RBAC_CHANGE`, kèm `old_value` / `new_value`). |
| `FR-ADM-04` | Tra cứu Nhật ký Audit Log | Admin và Quản lý phòng khám tra cứu log theo thời gian, `actor`, `action_type`, `entity_name`, `result` (`SUCCESS`/`DENIED`). Dữ liệu PHI trong `old_value`/`new_value` được áp dụng **Data Masking**. Không có nút Sửa/Xóa. |

## 3.3. Phân hệ Quản lý phòng khám & Hàng đợi (PAM & Queue)
| Mã | Tên chức năng | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `FR-CLN-01` | Dashboard KPI & Tình trạng phòng khám | Hiển thị số lượt `WAITING`, `IN_PROGRESS`, `COMPLETED`, số phòng hoạt động/quá tải theo thời gian thực. Cho phép cập nhật trạng thái phòng (`ACTIVE`, `BUSY`, `OVERLOADED`, `PAUSED`). |
| `FR-CLN-02` | Check-in Walk-in & Cấp số thứ tự | Lễ tân tra cứu hồ sơ cũ (CCCD/BHYT/SĐT) hoặc tạo mới ngay trong modal check-in. Kiểm tra hiệu lực thẻ BHYT (`valid_to >= today` → `VALID`, ngược lại `EXPIRED`/`SELF_PAY`). Cảnh báo nếu bệnh nhân đang có lượt khám `WAITING`/`IN_PROGRESS` trong ngày. Tự động cấp `queue_number` tăng dần theo ngày và tạo bản ghi `encounters`. |
| `FR-CLN-03` | Điều phối trạng thái lượt khám | Chuyển đổi hợp lệ: `WAITING` → `IN_PROGRESS` (Gọi khám), `WAITING` → `CANCELLED` (chỉ được hủy khi bác sĩ chưa khám, bắt buộc lưu lý do hủy), `IN_PROGRESS` → `COMPLETED` (tự động Sign-off/khóa bệnh án). |

## 3.4. Phân hệ Đặt lịch khám & Lịch bác sĩ (Scheduling)
| Mã | Tên chức năng | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `FR-SCH-01` | Xem lịch ngày theo bác sĩ & danh sách hẹn | Chuyển đổi linh hoạt giữa giao diện **Lưới giờ × Bác sĩ** và **Danh sách lịch hẹn**. Lọc theo ngày, bác sĩ, chuyên khoa. Bác sĩ chỉ xem lịch của chính mình (`COND`). |
| `FR-SCH-02` | Đặt lịch mới & Chống trùng lịch (Double-booking) | Hệ thống kiểm tra cặp `(doctor_id, appointment_date, time_slot)` với trạng thái ≠ `CANCELLED`. Nếu trùng → trả `409 Conflict`, **chặn tạo** và gợi ý khung giờ trống gần nhất. Áp dụng Unique/Index kết hợp kiểm tra transaction trong MySQL. |
| `FR-SCH-03` | Duyệt, Hủy & Check-in từ lịch hẹn | Chuyển `PENDING` → `CONFIRMED` → `CHECKED_IN` (tạo lượt khám `WAITING` bên phòng khám **chỉ khi** tạo `encounter` thành công trong cùng transaction) hoặc `CANCELLED` (lưu lý do). |

## 3.5. Phân hệ Quản lý hồ sơ bệnh nhân & EMR (Patient Records)
| Mã | Tên chức năng | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `FR-EMR-01` | Tra cứu & Chống trùng hồ sơ bệnh nhân | Tìm theo Họ tên, `patient_code`, CCCD, BHYT, SĐT. Khi tạo mới: bắt buộc CCCD 12 số; **từ chối (`409 Conflict`)** nếu trùng `cccd` hoặc `bhyt_number` đã tồn tại. Tự sinh mã `BN-YYYYMMDD-XXXX`. |
| `FR-EMR-02` | Xem & Chỉnh sửa hành chính (PII) + Data Masking | Lễ tân/Quản lý xem đầy đủ và được cập nhật SĐT, địa chỉ, liên hệ khẩn cấp, thẻ BHYT (ghi Audit Log). Bác sĩ/Điều dưỡng/Dược sĩ xem CCCD & BHYT dạng **che (masked)** (`0*******1234`). |
| `FR-EMR-03` | Xem bệnh án & Đơn thuốc (PHI) | Chỉ vai trò có quyền `EMR_PHI_READ` mới được truy cập. Mọi lượt `READ` PHI đều ghi `audit_logs`. Vai trò bị cấm (vd: `RECEPTIONIST`) nhận `403 Forbidden` và ghi `ACCESS_DENIED`. Hỗ trợ chuyển xem nhiều lượt khám trong lịch sử. |
| `FR-EMR-04` | Chẩn đoán ICD-10 & Kê đơn an toàn (khi hồ sơ mở) | Khi lượt khám chưa khóa (`is_locked = false`), Bác sĩ thêm/sửa chẩn đoán ICD-10 (`PRIMARY`/`SECONDARY`), chỉ số sinh hiệu và đơn thuốc. **Cảnh báo/chặn** khi kê thuốc trùng hoạt chất hoặc nằm trong `patient_allergies` của bệnh nhân. |
| `FR-EMR-05` | Khóa bệnh án (Sign-off) | Khi Bác sĩ hoàn tất khám, `status = COMPLETED`, `is_locked = true`, ghi `locked_at`, `locked_by` và `audit_logs` (`LOCK`). Sau khi khóa, backend chặn mọi request sửa chẩn đoán/đơn thuốc gốc. |
| `FR-EMR-06` | Bổ sung Addendum (Append-only) | Sau khi khóa, Bác sĩ có thể tạo bản ghi **Addendum** mới liên kết `encounter_id` để ghi chú bổ sung mà **không ghi đè** nội dung gốc. Ghi `audit_logs` (`ADDENDUM`). |
| `FR-EMR-07` | Mở khóa ngoại lệ (Unlock) | Chỉ vai trò `MANAGER` (có `EMR_UNLOCK`) mới được mở khóa hồ sơ đã Sign-off, **bắt buộc nhập lý do**. Chuyển tạm `is_locked = false`, `status = IN_PROGRESS`, ghi `audit_logs` (`UNLOCK`, kèm lý do). |

## 3.6. Trợ lý hành chính y tế (AI Assistant — Human-in-the-loop)
| Mã | Tên chức năng | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `FR-AI-01` | Hỏi đáp hành chính & Soạn nháp nhắc lịch | Chỉ đọc dữ liệu hành chính (lịch hẹn, giờ làm việc, thủ tục BHYT). Mọi hành động gửi nhắc lịch phải ở dạng **bản nháp** và được nhân sự giám sát (`RECEPTIONIST`/`MANAGER`) bấm **Xác nhận** trước khi thực thi. |
| `FR-AI-02` | Chặn truy cập PHI tuyệt đối | Mọi prompt hoặc API call từ `AI_ASSISTANT` liên quan chẩn đoán, đơn thuốc, kết quả xét nghiệm đều bị từ chối (`403 Forbidden`) và ghi `ACCESS_DENIED` / `AI_ASSISTANT_ACTION` vào `audit_logs`. |

---

# 4. Luồng xử lý nghiệp vụ chính (Business Flows)

## 4.1. Luồng Đăng nhập & Kiểm tra quyền (JWT + RBAC)
```mermaid
sequenceDiagram
    participant U as Người dùng (Vite UI)
    participant API as Spring Boot 4 (Security)
    participant DB as MySQL

    U->>API: POST /api/auth/login (username, password)
    API->>DB: Tìm user theo username
    alt User không tồn tại / is_active=false / is_locked=true
        API->>DB: Ghi audit_logs (LOGIN, DENIED)
        API-->>U: 401/423 Thông báo lỗi
    else Sai mật khẩu
        API->>DB: Tăng failed_login_attempts (≥5 -> is_locked=true)
        API->>DB: Ghi audit_logs (LOGIN, DENIED)
        API-->>U: 401 Sai thông tin đăng nhập
    else Hợp lệ
        API->>DB: Reset failed_login_attempts = 0, lấy permissions theo role
        API->>DB: Ghi audit_logs (LOGIN, SUCCESS)
        API-->>U: 200 { accessToken, user, role, permissions }
    end
    Note over U,API: Mọi request tiếp theo gửi kèm Header Authorization: Bearer <JWT>
```

## 4.2. Luồng Khám bệnh, Sign-off, Addendum & Mở khóa (EMR State Machine)
```mermaid
stateDiagram-v2
    [*] --> WAITING: Check-in / Tạo Encounter
    WAITING --> CANCELLED: Hủy khi chưa khám (ghi lý do)
    WAITING --> IN_PROGRESS: Bác sĩ gọi khám
    IN_PROGRESS --> COMPLETED: Sign-off & Khóa bệnh án (is_locked=true)
    COMPLETED --> COMPLETED: Thêm Addendum (append-only)
    COMPLETED --> IN_PROGRESS: Quản lý Unlock (bắt buộc lý do + Audit Log)
```

## 4.3. Luồng Đặt lịch & Chống Double-booking
```mermaid
flowchart TD
    A[Nhập CCCD/BHYT/SĐT] --> B{Tìm thấy hồ sơ?}
    B -- Có --> C[Dùng lại patient_id hiện có]
    B -- Không --> D[Tạo hồ sơ bệnh nhân mới]
    C --> E[Chọn bác sĩ + ngày + khung giờ]
    D --> E
    E --> F{Khung giờ bác sĩ đã có lịch != CANCELLED?}
    F -- Trùng --> G[409 Conflict + Gợi ý khung giờ trống]
    G --> E
    F -- Trống --> H[Lưu Appointment CONFIRMED + Audit Log]
    H --> I[Ngày khám: Check-in trong DB Transaction -> Tạo Encounter WAITING]
```

---

# 5. Yêu cầu phi chức năng (NFR)
1. **Bảo mật (`NFR-SEC`)**: Mật khẩu băm bằng **BCrypt** (cost ≥ 10); JWT có thời hạn (`exp`); CORS cấu hình chặt qua env; không trả `password_hash` trong bất kỳ API response nào; chặn SQL Injection bằng JPA Parameterized Query.
2. **Toàn vẹn dữ liệu (`NFR-DATA`)**: Transaction ACID cho thao tác Check-in từ Appointment và Sign-off/Unlock; ràng buộc `UNIQUE` cho `patients.cccd`, `patients.patient_code`, `users.username`; không hard delete bảng nghiệp vụ.
3. **Truy vết (`NFR-AUD`)**: Mọi thao tác tạo/sửa/khóa/mở khóa/xem PHI/403/đổi RBAC/AI đều ghi `audit_logs` trong cùng luồng xử lý.
4. **Hiệu năng (`NFR-PERF`)**: Index trên `patients(cccd, bhyt_number, phone)`, `appointments(doctor_id, appointment_date, time_slot)`, `encounters(visit_date, status)`, `audit_logs(created_at, actor_id, action_type)`. Phản hồi API CRUD thông thường < 300ms (môi trường Docker local).
5. **Khả năng triển khai (`NFR-OPS`)**: Chạy trọn bộ bằng **1 lệnh** `docker compose up --build`; tự động import `database/medicore_his_mysql.sql` khi MySQL khởi tạo lần đầu.

---

# 6. Danh mục API Contract tóm tắt (RESTful)
| Nhóm | Method & Endpoint | Quyền yêu cầu |
|---|---|---|
| Auth | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Public (`login`) / Authenticated |
| Admin Users | `GET/POST /api/admin/users`, `PUT /api/admin/users/{id}`, `PATCH /api/admin/users/{id}/status`, `POST /api/admin/users/{id}/unlock`, `POST /api/admin/users/{id}/reset-password` | `ADMIN_USER_MANAGE` |
| Admin RBAC | `GET /api/admin/roles`, `GET /api/admin/permissions`, `PUT /api/admin/roles/{roleId}/permissions` | `ADMIN_RBAC_MANAGE` |
| Audit Logs | `GET /api/audit-logs?action=&result=&entityId=&keyword=` | `AUDIT_LOG_READ` |
| Patients | `GET /api/patients?q=`, `GET /api/patients/{id}`, `POST /api/patients`, `PUT /api/patients/{id}` | `PATIENT_PII_*` |
| Rooms & Queue | `GET /api/rooms`, `PATCH /api/rooms/{id}/status`, `GET /api/encounters?date=&status=&department=`, `POST /api/encounters/check-in`, `PATCH /api/encounters/{id}/status` | `QUEUE_*` |
| Appointments | `GET /api/appointments?date=&doctorId=`, `POST /api/appointments`, `PATCH /api/appointments/{id}/status`, `POST /api/appointments/{id}/check-in` | `APPOINTMENT_*` |
| EMR (PHI) | `GET /api/encounters/{id}/emr`, `POST /api/encounters/{id}/diagnoses`, `POST /api/encounters/{id}/prescriptions`, `POST /api/encounters/{id}/lock`, `POST /api/encounters/{id}/addendums`, `POST /api/encounters/{id}/unlock` | `EMR_PHI_*`, `EMR_LOCK_SIGNOFF`, `EMR_ADDENDUM_CREATE`, `EMR_UNLOCK` |
| AI Assistant | `POST /api/ai/administrative-query` | Authenticated (chỉ đọc hành chính) |
