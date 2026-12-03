# Roomly - Đặt phòng họp theo giờ

Roomly là ứng dụng web giúp khách hàng tìm phòng họp, xem lịch còn trống và đặt phòng theo khung giờ. Nhân viên quản lý nhà cung cấp, phòng họp, lịch khóa phòng và xử lý yêu cầu đặt phòng.

[Giao diện Roomly trên Figma](https://www.figma.com/design/c1n7osSBg7gyKUieVukdii/ROMLY---FIGMA?node-id=0-1&p=f&t=QZHKPN6s87f6cCoM-0)

## Chức năng chính

| Vai trò | Chức năng |
| --- | --- |
| CUSTOMER | Đăng ký, đăng nhập, tìm và xem phòng, tạo booking, xem lịch đặt của mình, xem phí hủy và hủy khi được phép. |
| STAFF | Xem và xử lý booking; quản lý nhà cung cấp, phòng họp và các khoảng khóa phòng. |
| ADMIN | Sử dụng các chức năng quản lý của STAFF. |

Booking mới có trạng thái `PENDING` và đã giữ khung giờ. STAFF hoặc ADMIN có thể xác nhận thành `CONFIRMED`, từ chối thành `REJECTED` kèm lý do, hoặc hủy thành `CANCELLED` theo quy tắc. Mỗi booking gắn với một phòng; một khách hàng có thể có nhiều booking riêng. PostgreSQL có ràng buộc ngăn hai booking đang giữ cùng phòng trong các khoảng giờ giao nhau.

Khách chọn giờ bắt đầu trong tương lai theo bước 15 phút và thời lượng từ 30 phút đến 12 giờ. Booking phải nằm trong cùng một ngày, trong giờ mở cửa, không vượt sức chứa và không giao với lịch khóa phòng. Backend tính giá chung cho mọi phòng:

| Thời lượng | Tổng tiền |
| --- | ---: |
| 30 phút đến 2 giờ | 100.000 ₫ |
| Trên 2 giờ đến 4 giờ | 250.000 ₫ |
| Trên 4 giờ đến 12 giờ | 400.000 ₫ |

Khách hủy `PENDING` trước giờ bắt đầu được miễn phí. Booking `CONFIRMED` được hủy miễn phí khi còn ít nhất 24 giờ; nếu còn dưới 24 giờ nhưng chưa bắt đầu, phí hủy bằng 50% tổng tiền. Khách không được hủy sau giờ bắt đầu. Hệ thống hiển thị phí dự kiến trước khi khách xác nhận hủy. Phí hiện được **ghi nhận**, chưa được thu hoặc hoàn qua cổng thanh toán.

STAFF hoặc ADMIN có thể tạo `RoomBlock` để khóa phòng. Hệ thống từ chối block giao với booking `PENDING` hoặc `CONFIRMED`; nhân viên cần xử lý booking trước. Block không tự hủy lịch của khách.

## Công nghệ và cấu trúc

- Frontend: React, TypeScript, Vite; bản Docker được Nginx phục vụ.
- Backend: NestJS, TypeORM; API và tài liệu Swagger.
- Cơ sở dữ liệu: PostgreSQL, cập nhật schema bằng migration.
- Xác thực: mật khẩu băm bằng bcrypt; JWT lưu trong cookie HttpOnly; đặt lại mật khẩu bằng liên kết email dùng một lần.

```text
backend/             API, nghiệp vụ, migration và script dữ liệu demo
frontend/            Giao diện React
docker-compose.yml   PostgreSQL, migrate, backend và frontend
.env.example         Mẫu cấu hình Docker Compose
```

## Chạy bằng Docker Compose

Cần Docker Compose và hai cổng trống trên máy: `3000` cho API, `5173` cho giao diện.

1. Từ thư mục gốc, sao chép file cấu hình và thay giá trị mẫu của `POSTGRES_PASSWORD`, `JWT_SECRET`:

   ```bash
   cp .env.example .env
   openssl rand -hex 32
   ```

   Dùng chuỗi vừa tạo cho `JWT_SECRET`. Giữ `.env` trên máy, không commit lên Git. `FRONTEND_URL` và `CORS_ORIGINS` mặc định là `http://localhost:5173`; `VITE_API_URL` mặc định là `http://localhost:3000`. Khi đổi `VITE_API_URL` cần build lại frontend vì giá trị này được nhúng lúc build.

2. Kiểm tra cấu hình, build và chạy:

   ```bash
   docker compose config --quiet
   docker compose up --build -d
   docker compose ps -a
   ```

   `db`, `backend`, `frontend` cần chạy. `migrate` chạy một lần và cần kết thúc với mã `0`. Mở giao diện tại <http://localhost:5173> và tài liệu API tại <http://localhost:3000/docs>.

3. Xem log khi cần:

   ```bash
   docker compose logs -f backend
   ```

Docker Compose hiện dành cho **demo trên localhost**: backend chạy `NODE_ENV=development`. Không dùng nguyên cấu hình này để triển khai công khai.

### Tài khoản STAFF để thử giao diện quản lý

Tài khoản đăng ký trên web mặc định có role `CUSTOMER`. Sau khi đăng ký một tài khoản thử nghiệm, có thể đổi role trong database Docker:

```bash
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Trong `psql`, thay email ví dụ bằng tài khoản vừa đăng ký:

```sql
UPDATE "User"
SET role = 'STAFF'
WHERE email = 'staff@example.com'
RETURNING email, role;
```

Gõ `\q` để thoát, rồi đăng xuất và đăng nhập lại. Bản demo hiện chưa có màn hình đổi role.

### Dữ liệu demo

Script `backend/scripts/seed-demo.mjs` yêu cầu CUSTOMER `hoaidam@gmail.com` đã tồn tại và đang hoạt động. Script không tạo tài khoản, không đổi role và không chạy khi `NODE_ENV=production`.

```bash
docker compose exec backend node scripts/seed-demo.mjs --check
docker compose exec backend node scripts/seed-demo.mjs --apply
```

`--check` kiểm tra nhưng không lưu dữ liệu; `--apply` thêm 4 Provider, 20 phòng, 6 booking và 2 RoomBlock. Các booking mẫu thuộc tài khoản trên.

### Quên mật khẩu qua email

Để gửi liên kết thật từ Docker, cấu hình `SMTP_URL` và `MAIL_FROM` trong `.env` ở **thư mục gốc**, sau đó tạo lại backend container:

```bash
docker compose up -d --no-deps --force-recreate backend
```

Với Gmail, dùng App Password thay cho mật khẩu đăng nhập Gmail. Không đưa App Password vào Git. Liên kết đặt lại mật khẩu có hiệu lực 15 phút và chỉ sử dụng một lần. Trang bắt đầu tại <http://localhost:5173/forgot-password>. Liên kết chứa `localhost` chỉ mở được trên chính máy chạy ứng dụng; khi triển khai công khai phải đặt `FRONTEND_URL` thành URL thật.

Nếu chạy backend trực tiếp ngoài Docker trong môi trường phát triển mà không cấu hình SMTP, email thử nghiệm được ghi ở `backend/var/mail/`. Thư mục này chứa token đặt lại mật khẩu và đã được Git bỏ qua. Script `backend/scripts/configure-gmail.py` sửa `backend/.env`, **không sửa `.env` gốc mà Docker Compose đọc**.

## Kiểm thử và dừng ứng dụng

Phiên bản Node.js đã dùng để build và chạy test: `26.13.0`.

```bash
cd backend
npm ci
npm test
npm run build

cd ../frontend
npm ci
npm run build
```

Luồng thử thủ công: CUSTOMER tạo booking `PENDING` → STAFF xác nhận → CUSTOMER thấy `CONFIRMED`. Có thể thử thêm khóa phòng, chính sách hủy và đặt lại mật khẩu.

```bash
docker compose down
```

Lệnh trên giữ dữ liệu PostgreSQL trong Docker volume. Chỉ dùng `docker compose down -v` khi **muốn xóa toàn bộ database Docker**.

## Hạn chế và hướng phát triển

Đây là phạm vi hiện tại của bản demo, không phải các tính năng đã hoàn thành:

1. **Booking `PENDING` chưa tự hết hạn.** Khung giờ đã đặt vẫn được giữ cho đến khi booking được xử lý hoặc hủy. Hướng phát triển: chốt thời hạn chờ xác nhận và dùng tác vụ định kỳ để giải phóng booking quá hạn; nếu chạy nhiều backend, cần phối hợp khóa bản ghi để tránh xử lý trùng.
2. **Logout chỉ xóa cookie trên trình duyệt.** JWT đã bị lấy ra trước đó vẫn có thể dùng đến khi hết hạn, tối đa 30 phút. Hướng phát triển đơn giản là tăng `tokenVersion` khi logout, đồng nghĩa đăng xuất mọi thiết bị; muốn thu hồi từng phiên cần quản lý phiên riêng.
3. **STAFF là đội vận hành chung.** Hiện mọi STAFF có thể xử lý booking của mọi Provider. Nếu mỗi Provider cần nhân viên riêng, sẽ bổ sung quan hệ nhân viên–Provider và kiểm tra quyền ở cả danh sách lẫn từng thao tác.
4. **Chưa có refresh token.** Sau 30 phút người dùng cần đăng nhập lại. Có thể bổ sung refresh token xoay vòng, lưu bản băm phía server và thu hồi khi logout nếu cần phiên dài hơn.
5. **Chưa tích hợp thanh toán.** Tổng tiền và phí hủy được tính, hiển thị và lưu lại nhưng chưa được thu hoặc hoàn. Bước tiếp theo là quản lý giao dịch và xác nhận kết quả qua webhook của cổng thanh toán.
