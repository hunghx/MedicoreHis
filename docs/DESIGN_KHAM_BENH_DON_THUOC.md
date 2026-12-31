---
doc_id: DESIGN-EMR-RX-01
title: "Thiết kế & Danh sách Task — Phân hệ Khám bệnh & Kê đơn thuốc"
version: "1.0"
status: Draft (Chờ duyệt triển khai Backend & hoàn thiện)
---

# 1. Mục tiêu & Phạm vi
Xây dựng hoàn chỉnh luồng **Khám bệnh ngoại trú & Kê đơn thuốc điện tử** trên nền hệ thống **MediCore HIS**, đảm bảo:
- Phân quyền chặt chẽ theo đúng vai trò (`DOCTOR`, `NURSE`, `MANAGER`, `PHARMACIST`).
- Kiểm tra an toàn kê đơn tự động (**chặn dị ứng**, **cảnh báo trùng hoạt chất**, **chặn vượt tồn kho**).
- Toàn vẹn dữ liệu y khoa (**không xóa cứng**, **khóa bệnh án sau khi hoàn tất**, **Addendum chỉ ghi thêm**, **mở khóa ngoại lệ bắt buộc lý do + ghi Audit Log**).

## 1.1. Phân quyền theo vai trò
| Thao tác | `DOCTOR` | `NURSE` | `MANAGER` | `PHARMACIST` | `RECEPTIONIST` / `ADMIN` |
|---|:---:|:---:|:---:|:---:|:---:|
| Xem bệnh án & đơn thuốc | ✅ (BN phân công) | ✅ (BN phân công) | ✅ (Tất cả) | Chỉ xem dị ứng & đơn | ❌ Cấm |
| Bắt đầu khám (`WAITING` → `IN_PROGRESS`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Nhập/sửa chỉ số sinh hiệu (khi chưa khóa) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Thêm/xóa chẩn đoán ICD-10 (khi chưa khóa) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Kê/gỡ thuốc trong đơn (khi chưa khóa) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Khóa bệnh án (`COMPLETED` + `is_locked=true`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Thêm ghi chú bổ sung (Addendum) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Mở khóa ngoại lệ (Unlock + lý do) | ❌ | ❌ | ✅ | ❌ | ❌ |
| In đơn thuốc | ✅ | ✅ | ✅ | ✅ | ❌ |

---

# 2. Luồng nghiệp vụ & Kiểm tra an toàn kê đơn

## 2.1. Vòng đời lượt khám (EMR State Machine)
```mermaid
stateDiagram-v2
    [*] --> WAITING: Check-in
    WAITING --> IN_PROGRESS: Bác sĩ bấm Bắt đầu khám
    IN_PROGRESS --> IN_PROGRESS: Điều dưỡng/Bác sĩ đo sinh hiệu, thêm ICD-10, kê đơn
    IN_PROGRESS --> COMPLETED: Bác sĩ Khóa bệnh án (is_locked=true)
    COMPLETED --> COMPLETED: Bác sĩ thêm Addendum (không sửa gốc)
    COMPLETED --> IN_PROGRESS: Quản lý Mở khóa (bắt buộc lý do + Audit Log)
```

## 2.2. Luồng kiểm tra an toàn khi kê thuốc
```mermaid
flowchart TD
    A[Bác sĩ chọn thuốc + SL + cách dùng] --> B{SL > 0?}
    B -- Không --> E1[Báo lỗi số lượng]
    B -- Có --> C{SL <= Tồn kho?}
    C -- Không --> E2[Chặn: Không đủ tồn kho]
    C -- Có --> D{Hoạt chất nằm trong dị ứng BN?}
    D -- Có --> E3[Chặn: Cảnh báo dị ứng]
    D -- Không --> F{Trùng hoạt chất với thuốc trong đơn?}
    F -- Có --> W1[Cảnh báo vàng: Đổi thuốc hoặc xác nhận vẫn thêm]
    F -- Không --> OK[Lưu dòng thuốc + ghi Audit Log]
    W1 -- Xác nhận --> OK
```

---

# 3. Thiết kế dữ liệu (MySQL — tái sử dụng schema sẵn có)
Tất cả các bảng đã có trong [medicore_his_mysql.sql](file:///c:/Users/a/Documents/Y%20t%E1%BA%BF%20v%C3%A0%20Ch%C4%83m%20s%C3%B3c%20s%E1%BB%A9c%20kh%E1%BB%8Fe/database/medicore_his_mysql.sql):
- `encounters` (`status`, `vital_bp`, `vital_temp`, `vital_hr`, `is_locked`, `locked_at`, `locked_by`, `unlock_reason`)
- `diagnoses` (`encounter_id`, `icd10_code`, `disease_name`, `diagnosis_type`)
- `medicines` (`medicine_code`, `medicine_name`, `active_ingredient`, `unit`, `unit_price`, `stock_quantity`)
- `prescriptions` (`prescription_code`, `encounter_id`, `doctor_id`, `status`)
- `prescription_details` (`prescription_id`, `medicine_id`, `quantity`, `dosage`, `usage_instruction`)
- `patient_allergies` (`patient_id`, `allergen`, `severity`)
- `encounter_addendums` (`encounter_id`, `author_id`, `note`)
- `audit_logs` (append-only)

---

# 4. Thiết kế REST API Contract (Backend Spring Boot 4)
| Method & Endpoint | Quyền (`@PreAuthorize`) | Mô tả & Rule |
|---|---|---|
| `GET /api/catalog/icd10?q=` | `EMR_PHI_READ` | Tìm kiếm mã ICD-10 |
| `GET /api/catalog/medicines?q=` | `PRESCRIPTION_WRITE` hoặc `EMR_PHI_READ` | Lấy danh mục thuốc & tồn kho hiện tại |
| `GET /api/encounters/{id}/emr` | `EMR_PHI_READ` | Xem chi tiết lượt khám, sinh hiệu, chẩn đoán, đơn thuốc, addendum (ghi log `READ`; `DOCTOR` chỉ xem BN được phân công) |
| `POST /api/encounters/{id}/start` | `EMR_PHI_WRITE` (`DOCTOR`) | Chuyển `WAITING` → `IN_PROGRESS` |
| `PUT /api/encounters/{id}/vitals` | `EMR_PHI_WRITE` | Cập nhật sinh hiệu (chặn nếu `is_locked=true` → `409`) |
| `POST /api/encounters/{id}/diagnoses` | `EMR_PHI_WRITE` (`DOCTOR`) | Thêm chẩn đoán ICD-10 (chặn nếu `is_locked=true`) |
| `DELETE /api/encounters/{id}/diagnoses/{icd10}` | `EMR_PHI_WRITE` (`DOCTOR`) | Gỡ chẩn đoán khi hồ sơ đang mở |
| `POST /api/encounters/{id}/prescriptions/items` | `PRESCRIPTION_WRITE` | Kê thuốc: **validate tồn kho + dị ứng (`409`) + trùng hoạt chất (`confirmDuplicate`)** |
| `DELETE /api/encounters/{id}/prescriptions/items/{itemId}` | `PRESCRIPTION_WRITE` | Gỡ dòng thuốc khi đơn chưa khóa |
| `POST /api/encounters/{id}/lock` | `EMR_LOCK_SIGNOFF` | Khóa bệnh án (`COMPLETED`, `is_locked=true`, ghi log `LOCK`) |
| `POST /api/encounters/{id}/addendums` | `EMR_ADDENDUM_CREATE` | Thêm ghi chú bổ sung (không sửa gốc, ghi log `ADDENDUM`) |
| `POST /api/encounters/{id}/unlock` | `EMR_UNLOCK` | Chỉ `MANAGER` mở khóa, bắt buộc `reason` (ghi log `UNLOCK`) |

---

# 5. Danh sách Task triển khai (Backlog)

## A. Frontend (`apps/`)
- [x] **FE-EMR-01** Tạo danh mục ICD-10 & thuốc mẫu (`apps/src/data/medicalCatalog.ts`). *(Đã làm)*
- [x] **FE-EMR-02** Giao diện chọn lượt khám, bắt đầu khám, nhập sinh hiệu (Bác sĩ/Điều dưỡng). *(Đã làm)*
- [x] **FE-EMR-03** Giao diện thêm/xóa chẩn đoán ICD-10 (chỉ Bác sĩ khi chưa khóa). *(Đã làm)*
- [x] **FE-EMR-04** Giao diện kê đơn thuốc + 3 chốt an toàn (dị ứng, trùng hoạt chất, tồn kho). *(Đã làm)*
- [x] **FE-EMR-05** Modal xem trước & in đơn thuốc (`window.print()`). *(Đã làm)*
- [ ] **FE-EMR-06** Nối toàn bộ các thao tác trên vào API thật của Backend thay vì React state (khi Backend hoàn tất).

## B. Backend (`backend/` — Spring Boot 4 + Spring Security + MySQL)
- [x] **BE-EMR-01** Tạo Entities & Repositories: `Encounter`, `Diagnosis`, `Medicine`, `Prescription`, `PrescriptionDetail`, `PatientAllergy`, `EncounterAddendum`. *(Đã làm)*
- [x] **BE-EMR-02** Viết `CatalogController` (`GET /api/catalog/icd10`, `GET /api/catalog/medicines`). *(Đã làm)*
- [x] **BE-EMR-03** Xử lý nghiệp vụ: kiểm tra `is_locked`, kiểm tra quyền `Assigned Only` cho `DOCTOR`, kiểm tra dị ứng/trùng hoạt chất/tồn kho trong transaction. *(Đã tích hợp trong `EmrController`)*
- [x] **BE-EMR-04** Viết `EmrController` cho toàn bộ endpoint ở Mục 4 kèm `@PreAuthorize` và ghi `audit_logs` (`READ`, `CREATE`, `UPDATE`, `LOCK`, `ADDENDUM`, `UNLOCK`, `ACCESS_DENIED`). *(Đã làm)*
- [x] **BE-EMR-05** Bổ sung `@media print` CSS chuẩn trên Frontend để in đơn thuốc sạch đẹp. *(Đã làm)*

## C. Database & Kiểm thử (QA)
- [x] **DB-EMR-01** Bổ sung thêm 6 thuốc còn lại (`Efferalgan`, `Aspirin`, `Ibuprofen`, `Losartan`, `Cetirizine`, `Omeprazole` tồn 8) vào `database/medicore_his_mysql.sql`. *(Đã làm)*
- [ ] **QA-EMR-01** Test Bác sĩ kê `Amoxicillin 500mg` cho BN dị ứng `Penicillin` → bị chặn `409`.
- [ ] **QA-EMR-02** Test kê trùng hoạt chất `Paracetamol` → hiện cảnh báo xác nhận.
- [ ] **QA-EMR-03** Test kê `Omeprazole 20mg` SL > 8 → bị chặn thiếu tồn kho.
- [ ] **QA-EMR-04** Test sửa bệnh án sau khi đã **Khóa** → bị chặn `409`; chỉ thêm được Addendum; chỉ `MANAGER` mở khóa được.
- [ ] **QA-EMR-05** Test `NURSE` chỉ sửa được sinh hiệu, không thêm được ICD-10 hay kê đơn (`403`).
- [ ] **QA-EMR-06** Test `RECEPTIONIST` / `ADMIN` truy cập API EMR → `403` + ghi `ACCESS_DENIED`.
