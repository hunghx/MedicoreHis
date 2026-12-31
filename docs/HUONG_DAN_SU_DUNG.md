# Hướng dẫn sử dụng MediCore HIS

Tài liệu này hướng dẫn chi tiết cách vận hành hệ thống **MediCore HIS** theo từng vai trò nhân sự trong phòng khám.

---

## 1. Đăng nhập & Phiên làm việc

1. Mở trình duyệt và truy cập **http://localhost:5173**.
2. Nhập **Tên đăng nhập** và **Mật khẩu** (có thể bấm vào các thẻ **Tài khoản demo** để điền nhanh).
3. Nhấn **Đăng nhập**.

### Các quy tắc bảo mật phiên làm việc
- Nhập sai mật khẩu **5 lần liên tiếp** sẽ tự động khóa tài khoản. Liên hệ **Admin** để mở khóa.
- Nhấn **F5** (tải lại trang) **không** làm mất phiên đăng nhập — hệ thống tự động duy trì và làm mới token.
- Khi nhấn **Đăng xuất**, cả Access Token và Refresh Token hiện tại đều được đưa vào **blacklist trên Redis** và vô hiệu hóa ngay lập tức. Dùng lại token cũ sau khi đăng xuất sẽ nhận lỗi `401 Unauthorized`.

---

## 2. Hướng dẫn theo từng vai trò

### 2.1. Quản trị viên (`ADMIN`)
**Tài khoản mẫu:** `admin` / `Admin@123`

- **Quản lý tài khoản nhân viên:**
  - Tạo mới nhân viên (bắt buộc nhập username, mật khẩu tối thiểu 6 ký tự, họ tên, vai trò).
  - Vô hiệu hóa / kích hoạt lại tài khoản. Khi vô hiệu hóa, toàn bộ phiên đăng nhập của user đó sẽ bị thu hồi ngay trên Redis.
  - Mở khóa tài khoản bị khóa do nhập sai mật khẩu quá 5 lần.
- **Cấu hình ma trận phân quyền (RBAC):**
  - Bật/tắt quyền theo từng vai trò.
  - Hệ thống khóa cứng các quy tắc an toàn: không cho phép gán quyền xem/ghi bệnh án & đơn thuốc (PHI/EMR) cho vai trò `RECEPTIONIST` hoặc `AI_ASSISTANT`.
  - Khi thay đổi quyền, cache quyền của vai trò đó trên Redis được xóa tự động để áp dụng ngay.
- **Nhật ký hệ thống (Audit Log):**
  - Tra cứu toàn bộ lịch sử đăng nhập, đăng xuất, thao tác bệnh án, thay đổi phân quyền và các truy cập bị từ chối (`403`).
- **Quản lý & Thu gom token Redis (API):**
  - `GET /api/admin/tokens/stats`: xem số refresh token đang hoạt động và số token trong blacklist.
  - `POST /api/admin/tokens/gc`: chạy thu gom token hết hạn ngay lập tức (bình thường hệ thống tự chạy mỗi 5 phút).
  - `POST /api/admin/users/{id}/revoke-tokens`: đăng xuất cưỡng bức mọi thiết bị của một nhân viên.

---

### 2.2. Lễ tân (`RECEPTIONIST`)
**Tài khoản mẫu:** `receptionist` / `Recep@123`

#### Quản lý phòng khám & Hàng đợi
- Xem tổng quan số lượng: **Đang chờ khám**, **Đang khám**, **Hoàn tất hôm nay**, **Phòng quá tải**.
- **Check-in Walk-in** hoặc **Tiếp nhận bệnh nhân mới:**
  1. Chọn **Bệnh nhân cũ** (tra cứu theo CCCD / mã BHYT / SĐT) hoặc **Tạo hồ sơ mới**.
  2. Điền đầy đủ các trường có dấu `*` đỏ bắt buộc (Họ tên, Số CCCD 12 số, Phòng/Bác sĩ, Lý do khám).
  3. **Hạn thẻ BHYT** chỉ mở cho phép chọn sau khi đã nhập **Số thẻ BHYT**.
  4. Nhấn xác nhận để cấp STT và đưa vào hàng đợi.
- Thao tác hàng đợi: **Gọi khám**, **Hủy lượt chờ**, hoặc cập nhật trạng thái phòng (`Mở`, `Bận`, `Đầy`, `Nghỉ`).

#### Đặt lịch khám
1. Vào mục **Đặt lịch khám** → tab **Lịch ngày**.
2. Chọn ngày khám (mặc định là ngày hôm nay, không chọn được ngày quá khứ).
3. Các khung giờ bác sĩ đã có lịch hẹn, đang ca **Nghỉ (OFF)** hoặc có đơn **Nghỉ phép đã duyệt** sẽ tự động khóa.
4. Nhập CCCD / BHYT / SĐT để tra cứu hồ sơ, chọn bác sĩ, khung giờ trống và lý do khám → nhấn **Xác nhận đặt lịch**.

---

### 2.3. Quản lý phòng khám (`MANAGER`)
**Tài khoản mẫu:** `manager` / `Manager@123`

