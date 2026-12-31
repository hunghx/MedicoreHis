---
doc_id: DESIGN-DOC-SCHEDULE-01
title: "Thiết kế & Danh sách Task — Lịch làm việc & Lịch nghỉ của Bác sĩ"
version: "1.0"
status: Draft (Chờ duyệt triển khai)
---

# 1. Mục tiêu & Phạm vi
Bổ sung quản lý **ca trực cá nhân** và **đơn xin nghỉ** cho bác sĩ để luồng đặt lịch phản ánh đúng thực tế phòng khám:
- Biết chính xác bác sĩ nào trực ca nào (Sáng / Chiều / Cả ngày) vào từng ngày trong tuần.
- Bác sĩ gửi đơn xin nghỉ (nghỉ phép, nghỉ ốm, đi công tác/hội thảo).
- Quản lý phòng khám duyệt/từ chối đơn nghỉ.
- Khi đơn nghỉ được **Duyệt (`APPROVED`)**, màn hình **Đặt lịch khám** tự động **khóa khung giờ** và **không cho đặt lịch** với bác sĩ đó (đồng thời cảnh báo các lịch hẹn đã có sẵn cần đổi giờ/chuyển bác sĩ).

## 1.1. Phân quyền theo vai trò
| Thao tác | `DOCTOR` | `MANAGER` | `RECEPTIONIST` | `NURSE` / `PHARMACIST` / `ADMIN` |
|---|:---:|:---:|:---:|:---:|
| Xem lịch làm việc | Chỉ của mình | Tất cả bác sĩ | Tất cả bác sĩ (chỉ xem) | Không / Ẩn |
| Xếp / sửa ca trực bác sĩ | ❌ | ✅ | ❌ | ❌ |
| Gửi đơn xin nghỉ | ✅ (chỉ của mình) | ✅ (tạo thay nếu cần) | ❌ | ❌ |
| Duyệt / từ chối đơn nghỉ | ❌ | ✅ | ❌ | ❌ |
| Hủy đơn nghỉ đang chờ duyệt (`PENDING`) | ✅ (đơn của mình) | ✅ | ❌ | ❌ |

---

# 2. Luồng nghiệp vụ
```mermaid
flowchart TD
    A[Bác sĩ gửi đơn xin nghỉ - PENDING] --> B[Quản lý phòng khám xem xét]
    B -- Từ chối --> C[REJECTED + ghi lý do]
    B -- Duyệt --> D[APPROVED + ghi Nhật ký]
    D --> E[Tự động khóa slot ngày/ca nghỉ trên màn Đặt lịch]
    D --> F{Có lịch hẹn đã đặt trùng ca nghỉ?}
    F -- Có --> G[Hiện cảnh báo để Lễ tân liên hệ đổi lịch]
    F -- Không --> H([Hoàn tất])
```

---

# 3. Thiết kế dữ liệu (MySQL)

