# Hướng dẫn Deploy MediCore HIS lên VPS bằng GHCR & Docker Compose

Quy trình gồm 2 phần:
1. **Build & đẩy 2 image** (`backend`, `frontend`) lên **GitHub Container Registry (GHCR)**.
2. **Pull image trên VPS** và khởi chạy bằng `docker-compose.prod.yml` (`mysql:8.4` và `redis:7-alpine` tự pull từ Docker Hub).

---

## Phần 1: Đẩy image lên GHCR

### Cách 1: Tự động bằng GitHub Actions (Khuyên dùng)
File [.github/workflows/docker-publish.yml](../.github/workflows/docker-publish.yml) đã được cấu hình sẵn:
- Mỗi khi bạn push lên nhánh `main`, GitHub Actions sẽ tự động build và đẩy:
  - `ghcr.io/hunghx/medicore-his-backend:latest`
  - `ghcr.io/hunghx/medicore-his-frontend:latest`
- Kiểm tra tiến độ tại tab **Actions** trên repo GitHub `https://github.com/hunghx/MedicoreHis/actions`.
- Lần đầu tiên chạy xong, 2 package có thể ở trạng thái **Private**. Bạn vào **GitHub → Packages** để:
  - Đổi sang **Public** (VPS pull không cần đăng nhập), **hoặc**
  - Giữ **Private** và đăng nhập trên VPS bằng Personal Access Token (PAT có quyền `read:packages`).

### Cách 2: Build & push thủ công từ máy cá nhân
```powershell
# 1. Đăng nhập GHCR (thay YOUR_GITHUB_PAT bằng token có quyền write:packages)
echo YOUR_GITHUB_PAT | docker login ghcr.io -u hunghx --password-stdin

# 2. Build & push backend
docker build -t ghcr.io/hunghx/medicore-his-backend:latest ./backend
docker push ghcr.io/hunghx/medicore-his-backend:latest

# 3. Build & push frontend
docker build -t ghcr.io/hunghx/medicore-his-frontend:latest ./apps
docker push ghcr.io/hunghx/medicore-his-frontend:latest
```

---

## Phần 2: Chuẩn bị & chạy trên VPS (Ubuntu/Linux)

### 1. Cài Docker Engine & Compose (nếu VPS chưa có)
```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
newgrp docker
```

### 2. Tạo thư mục dự án trên VPS
VPS **không cần clone toàn bộ mã nguồn**, chỉ cần 3 file sau trong thư mục `/opt/medicore-his`:
- `docker-compose.prod.yml`
- `.env` (tạo từ `.env.prod.example`)
- `database/medicore_his_mysql.sql`

```bash
sudo mkdir -p /opt/medicore-his/database
sudo chown -R $USER:$USER /opt/medicore-his
cd /opt/medicore-his

# Tải 3 file trực tiếp từ GitHub (hoặc scp từ máy cá nhân)
curl -fsSL https://raw.githubusercontent.com/hunghx/MedicoreHis/main/docker-compose.prod.yml -o docker-compose.prod.yml
curl -fsSL https://raw.githubusercontent.com/hunghx/MedicoreHis/main/.env.prod.example -o .env
curl -fsSL https://raw.githubusercontent.com/hunghx/MedicoreHis/main/database/medicore_his_mysql.sql -o database/medicore_his_mysql.sql
```

### 3. Chỉnh file `.env` trên VPS
```bash
nano .env
```
Đổi bắt buộc:
- `DB_PASSWORD`, `DB_ROOT_PASSWORD` (mật khẩu mạnh)
- `JWT_SECRET` (chuỗi ngẫu nhiên tối thiểu 32 ký tự)
- `CORS_ALLOWED_ORIGINS` (ví dụ `http://103.xx.xx.xx` hoặc `https://his.yourdomain.com`)

### 4. Đăng nhập GHCR (chỉ cần nếu package để Private)
```bash
echo YOUR_GITHUB_PAT | docker login ghcr.io -u hunghx --password-stdin
```

### 5. Pull image và khởi chạy
```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

Kiểm tra trạng thái:
```bash
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f backend
```

Truy cập ứng dụng tại `http://<IP_VPS>` (hoặc domain đã trỏ).

---

## Phần 3: Cập nhật phiên bản mới sau này

Khi bạn push code mới lên `main` và GitHub Actions build xong image mới, trên VPS chỉ cần chạy:

```bash
cd /opt/medicore-his
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
docker image prune -f
```

> **Lưu ý:** Dữ liệu MySQL và Redis nằm trong volume Docker (`mysql_data`, `redis_data`) nên **không bị mất** khi cập nhật image. Không chạy `down -v` trên production.

---

## Phần 4: Mở cổng Firewall & HTTPS (tùy chọn)
- Mở cổng `80` (và `443` nếu dùng HTTPS):
  ```bash
  sudo ufw allow 80/tcp
  sudo ufw allow 443/tcp
  ```
- Lưu ý: `docker-compose.prod.yml` cố ý **không mở công khai** cổng `3306` (MySQL), `6379` (Redis) và `8080` (Backend) ra ngoài Internet để đảm bảo an toàn; Nginx trong container `frontend` đã reverse-proxy `/api/` vào `backend:8080`.
