-- =====================================================================
-- MediCore HIS - MySQL 8.x Schema & Seed Data (Ready to Import)
-- Charset: utf8mb4 / Collation: utf8mb4_unicode_ci
-- Stack: Java JDK 17 + Spring Boot 4 + Spring Security + Gradle + Vite
-- Note: Demo password hash below is a valid BCrypt placeholder for local
--       seeding. Recommend verifying/updating via Spring Boot BCrypt
--       PasswordEncoder on first startup (DataInitializer) if needed.
-- =====================================================================

SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;

CREATE DATABASE IF NOT EXISTS `medicore_his`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `medicore_his`;

SET FOREIGN_KEY_CHECKS = 0;

-- Drop existing tables in reverse dependency order for clean re-import
DROP TABLE IF EXISTS `doctor_leave_requests`;
DROP TABLE IF EXISTS `doctor_schedules`;
DROP TABLE IF EXISTS `audit_logs`;
DROP TABLE IF EXISTS `encounter_addendums`;
DROP TABLE IF EXISTS `prescription_details`;
DROP TABLE IF EXISTS `prescriptions`;
DROP TABLE IF EXISTS `diagnoses`;
DROP TABLE IF EXISTS `encounters`;
DROP TABLE IF EXISTS `appointments`;
DROP TABLE IF EXISTS `patient_allergies`;
DROP TABLE IF EXISTS `patients`;
DROP TABLE IF EXISTS `medicines`;
DROP TABLE IF EXISTS `clinic_rooms`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `departments`;
DROP TABLE IF EXISTS `role_permissions`;
DROP TABLE IF EXISTS `permissions`;
DROP TABLE IF EXISTS `roles`;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- 1. RBAC & AUTH TABLES
-- =====================================================================

CREATE TABLE `roles` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `role_code` VARCHAR(32) NOT NULL UNIQUE,
  `role_name` VARCHAR(100) NOT NULL,
  `description` VARCHAR(255) NULL,
  `is_system` BOOLEAN NOT NULL DEFAULT TRUE,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE `permissions` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `permission_code` VARCHAR(64) NOT NULL UNIQUE,
  `module_name` VARCHAR(64) NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `is_phi_sensitive` BOOLEAN NOT NULL DEFAULT FALSE
) ENGINE=InnoDB;

CREATE TABLE `role_permissions` (
  `role_id` BIGINT NOT NULL,
  `permission_id` BIGINT NOT NULL,
  `scope_type` ENUM('ALL','ASSIGNED_ONLY','OWN_ONLY','LIMITED','CONDITIONAL') NOT NULL DEFAULT 'ALL',
  PRIMARY KEY (`role_id`, `permission_id`),
  CONSTRAINT `fk_rp_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`),
  CONSTRAINT `fk_rp_permission` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`)
) ENGINE=InnoDB;

CREATE TABLE `departments` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `dept_code` VARCHAR(32) NOT NULL UNIQUE,
  `dept_name` VARCHAR(120) NOT NULL,
  `description` VARCHAR(255) NULL,
  `is_active` BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE `users` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(64) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(120) NULL UNIQUE,
  `phone` VARCHAR(20) NULL,
  `role_id` BIGINT NOT NULL,
  `department_id` BIGINT NULL,
  `is_active` BOOLEAN NOT NULL DEFAULT TRUE,
  `is_locked` BOOLEAN NOT NULL DEFAULT FALSE,
  `failed_login_attempts` INT NOT NULL DEFAULT 0,
  `last_login_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_users_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`),
  CONSTRAINT `fk_users_dept` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`)
) ENGINE=InnoDB;

CREATE TABLE `clinic_rooms` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `room_code` VARCHAR(20) NOT NULL UNIQUE,
  `room_name` VARCHAR(120) NOT NULL,
  `department_id` BIGINT NOT NULL,
  `doctor_id` BIGINT NULL,
  `status` ENUM('ACTIVE','BUSY','OVERLOADED','PAUSED') NOT NULL DEFAULT 'ACTIVE',
  `max_capacity_per_shift` INT NOT NULL DEFAULT 20,
  CONSTRAINT `fk_room_dept` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`),
  CONSTRAINT `fk_room_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB;

-- =====================================================================
-- 2. PATIENT & CLINICAL CORE TABLES (PAM, SCHEDULING, EMR)
-- =====================================================================