```sql
CREATE TABLE `doctor_schedules` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `doctor_id` BIGINT NOT NULL,
  `day_of_week` TINYINT NOT NULL, -- 1=Thứ 2 .. 7=Chủ Nhật
  `shift_type` ENUM('MORNING','AFTERNOON','FULL_DAY','OFF') NOT NULL DEFAULT 'FULL_DAY',
  `start_time` TIME NULL,
  `end_time` TIME NULL,
  `room_id` BIGINT NULL,
  UNIQUE KEY `uk_doc_dow` (`doctor_id`, `day_of_week`),
  CONSTRAINT `fk_ds_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_ds_room` FOREIGN KEY (`room_id`) REFERENCES `clinic_rooms` (`id`)
);

CREATE TABLE `doctor_leave_requests` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `doctor_id` BIGINT NOT NULL,
  `leave_date` DATE NOT NULL,
  `shift_type` ENUM('MORNING','AFTERNOON','FULL_DAY') NOT NULL DEFAULT 'FULL_DAY',
  `leave_type` ENUM('ANNUAL','SICK','CONFERENCE','EMERGENCY') NOT NULL DEFAULT 'ANNUAL',
  `reason` VARCHAR(255) NOT NULL,
  `status` ENUM('PENDING','APPROVED','REJECTED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  `reviewed_by` BIGINT NULL,
  `review_note` VARCHAR(255) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_dl_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_dl_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`)
);
```

---

# 4. Thiết kế REST API Contract (Backend Spring Boot 4)
| Method & Endpoint | Quyền | Mô tả |
|---|---|---|
| `GET /api/schedules?doctorId=` | `APPOINTMENT_READ` | Lấy lịch trực tuần (`DOCTOR` bị ép lọc theo chính mình) |
| `PUT /api/schedules` | `MANAGER` | Cập nhật ca trực của bác sĩ |
| `GET /api/leaves?doctorId=&status=` | `APPOINTMENT_READ` | Danh sách đơn nghỉ (`DOCTOR` chỉ xem đơn của mình) |
| `POST /api/leaves` | `DOCTOR` / `MANAGER` | Tạo đơn xin nghỉ mới (`PENDING`) |
| `PATCH /api/leaves/{id}/decision` | `MANAGER` | Duyệt (`APPROVED`) / từ chối (`REJECTED`) + ghi Audit Log |
| `PATCH /api/leaves/{id}/cancel` | `DOCTOR` (chủ đơn) / `MANAGER` | Hủy đơn khi còn `PENDING` |

---

# 5. Danh sách Task triển khai

## A. Database (`database/`)
- [x] **DB-SCH-01** Bổ sung 2 bảng `doctor_schedules` và `doctor_leave_requests` + dữ liệu mẫu ca trực và đơn nghỉ vào `database/medicore_his_mysql.sql`.

## B. Backend (`backend/` — Spring Boot 4 + Spring Security)
- [x] **BE-SCH-01** Tạo Entity & Repository: `DoctorSchedule`, `DoctorLeaveRequest`.
- [x] **BE-SCH-02** Viết `ScheduleController` (`GET /api/schedules`, `PUT /api/schedules`, `GET/POST /api/leaves`, `PATCH /api/leaves/{id}/decision`, `PATCH /cancel`) kèm `@PreAuthorize`, row-level scope cho `DOCTOR`, và ghi Audit Log.
- [x] **BE-SCH-03** Nâng cấp `AppointmentController.createAppointment()`: tự **chặn (`409 Conflict`)** nếu bác sĩ có đơn nghỉ `APPROVED` trùng ngày/ca hoặc `shift_type = OFF`.

## C. Frontend (`apps/` — Vite JS)
- [x] **FE-SCH-01** Thêm kiểu dữ liệu & hàm API trong `types.ts` và `medicoreApi.ts`.
- [x] **FE-SCH-02** Thêm tab **`Lịch trực & Nghỉ phép`** trong [SchedulingPage.tsx](file:///c:/Users/a/Documents/Y%20t%E1%BA%BF%20v%C3%A0%20Ch%C4%83m%20s%C3%B3c%20s%E1%BB%A9c%20kh%E1%BB%8Fe/apps/src/pages/SchedulingPage.tsx).
- [x] **FE-SCH-03** Đồng bộ sang lưới **Đặt lịch khám**: tự khóa slot thuộc ngày/ca bác sĩ nghỉ, chặn đặt lịch trùng ca nghỉ, cảnh báo số lịch hẹn cũ bị ảnh hưởng.

## D. Kiểm thử (QA)
- [ ] **QA-SCH-01** Test `DOCTOR` gửi đơn nghỉ → chỉ thấy lịch & đơn của chính mình, không tự duyệt được (`403`).
- [ ] **QA-SCH-02** Test `MANAGER` duyệt đơn nghỉ → ô lịch bên **Đặt lịch khám** tự khóa & chặn đặt lịch mới (`409`).
- [ ] **QA-SCH-03** Test `RECEPTIONIST` chỉ xem được lịch trực và cảnh báo bác sĩ nghỉ, không tạo/duyệt đơn nghỉ được (`403`).