Có toàn bộ chức năng điều phối phòng khám, đặt lịch hẹn, **cùng các quyền quản lý sau**:
- **Quản lý lịch trực tuần của bác sĩ:** vào **Đặt lịch khám** → tab **Lịch trực & Nghỉ phép**, chỉnh sửa trực tiếp ca trực (`Sáng`, `Chiều`, `Cả ngày`, `Nghỉ`) cho từng bác sĩ.
- **Duyệt đơn nghỉ phép:** xem danh sách đơn xin nghỉ của bác sĩ kèm số lượng lịch hẹn bị ảnh hưởng trong ngày nghỉ → nhấn **Duyệt** hoặc **Từ chối**. Khi đơn nghỉ được duyệt, các khung giờ đó tự động bị khóa trên lưới đặt lịch.
- **Mở khóa ngoại lệ bệnh án (EMR Unlock):** mở khóa các bệnh án đã Sign-off khi có yêu cầu hợp lệ (được ghi lại trong Audit Log).
- **Xem Nhật ký hệ thống (Audit Log):** kiểm tra lịch sử thao tác trên toàn phòng khám.

---

### 2.4. Bác sĩ (`DOCTOR`)
**Tài khoản mẫu:** `bs_huy` / `Doctor@123`

> Bác sĩ chỉ thấy **lịch hẹn của chính mình** và **bệnh nhân được phân công cho mình**.

#### Quy trình khám bệnh & kê đơn
1. Vào **Hồ sơ bệnh nhân & Khám bệnh**.
2. Chọn bệnh nhân trong danh sách bên trái → chuyển sang tab **Bệnh án & Đơn thuốc**.
3. Hoàn thiện hồ sơ bệnh án ngoại trú gồm 6 mục rõ ràng:
   - **I. Hành chính & Lý do khám**
   - **II. Bệnh sử & Tiền sử dị ứng**
   - **III. Chỉ số sinh hiệu** (huyết áp, nhiệt độ, mạch, SpO2...)
   - **IV. Chẩn đoán (ICD-10):** mặc định ở tùy chọn `-- Chọn mã bệnh ICD-10 --`. Chọn mã bệnh và loại (**Chính** hoặc **Phụ**) rồi nhấn **+ Thêm**. Mỗi lượt khám chỉ có 1 chẩn đoán chính.
   - **V. Đơn thuốc:** mặc định ở tùy chọn `-- Chọn thuốc --` (khóa ô số lượng & cách dùng cho tới khi chọn thuốc). Hệ thống tự kiểm tra 3 quy tắc an toàn: **tồn kho**, **dị ứng thuốc**, và **trùng hoạt chất**.
   - **VI. Ghi chú bổ sung (Addendum):** chỉ dùng bổ sung sau khi đã khóa bệnh án.
4. Nhấn **Khóa bệnh án (Sign-off)** khi hoàn tất khám. Sau khi khóa, nội dung gốc không thể sửa đè; nếu cần bổ sung thì thêm **Addendum**.
5. Có thể nhấn **In bệnh án / đơn thuốc** để xem trước bản in.

#### Lịch trực & Xin nghỉ phép cá nhân
1. Vào **Lịch khám của tôi** → tab **Lịch trực & Nghỉ phép**.
2. Xem lịch trực hàng tuần của bản thân.
3. Gửi đơn nghỉ phép: điền ngày nghỉ, ca nghỉ (`Sáng` / `Chiều` / `Cả ngày`), lý do (bắt buộc) → nhấn **Gửi đơn nghỉ phép**. Có thể hủy đơn khi đang ở trạng thái chờ duyệt.

---

### 2.5. Điều dưỡng (`NURSE`)
**Tài khoản mẫu:** `nurse` / `Nurse@123`
- Xem hàng đợi khám và trạng thái phòng (chế độ chỉ đọc).
- Xem bệnh án, đơn thuốc và nhập các chỉ số sinh hiệu hỗ trợ bác sĩ.

### 2.6. Dược sĩ (`PHARMACIST`)
**Tài khoản mẫu:** `pharmacist` / `Pharma@123`
- Tra cứu thông tin cơ bản của bệnh nhân và xem đơn thuốc đã kê.

---

## 3. Câu hỏi thường gặp & Xử lý sự cố

| Vấn đề | Nguyên nhân & Cách xử lý |
|--------|--------------------------|
| **Lỗi hiển thị sai font tiếng Việt trong DB** | Đảm bảo chạy bằng `docker-compose.yml` của dự án (đã cấu hình sẵn `utf8mb4_unicode_ci` và `LANG: C.UTF-8`). |
| **Sau khi pull code mới không thấy bảng `doctor_schedules` / `doctor_leave_requests`** | Volume MySQL cũ không tự chạy lại file init SQL. Hãy import phần SQL mới từ `database/medicore_his_mysql.sql` hoặc chạy `docker compose down -v && docker compose up -d --build` (lưu ý `-v` xóa dữ liệu cũ). |
| **Đổi dữ liệu trên web nhưng build lại container không mất dữ liệu** | Bình thường lệnh `docker compose up -d --build` giữ nguyên volume `mysql_data`. Chỉ khi dùng `docker compose down -v` dữ liệu mới bị xóa. |
| **Không chọn được ngày hết hạn BHYT** | Cần nhập **Số thẻ BHYT** trước thì ô **Hạn thẻ BHYT** mới mở. |
| **Báo lỗi `403 Forbidden`** | Tài khoản hiện tại không có quyền thực hiện thao tác đó (ví dụ: bác sĩ xem lịch bác sĩ khác hoặc lễ tân xem bệnh án). Thao tác bị chặn được ghi vào Audit Log. |
| **Dùng lại token cũ sau khi đăng xuất báo `401`** | Cơ chế bảo mật hoạt động đúng: Access Token và Refresh Token đã bị đưa vào blacklist trên Redis. Vui lòng đăng nhập lại để nhận cặp token mới. |