CREATE TABLE `patients` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `patient_code` VARCHAR(32) NOT NULL UNIQUE,
  `full_name` VARCHAR(120) NOT NULL,
  `dob` DATE NOT NULL,
  `gender` ENUM('MALE','FEMALE','OTHER') NOT NULL,
  `cccd` VARCHAR(20) NOT NULL UNIQUE,
  `phone` VARCHAR(20) NOT NULL,
  `address` VARCHAR(255) NULL,
  `emergency_contact` VARCHAR(160) NULL,
  `bhyt_number` VARCHAR(32) NULL UNIQUE,
  `bhyt_valid_to` DATE NULL,
  `bhyt_status` ENUM('VALID','EXPIRED','SELF_PAY') NOT NULL DEFAULT 'SELF_PAY',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_patients_phone` (`phone`),
  INDEX `idx_patients_name` (`full_name`)
) ENGINE=InnoDB;

CREATE TABLE `patient_allergies` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `patient_id` BIGINT NOT NULL,
  `allergen` VARCHAR(120) NOT NULL,
  `severity` ENUM('MILD','MODERATE','SEVERE') NOT NULL DEFAULT 'MODERATE',
  `notes` VARCHAR(255) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_allergy_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`id`)
) ENGINE=InnoDB;

CREATE TABLE `appointments` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `patient_id` BIGINT NOT NULL,
  `doctor_id` BIGINT NOT NULL,
  `department_id` BIGINT NOT NULL,
  `appointment_date` DATE NOT NULL,
  `time_slot` VARCHAR(10) NOT NULL,
  `reason` VARCHAR(255) NULL,
  `status` ENUM('PENDING','CONFIRMED','CHECKED_IN','CANCELLED') NOT NULL DEFAULT 'CONFIRMED',
  `cancel_reason` VARCHAR(255) NULL,
  `created_by` BIGINT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_apt_doc_date_slot` (`doctor_id`, `appointment_date`, `time_slot`),
  CONSTRAINT `fk_apt_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`id`),
  CONSTRAINT `fk_apt_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_apt_dept` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`),
  CONSTRAINT `fk_apt_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB;

CREATE TABLE `encounters` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `encounter_code` VARCHAR(32) NOT NULL UNIQUE,
  `queue_number` INT NOT NULL,
  `patient_id` BIGINT NOT NULL,
  `doctor_id` BIGINT NOT NULL,
  `room_id` BIGINT NOT NULL,
  `appointment_id` BIGINT NULL,
  `visit_date` DATE NOT NULL,
  `check_in_time` TIME NOT NULL,
  `reason` VARCHAR(255) NULL,
  `status` ENUM('WAITING','IN_PROGRESS','COMPLETED','CANCELLED') NOT NULL DEFAULT 'WAITING',
  `cancel_reason` VARCHAR(255) NULL,
  `vital_bp` VARCHAR(32) NULL,
  `vital_temp` VARCHAR(16) NULL,
  `vital_hr` VARCHAR(16) NULL,
  `is_locked` BOOLEAN NOT NULL DEFAULT FALSE,
  `locked_at` DATETIME NULL,
  `locked_by` BIGINT NULL,
  `unlock_reason` VARCHAR(255) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_enc_date_status` (`visit_date`, `status`),
  UNIQUE KEY `uk_enc_date_queue` (`visit_date`, `queue_number`),
  CONSTRAINT `fk_enc_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`id`),
  CONSTRAINT `fk_enc_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_enc_room` FOREIGN KEY (`room_id`) REFERENCES `clinic_rooms` (`id`),
  CONSTRAINT `fk_enc_apt` FOREIGN KEY (`appointment_id`) REFERENCES `appointments` (`id`),
  CONSTRAINT `fk_enc_locked_by` FOREIGN KEY (`locked_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB;

CREATE TABLE `diagnoses` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `encounter_id` BIGINT NOT NULL,
  `icd10_code` VARCHAR(16) NOT NULL,
  `disease_name` VARCHAR(255) NOT NULL,
  `diagnosis_type` ENUM('PRIMARY','SECONDARY') NOT NULL DEFAULT 'PRIMARY',
  `notes` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_dx_encounter` FOREIGN KEY (`encounter_id`) REFERENCES `encounters` (`id`)
) ENGINE=InnoDB;

CREATE TABLE `medicines` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `medicine_code` VARCHAR(32) NOT NULL UNIQUE,
  `medicine_name` VARCHAR(160) NOT NULL,
  `active_ingredient` VARCHAR(160) NOT NULL,
  `unit` VARCHAR(32) NOT NULL,
  `unit_price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `stock_quantity` INT NOT NULL DEFAULT 0,
  `is_active` BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE `prescriptions` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `prescription_code` VARCHAR(32) NOT NULL UNIQUE,
  `encounter_id` BIGINT NOT NULL,
  `doctor_id` BIGINT NOT NULL,
  `status` ENUM('DRAFT','FINALIZED','DISPENSED') NOT NULL DEFAULT 'DRAFT',
  `note` VARCHAR(255) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_rx_encounter` FOREIGN KEY (`encounter_id`) REFERENCES `encounters` (`id`),
  CONSTRAINT `fk_rx_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB;

CREATE TABLE `prescription_details` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `prescription_id` BIGINT NOT NULL,
  `medicine_id` BIGINT NOT NULL,
  `quantity` INT NOT NULL,
  `dosage` VARCHAR(120) NOT NULL,
  `usage_instruction` VARCHAR(255) NOT NULL,
  CONSTRAINT `fk_rxd_rx` FOREIGN KEY (`prescription_id`) REFERENCES `prescriptions` (`id`),
  CONSTRAINT `fk_rxd_med` FOREIGN KEY (`medicine_id`) REFERENCES `medicines` (`id`)
) ENGINE=InnoDB;

CREATE TABLE `encounter_addendums` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `encounter_id` BIGINT NOT NULL,
  `author_id` BIGINT NOT NULL,
  `note` TEXT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_add_encounter` FOREIGN KEY (`encounter_id`) REFERENCES `encounters` (`id`),
  CONSTRAINT `fk_add_author` FOREIGN KEY (`author_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB;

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
) ENGINE=InnoDB;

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
) ENGINE=InnoDB;

-- =====================================================================
-- 3. APPEND-ONLY AUDIT LOG
-- =====================================================================

CREATE TABLE `audit_logs` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `actor_id` BIGINT NULL,
  `actor_name` VARCHAR(120) NOT NULL,
  `role_code` VARCHAR(32) NOT NULL,
  `action_type` ENUM('LOGIN','LOGOUT','READ','CREATE','UPDATE','LOCK','ADDENDUM','UNLOCK','ACCESS_DENIED','RBAC_CHANGE','AI_ASSISTANT_ACTION') NOT NULL,
  `entity_name` VARCHAR(64) NOT NULL,
  `entity_id` VARCHAR(64) NOT NULL,
  `old_value` JSON NULL,
  `new_value` JSON NULL,
  `summary` VARCHAR(500) NOT NULL,
  `ip_address` VARCHAR(45) NULL,
  `result` ENUM('SUCCESS','DENIED') NOT NULL DEFAULT 'SUCCESS',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_audit_created` (`created_at`),
  INDEX `idx_audit_action` (`action_type`, `result`),
  INDEX `idx_audit_entity` (`entity_name`, `entity_id`)
) ENGINE=InnoDB;

-- =====================================================================
-- 4. SEED DATA
-- =====================================================================

INSERT INTO `roles` (`id`, `role_code`, `role_name`, `description`) VALUES
  (1, 'ADMIN', 'Quản trị viên hệ thống', 'Quản lý người dùng, ma trận phân quyền RBAC và nhật ký hệ thống'),
  (2, 'MANAGER', 'Quản lý phòng khám', 'Giám sát phòng khám, điều phối và mở khóa bệnh án ngoại lệ'),
  (3, 'DOCTOR', 'Bác sĩ khám chính', 'Khám bệnh, chẩn đoán ICD-10, kê đơn, Sign-off và thêm Addendum'),
  (4, 'RECEPTIONIST', 'Lễ tân / Điều phối viên', 'Tiếp đón bệnh nhân, kiểm tra BHYT, đặt lịch, check-in hàng đợi'),
  (5, 'NURSE', 'Điều dưỡng', 'Đo sinh hiệu, ghi chú chăm sóc bệnh nhân được phân công'),
  (6, 'PHARMACIST', 'Dược sĩ / Thủ kho', 'Kiểm tra dị ứng, xem đơn đã thanh toán, cấp phát thuốc'),
  (7, 'AI_ASSISTANT', 'Trợ lý hành chính y tế (AI)', 'Tài khoản hệ thống chỉ hỗ trợ hành chính, cấm truy cập PHI');

INSERT INTO `permissions` (`id`, `permission_code`, `module_name`, `description`, `is_phi_sensitive`) VALUES
  (1,  'PATIENT_PII_READ',    'PII',          'Xem thông tin định danh bệnh nhân', FALSE),
  (2,  'PATIENT_PII_CREATE',  'PII',          'Tạo hồ sơ bệnh nhân mới', FALSE),
  (3,  'PATIENT_PII_UPDATE',  'PII',          'Cập nhật thông tin hành chính/BHYT bệnh nhân', FALSE),
  (4,  'APPOINTMENT_READ',    'SCHEDULING',   'Xem lịch hẹn khám', FALSE),
  (5,  'APPOINTMENT_CREATE',  'SCHEDULING',   'Đặt lịch hẹn khám mới', FALSE),
  (6,  'APPOINTMENT_UPDATE',  'SCHEDULING',   'Duyệt/đổi/hủy lịch hẹn', FALSE),
  (7,  'QUEUE_READ',          'CLINIC',       'Xem hàng đợi & tình trạng phòng khám', FALSE),
  (8,  'QUEUE_CHECKIN',       'CLINIC',       'Check-in bệnh nhân & cấp số thứ tự', FALSE),
  (9,  'QUEUE_UPDATE_STATUS', 'CLINIC',       'Gọi khám / Hoàn tất / Hủy lượt khám WAITING', FALSE),
  (10, 'EMR_PHI_READ',        'EMR',          'Xem bệnh án, chẩn đoán, cận lâm sàng (PHI)', TRUE),
  (11, 'EMR_PHI_WRITE',       'EMR',          'Nhập/sửa chẩn đoán, sinh hiệu khi hồ sơ mở', TRUE),
  (12, 'EMR_LOCK_SIGNOFF',    'EMR',          'Sign-off và khóa bệnh án', TRUE),
  (13, 'EMR_ADDENDUM_CREATE', 'EMR',          'Bổ sung Addendum (append-only)', TRUE),
  (14, 'EMR_UNLOCK',          'EMR',          'Mở khóa ngoại lệ hồ sơ đã Sign-off', TRUE),
  (15, 'PRESCRIPTION_READ',   'PRESCRIPTION', 'Xem đơn thuốc (PHI)', TRUE),
  (16, 'PRESCRIPTION_WRITE',  'PRESCRIPTION', 'Kê đơn thuốc mới khi hồ sơ mở', TRUE),
  (17, 'ADMIN_USER_MANAGE',   'ADMIN',        'Quản lý tài khoản nhân viên', FALSE),
  (18, 'ADMIN_RBAC_MANAGE',   'ADMIN',        'Cấu hình ma trận phân quyền RBAC', FALSE),
  (19, 'AUDIT_LOG_READ',      'AUDIT',        'Tra cứu nhật ký Audit Log (append-only)', FALSE);

-- ADMIN
INSERT INTO `role_permissions` VALUES
  (1, 17, 'ALL'), (1, 18, 'ALL'), (1, 19, 'ALL');

-- MANAGER
INSERT INTO `role_permissions` VALUES
  (2, 1, 'ALL'), (2, 3, 'ALL'),
  (2, 4, 'ALL'), (2, 5, 'ALL'), (2, 6, 'ALL'),
  (2, 7, 'ALL'), (2, 8, 'ALL'), (2, 9, 'ALL'),
  (2, 10, 'ALL'), (2, 14, 'ALL'), (2, 15, 'ALL'),
  (2, 19, 'LIMITED');

-- DOCTOR (Assigned Only, NO Clinic Queue / Check-in / Create Patient)
INSERT INTO `role_permissions` VALUES
  (3, 1, 'ASSIGNED_ONLY'), (3, 4, 'ASSIGNED_ONLY'),
  (3, 10, 'ASSIGNED_ONLY'), (3, 11, 'ASSIGNED_ONLY'),
  (3, 12, 'ASSIGNED_ONLY'), (3, 13, 'ASSIGNED_ONLY'),
  (3, 15, 'ASSIGNED_ONLY'), (3, 16, 'ASSIGNED_ONLY');

-- RECEPTIONIST (NO PHI)
INSERT INTO `role_permissions` VALUES
  (4, 1, 'ALL'), (4, 2, 'ALL'), (4, 3, 'ALL'),
  (4, 4, 'ALL'), (4, 5, 'ALL'), (4, 6, 'ALL'),
  (4, 7, 'ALL'), (4, 8, 'ALL'), (4, 9, 'ALL');

-- NURSE (Read-only Queue/Schedule + Assigned Care)
INSERT INTO `role_permissions` VALUES
  (5, 1, 'ASSIGNED_ONLY'), (5, 4, 'ASSIGNED_ONLY'),
  (5, 7, 'ALL'),
  (5, 10, 'ASSIGNED_ONLY'), (5, 11, 'LIMITED'),
  (5, 15, 'ASSIGNED_ONLY');

-- PHARMACIST
INSERT INTO `role_permissions` VALUES
  (6, 1, 'LIMITED'), (6, 10, 'LIMITED'), (6, 15, 'ALL');

-- AI_ASSISTANT (STRICTLY NO PHI)
INSERT INTO `role_permissions` VALUES
  (7, 1, 'CONDITIONAL'), (7, 4, 'CONDITIONAL'),
  (7, 5, 'CONDITIONAL'), (7, 6, 'CONDITIONAL');

INSERT INTO `departments` (`id`, `dept_code`, `dept_name`, `description`) VALUES
  (1, 'NOI',  'Nội tổng quát', 'Khám & điều trị nội khoa ngoại trú'),
  (2, 'NHI',  'Nhi khoa',      'Khám & tư vấn sức khỏe trẻ em'),
  (3, 'TIM',  'Tim mạch',      'Chẩn đoán và theo dõi bệnh lý tim mạch'),
  (4, 'TMH',  'Tai Mũi Họng',  'Khám chuyên khoa tai mũi họng'),
  (5, 'DAL',  'Da liễu',       'Khám & điều trị bệnh da liễu'),
  (6, 'HANH', 'Hành chính',    'Tiếp đón, điều phối và quản trị hệ thống');

-- BCrypt hash below represents a sample hash; replace/reset via Spring Boot BCryptPasswordEncoder if needed.
-- Demo credentials documented in docs/SRS_MediCore_HIS.md & docs/TASK_BREAKDOWN.md
INSERT INTO `users` (`id`, `username`, `password_hash`, `full_name`, `email`, `phone`, `role_id`, `department_id`, `is_active`, `is_locked`, `failed_login_attempts`) VALUES
  (1, 'admin',        '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiZ0rF6z8Z6z8Z6z8Z6z8Z6z8Z6z8Z6', 'Trần Quản Trị',     'admin@medicore.vn',    '0900000001', 1, 6, TRUE, FALSE, 0),
  (2, 'manager',      '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiZ0rF6z8Z6z8Z6z8Z6z8Z6z8Z6z8Z6', 'ThS. Phạm Minh Khôi','manager@medicore.vn', '0900000002', 2, 6, TRUE, FALSE, 0),
  (3, 'bs_huy',       '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiZ0rF6z8Z6z8Z6z8Z6z8Z6z8Z6z8Z6', 'BS. Lê Quang Huy',  'huy.lq@medicore.vn',   '0900000003', 3, 1, TRUE, FALSE, 0),
  (4, 'bs_maianh',    '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiZ0rF6z8Z6z8Z6z8Z6z8Z6z8Z6z8Z6', 'BS. Đỗ Mai Anh',    'anh.dm@medicore.vn',   '0900000004', 3, 2, TRUE, FALSE, 0),
  (5, 'bs_trong',     '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiZ0rF6z8Z6z8Z6z8Z6z8Z6z8Z6z8Z6', 'BS. Vũ Đức Trọng',  'trong.vd@medicore.vn', '0900000005', 3, 3, TRUE, FALSE, 0),
  (6, 'bs_bao',       '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiZ0rF6z8Z6z8Z6z8Z6z8Z6z8Z6z8Z6', 'BS. Trần Quốc Bảo', 'bao.tq@medicore.vn',   '0900000006', 3, 4, TRUE, FALSE, 0),
  (7, 'bs_yen',       '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiZ0rF6z8Z6z8Z6z8Z6z8Z6z8Z6z8Z6', 'BS. Nguyễn Hải Yến','yen.nh@medicore.vn',   '0900000007', 3, 5, TRUE, FALSE, 0),
  (8, 'receptionist', '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiZ0rF6z8Z6z8Z6z8Z6z8Z6z8Z6z8Z6', 'Nguyễn Thu Hà',     'ha.nt@medicore.vn',    '0900000008', 4, 6, TRUE, FALSE, 0),
  (9, 'nurse',        '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiZ0rF6z8Z6z8Z6z8Z6z8Z6z8Z6z8Z6', 'ĐD. Lê Thị Thảo',   'thao.lt@medicore.vn',  '0900000009', 5, 1, TRUE, FALSE, 0),
  (10,'pharmacist',   '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiZ0rF6z8Z6z8Z6z8Z6z8Z6z8Z6z8Z6', 'DS. Ngô Hoàng Anh', 'anh.nh@medicore.vn',   '0900000010', 6, 6, TRUE, FALSE, 0);

INSERT INTO `clinic_rooms` (`id`, `room_code`, `room_name`, `department_id`, `doctor_id`, `status`, `max_capacity_per_shift`) VALUES
  (1, 'P.101', 'Nội tổng quát', 1, 3, 'BUSY',       20),
  (2, 'P.102', 'Nhi khoa',      2, 4, 'ACTIVE',     18),
  (3, 'P.103', 'Tim mạch',      3, 5, 'OVERLOADED', 12),
  (4, 'P.201', 'Tai Mũi Họng',  4, 6, 'ACTIVE',     16),
  (5, 'P.202', 'Da liễu',       5, 7, 'PAUSED',     15);

INSERT INTO `patients` (`id`, `patient_code`, `full_name`, `dob`, `gender`, `cccd`, `phone`, `address`, `emergency_contact`, `bhyt_number`, `bhyt_valid_to`, `bhyt_status`) VALUES
  (1, 'BN-20261222-0014', 'Trần Văn Minh',   '1984-04-15', 'MALE',   '079084001234', '0908123456', '124 Nguyễn Thị Minh Khai, Quận 3, TP.HCM', 'Trần Thị Mai (Vợ) — 0908654321',  'DN479084001234', '2027-06-30', 'VALID'),
  (2, 'BN-20261222-0015', 'Phạm Thị Lan',    '1997-08-22', 'FEMALE', '079197004521', '0912345678', '45 Lê Văn Sỹ, Phú Nhuận, TP.HCM',          'Phạm Văn Hùng (Cha) — 0918765432','GD479197004521', '2027-03-15', 'VALID'),
  (3, 'BN-20261222-0016', 'Lê Hoàng Nam',    '1968-11-09', 'MALE',   '079068008810', '0987654321', '89 Hai Bà Trưng, Quận 1, TP.HCM',          'Lê Minh Anh (Con) — 0977112233',  'HT379068008810', '2026-10-01', 'EXPIRED'),
  (4, 'BN-20261222-0017', 'Nguyễn Bảo Châu', '1992-02-14', 'FEMALE', '079192003309', '0933221100', '12 Phan Xích Long, Bình Thạnh, TP.HCM',    'Nguyễn Văn Sơn — 0933001122',     NULL,             NULL,         'SELF_PAY'),
  (5, 'BN-20261222-0018', 'Võ Minh Tuấn',    '1975-09-30', 'MALE',   '079075009942', '0944556677', '210 Cách Mạng Tháng 8, Quận 10, TP.HCM',   'Võ Thị Thu — 0944778899',         'DN479075009942', '2027-12-31', 'VALID'),
  (6, 'BN-20261222-0012', 'Hoàng Thị Hạnh',  '1961-07-05', 'FEMALE', '079161002017', '0909887766', '56 Võ Văn Tần, Quận 3, TP.HCM',            'Hoàng Quốc Việt — 0909665544',    'HT379161002017', '2027-09-30', 'VALID');

INSERT INTO `patient_allergies` (`patient_id`, `allergen`, `severity`, `notes`) VALUES
  (1, 'Penicillin', 'SEVERE',   'Nổi mề đay, khó thở'),
  (3, 'Aspirin',    'MODERATE', 'Đau dạ dày cấp'),
  (6, 'Ibuprofen',  'MODERATE', 'Phát ban nhẹ');

INSERT INTO `medicines` (`id`, `medicine_code`, `medicine_name`, `active_ingredient`, `unit`, `unit_price`, `stock_quantity`) VALUES
  (1,  'MED-001', 'Paracetamol 500mg',        'Paracetamol',             'Viên', 1500.00, 500),
  (2,  'MED-002', 'Amlodipine 5mg',           'Amlodipine',              'Viên', 3500.00, 300),
  (3,  'MED-003', 'Acetylcysteine 200mg',     'Acetylcysteine',          'Gói',  4200.00, 200),
  (4,  'MED-004', 'Amoxicillin 500mg',        'Penicillin',              'Viên', 3000.00, 150),
  (5,  'MED-005', 'Efferalgan 500mg (sủi)',   'Paracetamol',             'Viên', 4500.00, 120),
  (6,  'MED-006', 'Aspirin 81mg',             'Aspirin',                 'Viên', 1800.00, 120),
  (7,  'MED-007', 'Ibuprofen 400mg',          'Ibuprofen',               'Viên', 2500.00, 180),
  (8,  'MED-008', 'Losartan 50mg',            'Losartan',                'Viên', 4000.00, 150),
  (9,  'MED-009', 'Cetirizine 10mg',          'Cetirizine',              'Viên', 1200.00, 260),
  (10, 'MED-010', 'Omeprazole 20mg',          'Omeprazole',              'Viên', 3800.00, 8),
  (11, 'MED-011', 'Meloxicam 7.5mg',          'Meloxicam',               'Viên', 2800.00, 140),
  (12, 'MED-012', 'Celecoxib 200mg',          'Celecoxib',               'Viên', 5500.00, 95),
  (13, 'MED-013', 'Augmentin 625mg',          'Amoxicillin/Clavulanate', 'Viên', 11000.00, 110),
  (14, 'MED-014', 'Cefuroxim 500mg',          'Cefuroxime',              'Viên', 8500.00, 130),
  (15, 'MED-015', 'Azithromycin 500mg',       'Azithromycin',            'Viên', 9500.00, 80),
  (16, 'MED-016', 'Ambroxol 30mg',            'Ambroxol',                'Viên', 1800.00, 180),
  (17, 'MED-017', 'Loratadine 10mg',          'Loratadine',              'Viên', 1500.00, 240),
  (18, 'MED-018', 'Fexofenadine 180mg',       'Fexofenadine',            'Viên', 4800.00, 160),
  (19, 'MED-019', 'Atorvastatin 20mg',        'Atorvastatin',            'Viên', 5200.00, 170),
  (20, 'MED-020', 'Metformin 850mg',          'Metformin',               'Viên', 2200.00, 220),
  (21, 'MED-021', 'Esomeprazole 40mg',        'Esomeprazole',            'Viên', 7500.00, 120),
  (22, 'MED-022', 'Domperidone 10mg',         'Domperidone',             'Viên', 2100.00, 190),
  (23, 'MED-023', 'Smecta (Diosmectite 3g)',  'Diosmectite',             'Gói',  4900.00, 160),
  (24, 'MED-024', 'Oresol (gói bù điện giải)','Electrolytes',            'Gói',  2000.00, 300),
  (25, 'MED-025', 'Vitamin C 500mg',          'Ascorbic Acid',           'Viên', 1000.00, 400),
  (26, 'MED-026', 'Berberin 100mg',           'Berberine',               'Viên', 1200.00, 250);

INSERT INTO `appointments` (`id`, `patient_id`, `doctor_id`, `department_id`, `appointment_date`, `time_slot`, `reason`, `status`, `created_by`) VALUES
  (1, 1, 3, 1, '2026-12-22', '08:00', 'Tái khám nội tổng quát',     'CHECKED_IN', 8),
  (2, 4, 3, 1, '2026-12-22', '08:30', 'Khám mới tổng quát',         'CONFIRMED',  8),
  (3, 2, 4, 2, '2026-12-22', '08:30', 'Khám định kỳ',               'CONFIRMED',  8),
  (4, 3, 5, 3, '2026-12-22', '08:00', 'Đau ngực, đo điện tim',      'CONFIRMED',  8),
  (5, 6, 5, 3, '2026-12-22', '09:30', 'Tái khám huyết áp định kỳ',  'CONFIRMED',  8),
  (6, 5, 4, 2, '2026-12-22', '09:00', 'Chờ xác nhận khung giờ',     'PENDING',    8),
  (7, 1, 3, 1, '2026-12-22', '09:30', 'Đọc kết quả xét nghiệm máu', 'CONFIRMED',  8),
  (8, 4, 5, 3, '2026-12-22', '10:30', 'Tư vấn nhịp tim nhanh',      'PENDING',    8);

INSERT INTO `encounters` (`id`, `encounter_code`, `queue_number`, `patient_id`, `doctor_id`, `room_id`, `appointment_id`, `visit_date`, `check_in_time`, `reason`, `status`, `vital_bp`, `vital_temp`, `vital_hr`, `is_locked`, `locked_at`, `locked_by`) VALUES
  (1, 'ENC-20261222-014', 14, 1, 3, 1, 1,    '2026-12-22', '08:15:00', 'Đau rát họng, sốt nhẹ 2 ngày',   'COMPLETED',   '138/88 mmHg', '37.8 °C', '86 bpm', TRUE,  '2026-12-22 08:52:19', 3),
  (2, 'ENC-20261222-015', 15, 2, 4, 2, NULL, '2026-12-22', '08:22:00', 'Kiểm tra sức khỏe định kỳ',      'WAITING',     '115/75 mmHg', '36.7 °C', '78 bpm', FALSE, NULL, NULL),
  (3, 'ENC-20261222-016', 16, 3, 5, 3, NULL, '2026-12-22', '08:28:00', 'Đau tức ngực nhẹ khi gắng sức',  'WAITING',     '146/92 mmHg', '36.8 °C', '92 bpm', FALSE, NULL, NULL),
  (4, 'ENC-20261222-017', 17, 4, 3, 1, NULL, '2026-12-22', '08:35:00', 'Khám tổng quát theo yêu cầu',    'IN_PROGRESS', '118/76 mmHg', '36.6 °C', '74 bpm', FALSE, NULL, NULL),
  (5, 'ENC-20261222-018', 18, 5, 6, 4, NULL, '2026-12-22', '08:40:00', 'Nghẹt mũi, ù tai bên phải',      'WAITING',     NULL,          NULL,      NULL,     FALSE, NULL, NULL),
  (6, 'ENC-20261222-012', 12, 6, 4, 2, NULL, '2026-12-22', '07:55:00', 'Tái khám theo dõi ho khan',      'COMPLETED',   '125/80 mmHg', '36.9 °C', '76 bpm', TRUE,  '2026-12-22 08:25:00', 4);

INSERT INTO `diagnoses` (`encounter_id`, `icd10_code`, `disease_name`, `diagnosis_type`) VALUES
  (1, 'J02.9', 'Viêm họng cấp, không xác định', 'PRIMARY'),
  (1, 'I10',   'Tăng huyết áp vô căn',          'SECONDARY'),
  (4, 'Z00.0', 'Khám sức khỏe tổng quát',       'PRIMARY'),
  (6, 'R05',   'Ho',                            'PRIMARY');

INSERT INTO `prescriptions` (`id`, `prescription_code`, `encounter_id`, `doctor_id`, `status`, `note`) VALUES
  (1, 'RX-0089', 1, 3, 'FINALIZED', 'Tuân thủ liều dùng, tái khám sau 5 ngày'),
  (2, 'RX-0090', 6, 4, 'FINALIZED', 'Uống nhiều nước ấm');

INSERT INTO `prescription_details` (`prescription_id`, `medicine_id`, `quantity`, `dosage`, `usage_instruction`) VALUES
  (1, 1, 15, '1 viên/lần', 'Sáng 1, Trưa 1, Tối 1 sau ăn (khi sốt > 38.5°C)'),
  (1, 2, 30, '1 viên/ngày', 'Sáng 1 viên sau ăn sáng (duy trì huyết áp)'),
  (2, 3, 14, '1 gói/lần', 'Sáng 1, Tối 1 sau ăn');

INSERT INTO `encounter_addendums` (`encounter_id`, `author_id`, `note`) VALUES
  (1, 3, 'Hẹn bệnh nhân tái khám sau 5 ngày nếu còn sốt hoặc ho kéo dài. Không ghi đè chẩn đoán gốc.');

INSERT INTO `doctor_schedules` (`doctor_id`, `day_of_week`, `shift_type`, `start_time`, `end_time`, `room_id`) VALUES
  (3, 1, 'FULL_DAY',  '08:00:00', '16:30:00', 1),
  (3, 2, 'FULL_DAY',  '08:00:00', '16:30:00', 1),
  (3, 3, 'FULL_DAY',  '08:00:00', '16:30:00', 1),
  (3, 4, 'FULL_DAY',  '08:00:00', '16:30:00', 1),
  (3, 5, 'MORNING',   '08:00:00', '12:00:00', 1),
  (3, 6, 'OFF',       NULL,       NULL,       1),
  (3, 7, 'OFF',       NULL,       NULL,       1),
  (4, 1, 'FULL_DAY',  '08:00:00', '16:30:00', 2),
  (4, 2, 'FULL_DAY',  '08:00:00', '16:30:00', 2),
  (4, 3, 'MORNING',   '08:00:00', '12:00:00', 2),
  (4, 4, 'FULL_DAY',  '08:00:00', '16:30:00', 2),
  (4, 5, 'FULL_DAY',  '08:00:00', '16:30:00', 2),
  (4, 6, 'MORNING',   '08:00:00', '12:00:00', 2),
  (4, 7, 'OFF',       NULL,       NULL,       2),
  (5, 1, 'FULL_DAY',  '08:00:00', '16:30:00', 3),
  (5, 2, 'FULL_DAY',  '08:00:00', '16:30:00', 3),
  (5, 3, 'AFTERNOON', '13:30:00', '16:30:00', 3),
  (5, 4, 'FULL_DAY',  '08:00:00', '16:30:00', 3),
  (5, 5, 'FULL_DAY',  '08:00:00', '16:30:00', 3),
  (5, 6, 'OFF',       NULL,       NULL,       3),
  (5, 7, 'OFF',       NULL,       NULL,       3);

INSERT INTO `doctor_leave_requests` (`doctor_id`, `leave_date`, `shift_type`, `leave_type`, `reason`, `status`, `reviewed_by`, `review_note`) VALUES
  (4, '2026-12-31', 'AFTERNOON', 'CONFERENCE', 'Tham dự hội thảo Nhi khoa khu vực', 'APPROVED', 2, 'Đã duyệt, phân công trực thay'),
  (5, '2027-01-02', 'FULL_DAY',  'ANNUAL',     'Nghỉ phép cá nhân',                 'PENDING',  NULL, NULL);

INSERT INTO `audit_logs` (`actor_id`, `actor_name`, `role_code`, `action_type`, `entity_name`, `entity_id`, `summary`, `ip_address`, `result`, `created_at`) VALUES
  (8, 'Nguyễn Thu Hà',    'RECEPTIONIST', 'CREATE',   'Encounter', 'ENC-20261222-014', 'Tiếp nhận check-in BN Trần Văn Minh vào P.101 (#014)',             '127.0.0.1', 'SUCCESS', '2026-12-22 08:15:02'),
  (3, 'BS. Lê Quang Huy', 'DOCTOR',       'LOCK',     'Encounter', 'ENC-20261222-014', 'Sign-off & khóa bệnh án (J02.9, I10) và đơn thuốc #RX-0089',       '127.0.0.1', 'SUCCESS', '2026-12-22 08:52:19'),
  (3, 'BS. Lê Quang Huy', 'DOCTOR',       'ADDENDUM', 'Encounter', 'ENC-20261222-014', 'Thêm Addendum #1: Hẹn tái khám sau 5 ngày nếu còn sốt',            '127.0.0.1', 'SUCCESS', '2026-12-22 09:05:41');
